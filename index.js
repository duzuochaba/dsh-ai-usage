/**
 * AI 用度分析（Host 侧）
 *
 * 一件实事：把本机会话日志里 provider 上报的每一次用量，按会话 / 项目 / 模型 / 日期
 * 汇总，再按可编辑的价格表折算成钱。
 *
 * 设计约束：
 *   - 真源是 session.v4.jsonl.zstd 里的 assistant/message.usage，不做任何估算；
 *   - 日志只读。首次全量扫描后按 (size, mtime) 增量，台账可随时删除重建；
 *   - 只注册一个工具，零系统提示注入；
 *   - 价格表读不到、模型没定价、日志读坏，都只降级为「未定价 / 跳过」，不影响会话。
 */
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { zstdDecompressSync } from 'node:zlib'

const ZSTD_MAGIC = 0xfd2fb528
const DEFAULT_TIME_ZONE = 'Asia/Shanghai'
const LEDGER_VERSION = 3
const HERE = dirname(fileURLToPath(import.meta.url))

const DEFAULTS = {
  sessionsRoot: '~/.dsh/sessions',
  priceFile: join(HERE, '价格表.json'),
  // 派生数据不落正本根：台账可随时删除重建，放用户缓存目录（~/.dsh/cache）。
  cacheFile: '~/.dsh/cache/dsh-ai-usage/台账.json',
  // 来源登记：在这些目录的下一层找 `用度来源.json`（各插件自己写，见 docs/SOURCES.zh.md）。
  // 加新插件不用改本插件代码；也可以把具体文件写进 sourceFiles。
  sourceDirs: ['~/.dsh'],
  sourceFiles: [],
  // 两个旧格式账本的可选兜底路径；默认关闭，不配置就不读。
  whaleLinkLedger: '',
  yunxiangLedger: '',
  timeZone: DEFAULT_TIME_ZONE,
}

/** 来源登记的固定文件名：落在插件数据根下一层，按目录发现。 */
const SOURCE_FILE_NAME = '用度来源.json'

export const inject = ['tools']

/** 同一进程内串行建报告：并发请求不会同时重建台账。 */
let reportChain = Promise.resolve()

function reportSerialized(settings, query) {
  const next = reportChain.then(() => buildReport(settings, query))
  reportChain = next.catch(() => {})
  return next
}

function sendJson(response, status, payload) {
  response.writeHead(status, {
    'cache-control': 'no-store',
    'content-type': 'application/json; charset=utf-8',
  })
  response.end(JSON.stringify(payload))
}

function handleReportRoute(settings, request, response) {
  if (request.method !== 'GET') {
    response.writeHead(405, { allow: 'GET' })
    response.end()
    return
  }
  const url = new URL(typeof request.url === 'string' ? request.url : '/', 'http://localhost')
  const query = {
    period: url.searchParams.get('period') || '30d',
    group_by: url.searchParams.get('group_by') || 'project',
    top: Number(url.searchParams.get('top') || 12),
    from: url.searchParams.get('from') || undefined,
    to: url.searchParams.get('to') || undefined,
  }
  reportSerialized(settings, query)
    .then((report) => sendJson(response, 200, report.data))
    .catch((error) => sendJson(response, 500, { error: String(error?.message ?? error) }))
}

export function apply(ctx, config = {}) {
  const settings = resolveSettings(config)
  const disposers = [ctx.tools.register(toolDefinition(settings))]

  // 界面从这里取数。webServer 是可选的：没有它的宿主照常只有工具。
  try {
    const disposeRoute = ctx.inject(['webServer'], (child) => {
      try {
        const disposeReport = child.webServer.register({
          kind: 'exact',
          path: '/ai-usage/report',
          handler: (request, response) => handleReportRoute(settings, request, response),
        })
        return () => {
          try { disposeReport?.() } catch { /* 卸载时忽略 */ }
        }
      } catch (error) {
        console.warn('[ai-usage] 注册 /ai-usage/report 失败（不影响报告工具）', error)
        return undefined
      }
    })
    if (typeof disposeRoute === 'function') disposers.push(disposeRoute)
  } catch (error) {
    console.warn('[ai-usage] 无法订阅 webServer（不影响报告工具）', error)
  }

  return () => {
    for (const dispose of disposers.splice(0)) {
      try {
        dispose()
      } catch {
        /* 卸载时忽略清理错误 */
      }
    }
  }
}

/* ---------------------------------------------------------------- 设置与路径 */

function resolveSettings(config = {}) {
  const pick = (key, fallback) => {
    const value = config[key]
    return typeof value === 'string' && value.trim().length > 0 ? value.trim() : fallback
  }
  const pickList = (key, fallback) => {
    const value = config[key]
    if (!Array.isArray(value)) return fallback
    const list = value.map((item) => String(item ?? '').trim()).filter(Boolean)
    return list.length > 0 ? list : fallback
  }
  return {
    sessionsRoot: pick('sessionsRoot', DEFAULTS.sessionsRoot),
    priceFile: pick('priceFile', DEFAULTS.priceFile),
    cacheFile: pick('cacheFile', DEFAULTS.cacheFile),
    sourceDirs: pickList('sourceDirs', DEFAULTS.sourceDirs),
    sourceFiles: pickList('sourceFiles', DEFAULTS.sourceFiles),
    whaleLinkLedger: pick('whaleLinkLedger', DEFAULTS.whaleLinkLedger),
    yunxiangLedger: pick('yunxiangLedger', DEFAULTS.yunxiangLedger),
    timeZone: pick('timeZone', DEFAULTS.timeZone),
  }
}

function resolveHome(path) {
  if (typeof path !== 'string') return path
  if (path === '~') return homedir()
  if (path.startsWith('~/') || path.startsWith('~\\')) return join(homedir(), path.slice(2))
  return path
}

function safeReaddir(dir) {
  try {
    return readdirSync(dir, { withFileTypes: true })
  } catch {
    return []
  }
}

/* ---------------------------------------------------------------- 日志读取 */

/**
 * 扫出 zstd 容器里每个独立帧的 [start, end)。与 dsh-session-persistence-jsonl
 * 的 scanZstdFrames 同一规则：逐块走，遇到不完整的尾帧就停在它之前。
 */
function scanZstdFrames(buffer, maxFrames = Number.POSITIVE_INFINITY) {
  const frames = []
  let offset = 0
  while (offset < buffer.length) {
    const start = offset
    if (buffer.length - offset < 4) break
    if (buffer.readUInt32LE(offset) !== ZSTD_MAGIC) throw new Error(`zstd magic at ${offset}`)
    offset += 4
    if (offset === buffer.length) break
    const descriptor = buffer.readUInt8(offset)
    offset += 1
    if ((descriptor & 24) !== 0) throw new Error(`zstd reserved bit at ${offset - 1}`)
    const contentSizeFlag = descriptor >>> 6
    const singleSegment = (descriptor & 32) !== 0
    const checksum = (descriptor & 4) !== 0
    const dictionaryFlag = descriptor & 3
    const dictionaryBytes = dictionaryFlag === 3 ? 4 : dictionaryFlag
    const contentSizeBytes = contentSizeFlag === 0 ? (singleSegment ? 1 : 0) : 1 << contentSizeFlag
    if (buffer.length - offset < (singleSegment ? 0 : 1) + dictionaryBytes + contentSizeBytes) break
    offset += (singleSegment ? 0 : 1) + dictionaryBytes + contentSizeBytes
    for (;;) {
      if (buffer.length - offset < 3) return { frames }
      const blockHeader = buffer.readUIntLE(offset, 3)
      offset += 3
      const lastBlock = (blockHeader & 1) !== 0
      const blockType = (blockHeader >>> 1) & 3
      const blockSize = blockHeader >>> 3
      if (blockType === 3) throw new Error(`zstd reserved block at ${offset - 3}`)
      const payload = blockType === 1 ? 1 : blockSize
      if (buffer.length - offset < payload) return { frames }
      offset += payload
      if (lastBlock) break
    }
    if (checksum) {
      if (buffer.length - offset < 4) return { frames }
      offset += 4
    }
    frames.push({ start, end: offset })
    if (frames.length === maxFrames) break
  }
  return { frames }
}

function findLogFile(sessionDir) {
  const entries = safeReaddir(sessionDir)
  const preferred = entries
    .filter((entry) => entry.isFile() && /^session\..*\.jsonl(\.zstd)?$/.test(entry.name))
    .map((entry) => entry.name)
    .sort()
  const zstd = preferred.find((name) => name.endsWith('.zstd'))
  return zstd ?? preferred[0]
}

/** 解析一个会话日志；只取三类行，正文与工具结果一概不进内存。 */
function parseSession(file, id) {
  const buffer = readFileSync(file)
  const calls = []
  let cwd = ''
  let title = ''
  let first = 0
  let last = 0
  let turns = 0
  let tools = 0
  let depth = 0

  const consume = (text) => {
    for (const line of text.split('\n')) {
      if (line.length < 12) continue
      if (line.includes('"type":"assistant/message"')) {
        let event
        try {
          event = JSON.parse(line)
        } catch {
          continue
        }
        const usage = event?.data?.usage
        if (!usage) continue
        const time = Number(event.time)
        if (!Number.isFinite(time)) continue
        const model = String(event?.data?.message?.source?.model ?? '?')
        const provider = String(event?.data?.message?.source?.provider ?? '')
        calls.push([
          time,
          model,
          provider,
          usage.inputTokens | 0,
          usage.outputTokens | 0,
          usage.cacheReadTokens | 0,
          usage.cacheWriteTokens | 0,
        ])
        if (!first || time < first) first = time
        if (time > last) last = time
      } else if (line.startsWith('{"type":"turn/start"')) {
        turns += 1
      } else if (line.startsWith('{"type":"tool/call"')) {
        tools += 1
      } else if (line.startsWith('{"type":"session",')) {
        try {
          const header = JSON.parse(line)
          if (typeof header.cwd === 'string') cwd = header.cwd
          if (Number.isFinite(Number(header.delegationDepth))) depth = Number(header.delegationDepth)
        } catch {
          /* 头部读坏不影响用量 */
        }
      } else if (line.includes('"type":"session/title",')) {
        try {
          const event = JSON.parse(line)
          if (typeof event?.data?.title === 'string' && event.data.title.trim()) title = event.data.title.trim()
        } catch {
          /* 标题读坏不影响用量 */
        }
      }
    }
  }

  if (file.endsWith('.zstd')) {
    const { frames } = scanZstdFrames(buffer)
    if (frames.length === 0) throw new Error('没有可解压的 zstd 帧')
    let carry = ''
    for (const frame of frames) {
      const chunk = carry + zstdDecompressSync(buffer.subarray(frame.start, frame.end)).toString('utf8')
      const cut = chunk.lastIndexOf('\n')
      if (cut < 0) {
        carry = chunk
        continue
      }
      carry = chunk.slice(cut + 1)
      consume(chunk.slice(0, cut + 1))
    }
    if (carry.trim()) consume(carry)
  } else {
    consume(buffer.toString('utf8'))
  }

  return { id, file, cwd, title, depth, first, last, turns, tools, calls }
}

/* ---------------------------------------------------------------- 台账缓存 */

async function loadLedger(file) {
  try {
    const parsed = JSON.parse(await readFile(file, 'utf8'))
    if (parsed && parsed.version === LEDGER_VERSION && parsed.sessions && typeof parsed.sessions === 'object') {
      return parsed
    }
  } catch {
    /* 首次或缓存损坏：重建 */
  }
  return { version: LEDGER_VERSION, sessions: {} }
}

async function saveLedger(file, ledger) {
  await mkdir(dirname(file), { recursive: true })
  const tmp = `${file}.${process.pid}.tmp`
  await writeFile(tmp, JSON.stringify(ledger), 'utf8')
  await rename(tmp, file)
}

const UUID_DIR = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/* ---------------------------------------------------------------- 来源登记 */

/**
 * 一个「来源」= 一类**不是人直接开会话**的消耗方（任何自己开会话的插件）。
 * 会话日志本身只记「谁花的」，不记「为什么花的」，所以来源只能由产生会话的插件自己登记：
 * 在它自己的数据根写一份 `用度来源.json`，本插件按目录发现，新增插件不用改这里的一行代码。
 *
 *   { "version": 1,
 *     "source": { "id": "my-plugin", "title": "我的插件", "note": "任务 / 提醒", "order": 10 },
 *     "sessions": { "<sessionId>": { "label": "示例项目", "group": "任务", "detail": "" } } }
 */

/** 旧格式账本的来源元信息：只在显式配置了 whaleLinkLedger / yunxiangLedger 时才会用到。 */
const BUILTIN_SOURCES = {
  'whale-link': { id: 'whale-link', title: '旧格式来源 A', note: '任务 / 提醒', order: 10, legacy: 'whaleLinkLedger' },
  yunxiang: { id: 'yunxiang', title: '旧格式来源 B', note: '定时任务', order: 20, legacy: 'yunxiangLedger' },
}

function text(value) {
  return typeof value === 'string' ? value.trim() : ''
}

/** 一份来源文件 -> { meta, sessions: Map<sessionId, {label, group, detail}> }。读坏返回 null。 */
function readSourceFile(file) {
  let parsed
  try {
    parsed = JSON.parse(readFileSync(resolveHome(file), 'utf8'))
  } catch {
    return null
  }
  if (!parsed || typeof parsed !== 'object') return null
  const meta = parsed.source && typeof parsed.source === 'object' ? parsed.source : parsed
  const id = text(meta.id)
  if (!id) return null
  const sessions = new Map()
  for (const [sessionId, info] of Object.entries(parsed.sessions && typeof parsed.sessions === 'object' ? parsed.sessions : {})) {
    if (!sessionId) continue
    const label = text(info?.label) || text(info?.peerName) || text(info?.name) || sessionId
    sessions.set(sessionId, {
      label,
      group: text(info?.group) || text(info?.collabName),
      detail: text(info?.detail) || text(info?.title),
      updatedAt: Number(info?.updatedAt) || 0,
    })
  }
  return {
    meta: {
      id,
      title: text(meta.title) || id,
      note: text(meta.note),
      order: Number.isFinite(Number(meta.order)) ? Number(meta.order) : 50,
    },
    sessions,
  }
}

/** 旧账本格式 A：sessionId -> 对话对象 / 协同。 */
function readWhaleLegacy(file) {
  const sessions = new Map()
  try {
    const parsed = JSON.parse(readFileSync(resolveHome(file), 'utf8'))
    for (const [id, info] of Object.entries(parsed?.sessions || {})) {
      if (!id) continue
      const peerName = text(info?.peerName)
      const collabName = text(info?.collabName)
      sessions.set(id, {
        label: collabName ? `协同 · ${collabName}` : peerName || text(info?.peerId) || id,
        group: collabName ? '协同' : '好友',
        detail: '',
        updatedAt: Number(info?.updatedAt) || 0,
      })
    }
  } catch {
    /* 旧账本不存在或还没写：照常统计，只是不单独成块 */
  }
  return sessions
}

/** 旧账本格式 B：sessionId -> {kind, date, title}，一次任务一个会话。 */
function readYunxiangLegacy(file) {
  const sessions = new Map()
  try {
    const parsed = JSON.parse(readFileSync(resolveHome(file), 'utf8'))
    for (const [id, info] of Object.entries(parsed?.sessions || {})) {
      if (!id) continue
      const kind = text(info?.kind) || '自省'
      const date = text(info?.date)
      sessions.set(id, {
        label: date ? `${kind} · ${date}` : kind,
        group: kind,
        detail: text(info?.title),
        updatedAt: 0,
      })
    }
  } catch {
    /* 旧账本不存在或还没写：照常统计，只是不单独成块 */
  }
  return sessions
}

/** 发现来源文件：sourceDirs 的下一层 + sourceFiles 显式指定。 */
function discoverSourceFiles(settings) {
  const files = []
  const seen = new Set()
  const push = (file) => {
    const full = resolveHome(file)
    if (seen.has(full)) return
    seen.add(full)
    files.push(full)
  }
  for (const dir of settings.sourceDirs) {
    const base = resolveHome(dir)
    push(join(base, SOURCE_FILE_NAME))
    for (const entry of safeReaddir(base)) {
      if (!entry.isDirectory()) continue
      push(join(base, entry.name, SOURCE_FILE_NAME))
    }
  }
  for (const file of settings.sourceFiles) push(file)
  return files
}

/**
 * 读齐所有来源：新格式优先，内置的老账本兜底；同一会话被两个来源认领时按 updatedAt 取新的，
 * 仍然并列为冲突计数（面板不显示，只进报告的自检行）。
 */
function readSources(settings) {
  const bySession = new Map()
  const meta = new Map()
  let conflicts = 0
  let files = 0

  const claim = (sessionId, entry, sourceMeta) => {
    meta.set(sourceMeta.id, sourceMeta)
    const src = {
      id: sourceMeta.id,
      title: sourceMeta.title,
      note: sourceMeta.note,
      order: sourceMeta.order,
      label: entry.label,
      group: entry.group,
      detail: entry.detail,
    }
    const prev = bySession.get(sessionId)
    if (prev && prev.updatedAt > entry.updatedAt && prev.src.id !== src.id) {
      conflicts += 1
      return
    }
    if (prev && prev.src.id !== src.id) conflicts += 1
    bySession.set(sessionId, { src, updatedAt: entry.updatedAt })
  }

  for (const file of discoverSourceFiles(settings)) {
    const parsed = readSourceFile(file)
    if (!parsed) continue
    files += 1
    const sourceMeta = { ...parsed.meta, legacy: '' }
    for (const [sessionId, entry] of parsed.sessions) claim(sessionId, entry, sourceMeta)
  }

  // 老账本兜底：只有在没有新格式来源文件时才用，避免同一份数据被读两遍。
  const idsWithFile = new Set([...meta.keys()])
  for (const builtin of Object.values(BUILTIN_SOURCES)) {
    if (idsWithFile.has(builtin.id)) continue
    const legacyPath = settings[builtin.legacy]
    if (!legacyPath) continue
    const sessions = builtin.id === 'whale-link' ? readWhaleLegacy(legacyPath) : readYunxiangLegacy(legacyPath)
    if (sessions.size === 0) continue
    files += 1
    const sourceMeta = { id: builtin.id, title: builtin.title, note: builtin.note, order: builtin.order, legacy: legacyPath }
    for (const [sessionId, entry] of sessions) claim(sessionId, entry, sourceMeta)
  }

  return { bySession, meta, conflicts, files }
}

/** 来源信息可后写：压成可比较的串，文件没变也能判断要不要补标。 */
function srcKey(src) {
  if (!src) return ''
  return [src.id, src.label, src.group, src.detail].join('\u0000')
}

/** 增量刷新台账：只重解析 size 或 mtime 变过的会话；消失的会话清掉。 */
function refreshLedger(settings, ledger) {
  const root = resolveHome(settings.sessionsRoot)
  const sources = readSources(settings)
  const seen = new Set()
  let parsed = 0
  let failed = 0
  let changed = false


  for (const project of safeReaddir(root)) {
    if (!project.isDirectory()) continue
    const projectDir = join(root, project.name)
    for (const entry of safeReaddir(projectDir)) {
      if (!entry.isDirectory()) continue
      // 主会话是 session-<id>；插件创建的会话目录是裸 uuid，之前这类全被跳过
      if (!entry.name.startsWith('session-') && !UUID_DIR.test(entry.name)) continue
      const sessionDir = join(projectDir, entry.name)
      const logName = findLogFile(sessionDir)
      if (!logName) continue
      const file = join(sessionDir, logName)
      let stat
      try {
        stat = statSync(file)
      } catch {
        continue
      }
      if (!stat.isFile() || stat.size === 0) continue
      seen.add(entry.name)
      const src = sources.bySession.get(entry.name)?.src
      const cached = ledger.sessions[entry.name]
      if (cached && cached.size === stat.size && cached.mtimeMs === stat.mtimeMs) {
        // 文件没变也要补标：来源登记常常比会话晚落盘（会话先建立、账本后写）
        if (srcKey(src) !== srcKey(cached.src)) {
          cached.src = src
          changed = true
        }
        continue
      }
      try {
        const parsedSession = parseSession(file, entry.name)
        ledger.sessions[entry.name] = {
          ...parsedSession,
          src,
          size: stat.size,
          mtimeMs: stat.mtimeMs,
        }
        parsed += 1
      } catch {
        failed += 1
        // 读坏不覆盖旧缓存：宁可显示旧数，也不把已统计过的会话抹掉。
      }
    }
  }

  for (const id of Object.keys(ledger.sessions)) {
    if (!seen.has(id)) { delete ledger.sessions[id]; changed = true }
  }
  // 来源元信息跟着台账走：没消耗的来源也能显示「本区间无消耗」，面板才看得见「它还在」。
  const meta = Object.fromEntries([...sources.meta.values()].map((item) => [item.id, item]))
  if (JSON.stringify(meta) !== JSON.stringify(ledger.sources ?? {})) {
    ledger.sources = meta
    changed = true
  }
  return {
    parsed,
    failed,
    sessions: seen.size,
    changed,
    sources: { files: sources.files, sessions: sources.bySession.size, conflicts: sources.conflicts },
  }
}

/* ---------------------------------------------------------------- 时间与价格 */

const formatterCache = new Map()

function formatterFor(timeZone) {
  let formatter = formatterCache.get(timeZone)
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      weekday: 'short',
      hourCycle: 'h23',
    })
    formatterCache.set(timeZone, formatter)
  }
  return formatter
}

const WEEKDAYS = { Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6, Sun: 7 }

function zonedParts(ms, timeZone) {
  const parts = {}
  for (const part of formatterFor(timeZone).formatToParts(new Date(ms))) {
    parts[part.type] = part.value
  }
  return {
    year: Number(parts.year),
    month: Number(parts.month),
    day: Number(parts.day),
    hour: Number(parts.hour),
    minute: Number(parts.minute),
    second: Number(parts.second),
    weekday: WEEKDAYS[parts.weekday] ?? 0,
  }
}

function zoneOffsetMs(ms, timeZone) {
  const p = zonedParts(ms, timeZone)
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - ms
}

function zonedStartOfDay(ms, timeZone) {
  const p = zonedParts(ms, timeZone)
  const guess = Date.UTC(p.year, p.month - 1, p.day)
  return guess - zoneOffsetMs(guess, timeZone)
}

function zonedStartOfMonth(ms, timeZone) {
  const p = zonedParts(ms, timeZone)
  const guess = Date.UTC(p.year, p.month - 1, 1)
  return guess - zoneOffsetMs(guess, timeZone)
}

function pad2(value) {
  return String(value).padStart(2, '0')
}

function dayKey(ms, timeZone) {
  const p = zonedParts(ms, timeZone)
  return `${p.year}-${pad2(p.month)}-${pad2(p.day)}`
}

function toMinutes(text) {
  const [hour, minute] = String(text).split(':').map(Number)
  return hour * 60 + (minute || 0)
}

function isPeak(table, ms, timeZone) {
  const peak = table?.peak
  if (!peak) return false
  const p = zonedParts(ms, timeZone)
  const weekdays = Array.isArray(peak.weekdays) ? peak.weekdays : [1, 2, 3, 4, 5]
  if (!weekdays.includes(p.weekday)) return false
  if (Array.isArray(peak.holidays) && peak.holidays.includes(dayKey(ms, timeZone))) return false
  const minutes = p.hour * 60 + p.minute
  for (const window of peak.windows ?? []) {
    if (!Array.isArray(window) || window.length !== 2) continue
    if (minutes >= toMinutes(window[0]) && minutes < toMinutes(window[1])) return true
  }
  return false
}

/** 下一次峰谷切换（最多向前找 3 天）；找不到返回 undefined。 */
function nextTransition(table, ms, timeZone) {
  const current = isPeak(table, ms, timeZone)
  let cursor = Math.ceil((ms + 1) / 60_000) * 60_000
  const limit = ms + 3 * 86_400_000
  while (cursor <= limit) {
    if (isPeak(table, cursor, timeZone) !== current) return { at: cursor, peak: !current }
    cursor += 60_000
  }
  return undefined
}

function rateFor(table, model, ms) {
  const models = table?.models ?? {}
  const entry = models[model] ?? models['*']
  if (!entry) return undefined
  const versions = Array.isArray(entry.versions) ? entry.versions.filter((v) => v && v.rates) : []
  if (versions.length === 0) return undefined
  const sorted = [...versions].sort((a, b) => String(a.from ?? '0000-00-00').localeCompare(String(b.from ?? '0000-00-00')))
  const day = dayKey(ms, table.timeZone || DEFAULT_TIME_ZONE)
  let chosen = sorted[0]
  for (const version of sorted) {
    if (!version.from || version.from <= day) chosen = version
  }
  return chosen.rates
}

function priceCall(table, call, timeZone) {
  const [ms, model, , input, output, cacheRead, cacheWrite] = call
  const rates = rateFor(table, model, ms)
  if (!rates) {
    return { known: false, cost: 0, saving: 0, peak: false, parts: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 } }
  }
  const peak = isPeak(table, ms, timeZone)
  const multiplier = peak ? 1 : Number(table?.peak?.offPeakMultiplier ?? 1)
  const part = (tokens, rate) => ((tokens * (rate ?? 0)) / 1e6) * multiplier
  const parts = {
    input: part(input, rates.input),
    output: part(output, rates.output),
    cacheRead: part(cacheRead, rates.cacheRead),
    cacheWrite: part(cacheWrite, rates.cacheWrite),
  }
  const cost = parts.input + parts.output + parts.cacheRead + parts.cacheWrite
  // 命中价与未命中价的差额：若没有缓存，这些 token 会按 input 价计。
  const saving = ((cacheRead * Math.max(0, (rates.input ?? 0) - (rates.cacheRead ?? 0))) / 1e6) * multiplier
  return { known: true, cost, saving, peak, parts }
}

/* ---------------------------------------------------------------- 聚合 */

function zonedMonthStart(year, month, timeZone) {
  const guess = Date.UTC(year, month - 1, 1)
  return guess - zoneOffsetMs(guess, timeZone)
}

function parseDayKey(text, timeZone) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(text ?? '').trim())
  if (!match) return undefined
  const guess = Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
  return guess - zoneOffsetMs(guess, timeZone)
}

function resolveRange(query, timeZone, now) {
  const period = typeof query.period === 'string' ? query.period : '30d'

  // 自定义区间优先：from/to 都是 YYYY-MM-DD
  if (typeof query.from === 'string' && typeof query.to === 'string') {
    const start = parseDayKey(query.from, timeZone)
    const endDay = parseDayKey(query.to, timeZone)
    if (start !== undefined && endDay !== undefined) {
      const end = Math.min(endDay + 86_400_000 - 1, now)
      return { start: Math.min(start, end), end, label: `${query.from} → ${query.to}` }
    }
  }

  // 按自然月：month:YYYY-MM
  if (period.startsWith('month:')) {
    const match = /^month:(\d{4})-(\d{2})$/.exec(period)
    if (match) {
      const year = Number(match[1])
      const month = Number(match[2])
      const start = zonedMonthStart(year, month, timeZone)
      const nextStart = month === 12 ? zonedMonthStart(year + 1, 1, timeZone) : zonedMonthStart(year, month + 1, timeZone)
      return { start, end: Math.min(nextStart - 1, now), label: `${year} 年 ${month} 月` }
    }
  }

  if (period === 'all') return { start: 0, end: now, label: '全部历史' }
  if (period === 'today') return { start: zonedStartOfDay(now, timeZone), end: now, label: '今天' }
  if (period === '7d') return { start: zonedStartOfDay(now - 6 * 86_400_000, timeZone), end: now, label: '近 7 天' }
  if (period === 'month') {
    const p = zonedParts(now, timeZone)
    return { start: zonedMonthStart(p.year, p.month, timeZone), end: now, label: `${p.year} 年 ${p.month} 月` }
  }
  return { start: zonedStartOfDay(now - 29 * 86_400_000, timeZone), end: now, label: '近 30 天' }
}

function shortPath(cwd) {
  if (!cwd) return '（未记录目录）'
  const home = homedir().replace(/\\/g, '/')
  const normalized = String(cwd).replace(/\\/g, '/')
  const sameHome = process.platform === 'win32' ? normalized.toLowerCase().startsWith(home.toLowerCase()) : normalized.startsWith(home)
  const text = sameHome ? `~${normalized.slice(home.length)}` : normalized
  const segments = text.split('/').filter(Boolean)
  if (segments.length <= 3) return text
  return `…/${segments.slice(-3).join('/')}`
}

function aggregate(ledger, table, query, timeZone, now, currentSessionId) {
  const range = resolveRange(query, timeZone, now)
  const filter = typeof query.session_id === 'string' ? query.session_id.trim() : ''
  const onlyCurrent = query.scope === 'current' && typeof currentSessionId === 'string'
  const globalScope = !filter && !onlyCurrent
  const groupBy = ['project', 'session', 'model', 'day', 'owner', 'source'].includes(query.group_by) ? query.group_by : 'project'
  const top = Math.min(Math.max(Number(query.top) || 15, 1), 50)
  const prevStart = range.start > 0 ? Math.max(0, range.start - (range.end - range.start)) : 0
  const monthStart = zonedStartOfMonth(now, timeZone)

  const totals = {
    calls: 0,
    input: 0,
    output: 0,
    cacheRead: 0,
    cacheWrite: 0,
    cost: 0,
    saving: 0,
    peakCost: 0,
    offPeakCost: 0,
    unpriced: 0,
    firstMs: 0,
    unpricedModels: new Set(),
    costParts: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
    thin: { calls: 0, cost: 0 },
    mtd: { calls: 0, cost: 0 },
    turns: 0,
    tools: 0,
  }
  const previous = { calls: 0, cost: 0, output: 0 }
  const days = new Map()
  const hours = new Map()
  const sameDay = range.start > 0 && dayKey(range.start, timeZone) === dayKey(range.end, timeZone)
  const groups = new Map()
  const sessionStats = new Map()
  const emptyTotals = () => ({ calls: 0, cost: 0, tokens: 0, input: 0, output: 0, cacheRead: 0, cacheWrite: 0 })
  // 来源各自一块：按登记里的 label 拆（如「跟谁聊」「哪一次任务」），主表照 groupBy 不变
  const sources = new Map()
  // 已登记之外的三类会话：未登记（插件漏登记）、子代理、人自己的主对话
  const unattributed = { totals: emptyTotals(), rows: new Map() }
  const delegated = { calls: 0, cost: 0 }

  const sourceBucket = (src) => {
    let bucket = sources.get(src.id)
    if (!bucket) {
      bucket = { id: src.id, title: src.title, note: src.note, order: src.order, totals: emptyTotals(), rows: new Map(), lastMs: 0, lastLabel: '' }
      sources.set(src.id, bucket)
    }
    return bucket
  }
  // 来源先按台账里的元信息建块：本区间没消耗也要能显示「无消耗 · 最近一次」。
  for (const meta of Object.values(ledger.sources ?? {})) {
    sourceBucket({ id: meta.id, title: meta.title, note: meta.note ?? '', order: Number(meta.order) || 50 })
  }

  const addCall = (row, input, output, cacheRead, cacheWrite, cost) => {
    row.calls += 1
    row.cost += cost
    row.tokens += input + output + cacheRead + cacheWrite
    row.input += input
    row.output += output
    row.cacheRead += cacheRead
    row.cacheWrite += cacheWrite
  }

  for (const session of Object.values(ledger.sessions)) {
    if (onlyCurrent && session.id !== currentSessionId) continue
    if (filter && !session.id.includes(filter)) continue
    let sessionInRange = 0
    for (const call of session.calls) {
      const [ms, model, , input, output, cacheRead, cacheWrite] = call
      const priced = priceCall(table, call, timeZone)
      // 来源的「最近一次」跨区间算：本区间为 0 时，界面要能说清它上次什么时候动过。
      if (session.src) {
        const bucket = sourceBucket(session.src)
        if (ms > bucket.lastMs) {
          bucket.lastMs = ms
          bucket.lastLabel = session.src.label
        }
      }
      if (globalScope && ms >= monthStart) {
        totals.mtd.calls += 1
        totals.mtd.cost += priced.cost
      }
      if (ms < range.start || ms > range.end) {
        if (prevStart > 0 && ms >= prevStart && ms < range.start) {
          previous.calls += 1
          previous.cost += priced.cost
          previous.output += output
        }
        continue
      }
      totals.calls += 1
      sessionInRange += 1
      if (!totals.firstMs || ms < totals.firstMs) totals.firstMs = ms
      totals.input += input
      totals.output += output
      totals.cacheRead += cacheRead
      totals.cacheWrite += cacheWrite
      totals.cost += priced.cost
      totals.saving += priced.saving
      totals.costParts.input += priced.parts.input
      totals.costParts.output += priced.parts.output
      totals.costParts.cacheRead += priced.parts.cacheRead
      totals.costParts.cacheWrite += priced.parts.cacheWrite
      if (priced.peak) totals.peakCost += priced.cost
      else totals.offPeakCost += priced.cost
      if (!priced.known) {
        totals.unpriced += 1
        totals.unpricedModels.add(model)
      }
      // 短问答背长上下文：输出很少，但一次读进去很多。
      if (input + cacheRead > 200_000 && output < 200) {
        totals.thin.calls += 1
        totals.thin.cost += priced.cost
      }
      if (session.src) {
        const bucket = sourceBucket(session.src)
        const rowKey = session.src.label || session.id
        let row = bucket.rows.get(rowKey)
        if (!row) {
          row = { label: session.src.label || session.id, group: session.src.group, detail: session.src.detail, id: session.id, lastMs: 0, ...emptyTotals() }
          bucket.rows.set(rowKey, row)
        }
        addCall(row, input, output, cacheRead, cacheWrite, priced.cost)
        addCall(bucket.totals, input, output, cacheRead, cacheWrite, priced.cost)
        row.lastMs = Math.max(row.lastMs, ms)
      } else if (!session.id.startsWith('session-') && !(Number(session.depth) > 0)) {
        // 裸 uuid 会话 + 没有任何来源登记：多半是某个插件烧的，而它忘了登记（或登记漏了一条）。
        let row = unattributed.rows.get(session.id)
        if (!row) {
          row = { id: session.id, label: session.title || session.id, cwd: session.cwd, lastMs: 0, ...emptyTotals() }
          unattributed.rows.set(session.id, row)
        }
        addCall(row, input, output, cacheRead, cacheWrite, priced.cost)
        addCall(unattributed.totals, input, output, cacheRead, cacheWrite, priced.cost)
        row.lastMs = Math.max(row.lastMs, ms)
      }
      if (Number(session.depth) > 0) {
        delegated.calls += 1
        delegated.cost += priced.cost
      }
      let stat = sessionStats.get(session.id)
      if (!stat) {
        stat = { calls: 0, cost: 0, label: session.title || session.id }
        sessionStats.set(session.id, stat)
      }
      stat.calls += 1
      stat.cost += priced.cost

      let key
      let label
      if (groupBy === 'project') {
        key = session.cwd || '(unknown)'
        label = shortPath(session.cwd)
      } else if (groupBy === 'session') {
        key = session.id
        label = session.title ? `${session.title.slice(0, 28)} · ${session.id.slice(8, 16)}` : session.id
      } else if (groupBy === 'owner') {
        key = session.src ? `${session.src.id}\u0000${session.src.label}` : 'other'
        label = session.src ? `${session.src.title} · ${session.src.label}` : '其他会话（主对话等）'
      } else if (groupBy === 'source') {
        const main = session.id.startsWith('session-') || Number(session.depth) > 0
        key = session.src ? session.src.id : main ? 'main' : 'unregistered'
        label = session.src ? session.src.title : main ? '主对话 / 子代理' : '未登记的插件会话'
      } else if (groupBy === 'model') {
        key = model
        label = model
      } else {
        key = dayKey(ms, timeZone)
        label = key
      }

      let bucket = groups.get(key)
      if (!bucket) {
        bucket = { label, calls: 0, input: 0, output: 0, cacheRead: 0, cacheWrite: 0, cost: 0, unpriced: 0 }
        groups.set(key, bucket)
      }
      bucket.calls += 1
      bucket.input += input
      bucket.output += output
      bucket.cacheRead += cacheRead
      bucket.cacheWrite += cacheWrite
      bucket.cost += priced.cost
      if (!priced.known) bucket.unpriced += 1

      const dk = dayKey(ms, timeZone)
      let day = days.get(dk)
      if (!day) {
        day = { day: dk, calls: 0, cost: 0, peakCost: 0, offPeakCost: 0, tokens: 0 }
        days.set(dk, day)
      }
      day.calls += 1
      day.cost += priced.cost
      day.tokens += input + output + cacheRead + cacheWrite
      if (priced.peak) day.peakCost += priced.cost
      else day.offPeakCost += priced.cost

      if (sameDay) {
        const hour = pad2(zonedParts(ms, timeZone).hour)
        let bucket = hours.get(hour)
        if (!bucket) {
          bucket = { hour, calls: 0, cost: 0, peakCost: 0, offPeakCost: 0, tokens: 0 }
          hours.set(hour, bucket)
        }
        bucket.calls += 1
        bucket.cost += priced.cost
        bucket.tokens += input + output + cacheRead + cacheWrite
        if (priced.peak) bucket.peakCost += priced.cost
        else bucket.offPeakCost += priced.cost
      }
    }
    // 轮次与工具调用是会话级计数：按「落在区间内的调用占比」折算，避免整段计入。
    if (sessionInRange > 0 && session.calls.length > 0) {
      const share = sessionInRange / session.calls.length
      totals.turns += (session.turns || 0) * share
      totals.tools += (session.tools || 0) * share
    }
  }

  const rows = [...groups.values()].sort((a, b) => b.cost - a.cost || b.cacheRead - a.cacheRead).slice(0, top)
  const zero = { calls: 0, cost: 0, peakCost: 0, offPeakCost: 0, tokens: 0 }
  let series
  let seriesUnit = 'day'
  if (range.start > 0) {
    series = []
    const dayStart = zonedStartOfDay(range.start, timeZone)
    if (sameDay) {
      // 单日区间（今天 / 自定义同一天）按小时出图：从 00:00 到当前小时（历史某天则到 23:00）。
      seriesUnit = 'hour'
      const dayKeyText = dayKey(range.start, timeZone)
      const lastHourStart = Math.min(range.end, dayStart + 86_400_000 - 1)
      for (let cursor = dayStart; cursor <= lastHourStart; cursor += 3_600_000) {
        const hour = pad2(zonedParts(cursor, timeZone).hour)
        series.push({ label: `${hour}:00`, full: `${dayKeyText} ${hour}:00`, ...(hours.get(hour) ?? zero) })
      }
    } else {
      for (let cursor = dayStart; cursor <= range.end; cursor += 86_400_000) {
        const key = dayKey(cursor, timeZone)
        series.push({ label: key.slice(5), full: key, ...(days.get(key) ?? zero) })
      }
    }
  } else {
    series = [...days.values()]
      .sort((a, b) => a.day.localeCompare(b.day))
      .map((day) => ({ label: day.day.slice(5), full: day.day, ...day }))
  }
  const sessions = [...sessionStats.values()].sort((a, b) => b.cost - a.cost)
  const longest = sessions.reduce((best, item) => (item.calls > (best?.calls ?? -1) ? item : best), null)
  const sourceList = [...sources.values()]
    .map((bucket) => ({
      ...bucket,
      share: totals.cost > 0 ? bucket.totals.cost / totals.cost : 0,
      rows: [...bucket.rows.values()].sort((a, b) => b.cost - a.cost || b.calls - a.calls),
      registered: bucket.rows.size > 0 || bucket.lastMs > 0,
    }))
    .sort((a, b) => b.totals.cost - a.totals.cost || a.order - b.order || a.title.localeCompare(b.title))
  const sourceById = new Map(sourceList.map((item) => [item.id, item]))
  const pick = (id) => sourceById.get(id)
  return {
    range,
    groupBy,
    top,
    totals,
    rows,
    series,
    seriesUnit,
    previous: range.start > 0 ? previous : null,
    sessions,
    longest,
    sources: sourceList,
    unattributed: {
      totals: unattributed.totals,
      share: totals.cost > 0 ? unattributed.totals.cost / totals.cost : 0,
      rows: [...unattributed.rows.values()].sort((a, b) => b.cost - a.cost || b.calls - a.calls),
    },
    delegated: {
      calls: delegated.calls,
      cost: delegated.cost,
      share: totals.cost > 0 ? delegated.cost / totals.cost : 0,
    },
    // 兼容老调用方与老面板：这两个字段由来源表推出来，口径一致。
    whaleLink: pick('whale-link')
      ? { totals: pick('whale-link').totals, share: pick('whale-link').share, owners: pick('whale-link').rows }
      : null,
    yunxiang: pick('yunxiang')
      ? { totals: pick('yunxiang').totals, share: pick('yunxiang').share, sessions: pick('yunxiang').rows }
      : null,
  }
}

/* ---------------------------------------------------------------- 渲染 */

function formatTokens(value) {
  if (!Number.isFinite(value) || value === 0) return '0'
  if (value >= 1e9) return `${(value / 1e9).toFixed(2)}B`
  if (value >= 1e6) return `${(value / 1e6).toFixed(2)}M`
  if (value >= 1e3) return `${(value / 1e3).toFixed(1)}k`
  return String(Math.round(value))
}

function formatMoney(value, table) {
  const symbol = table?.symbol ?? '¥'
  if (!Number.isFinite(value)) return `${symbol}—`
  if (value > 0 && value < 0.01) return `${symbol}${value.toFixed(4)}`
  return `${symbol}${value.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

function formatMoneySmall(value, table) {
  const symbol = table?.symbol ?? '¥'
  if (!Number.isFinite(value)) return `${symbol}—`
  return `${symbol}${value.toFixed(4)}`
}

function formatPercent(part, whole) {
  if (!whole) return '0%'
  return `${((part / whole) * 100).toFixed(1)}%`
}

function formatDateTime(ms, timeZone) {
  const p = zonedParts(ms, timeZone)
  return `${p.year}-${pad2(p.month)}-${pad2(p.day)} ${pad2(p.hour)}:${pad2(p.minute)}`
}

function priceBasisLine(table) {
  const peak = table?.peak ?? {}
  const windows = (peak.windows ?? []).map((w) => `${w[0]}–${w[1]}`).join('、')
  const multiplier = Number(peak.offPeakMultiplier ?? 1)
  return `高峰 ${windows || '未设'}（周一至周五，法定节假日除外），空闲价 ×${multiplier}`
}

function renderReport(result, context) {
  const { table, timeZone, scan, now } = context
  const { range, groupBy, totals, rows } = result
  const lines = []

  lines.push(`## AI 用度分析 · ${range.label}`)
  const startShown = range.start > 0 ? range.start : result.totals.firstMs || range.end
  lines.push(
    `区间 ${formatDateTime(startShown, timeZone)} → ${formatDateTime(range.end, timeZone)}（${timeZone}）｜口径：${table?.source ?? '价格表缺失'}｜${priceBasisLine(table)}`,
  )
  lines.push('')

  const costText = formatMoney(totals.cost, table)
  lines.push(`**合计 ${costText}**`)
  lines.push(
    `- 调用 ${totals.calls.toLocaleString('zh-CN')} 次 · 总 token ${formatTokens(totals.input + totals.output + totals.cacheRead + totals.cacheWrite)}`,
  )
  const promptTokens = totals.input + totals.cacheRead
  lines.push(
    `- 缓存命中读取 ${formatTokens(totals.cacheRead)}（命中率 ${formatPercent(totals.cacheRead, promptTokens)}）· 未命中输入 ${formatTokens(totals.input)} · 输出 ${formatTokens(totals.output)}${totals.cacheWrite ? ` · 缓存写 ${formatTokens(totals.cacheWrite)}` : ''}`,
  )
  lines.push(
    `- 成本拆分：高峰 ${formatMoney(totals.peakCost, table)}（${formatPercent(totals.peakCost, totals.cost)}）/ 空闲 ${formatMoney(totals.offPeakCost, table)}（${formatPercent(totals.offPeakCost, totals.cost)}）`,
  )
  const perCall = totals.calls ? totals.cost / totals.calls : 0
  const perCallTokens = totals.calls ? (totals.input + totals.cacheRead) / totals.calls : 0
  lines.push(
    `- 单次均摊 ${formatMoney(perCall, table)} · 单次平均上下文 ${formatTokens(perCallTokens)} token · 缓存命中若按未命中价计会多花 ${formatMoney(totals.saving, table)}`,
  )
  if (scan) {
    lines.push(`- 扫描：${scan.sessions} 个会话${scan.parsed ? `，本次新解析 ${scan.parsed} 个` : '，台账已是最新'}${scan.failed ? `，${scan.failed} 个读取失败已跳过` : ''}`)
    if (scan.sources) {
      lines.push(
        `- 来源登记：${scan.sources.files} 份文件 · ${scan.sources.sessions} 个会话${scan.sources.conflicts ? ` · ⚠ ${scan.sources.conflicts} 个会话被两个来源同时认领` : ''}`,
      )
    }
  }
  if (totals.unpriced > 0) {
    lines.push(
      `- ⚠ ${totals.unpriced} 次调用没有匹配价格（${[...totals.unpricedModels].join('、')}），已计 token、未计成本`,
    )
  }
  const holiday = holidayNotice(table, timeZone, now)
  if (holiday) lines.push(`- ⚠ ${holiday}`)
  lines.push('')

  const headers = { project: '项目', session: '会话', model: '模型', day: '日期', owner: '来源明细', source: '来源' }
  lines.push(`### 按${headers[groupBy] ?? groupBy}（前 ${rows.length} 项）`)
  lines.push('')
  lines.push(`| ${headers[groupBy] ?? groupBy} | 调用 | 缓存读 | 未命中输入 | 输出 | 成本 | 占比 |`)
  lines.push('|---|---:|---:|---:|---:|---:|---:|')
  for (const row of rows) {
    const name = String(row.label).replaceAll('|', '\\|')
    lines.push(
      `| ${name} | ${row.calls.toLocaleString('zh-CN')} | ${formatTokens(row.cacheRead)} | ${formatTokens(row.input)} | ${formatTokens(row.output)} | ${formatMoney(row.cost, table)} | ${formatPercent(row.cost, totals.cost)} |`,
    )
  }
  lines.push('')

  // 来源各自一块：会话是由谁开的、为什么开的，只有登记表知道。
  const sources = result.sources ?? []
  const withCalls = sources.filter((source) => source.totals.calls > 0)
  const withoutCalls = sources.filter((source) => source.totals.calls === 0 && source.lastMs > 0)
  for (const source of withCalls) {
    const head = source.note ? `${source.title}（${source.note}）` : source.title
    lines.push(`### ${head}`)
    lines.push('')
    lines.push(
      `**${source.title}合计 ${formatMoney(source.totals.cost, table)}**（占本区间 ${formatPercent(source.totals.cost, totals.cost)}）· 调用 ${source.totals.calls.toLocaleString('zh-CN')} 次 · token ${formatTokens(source.totals.tokens)}`,
    )
    if (groupBy !== 'owner' && source.rows.length > 0) {
      lines.push('')
      lines.push('| 明细 | 调用 | 缓存读 | 未命中输入 | 输出 | token | 成本 | 占比 |')
      lines.push('|---|---:|---:|---:|---:|---:|---:|---:|')
      for (const row of source.rows.slice(0, 12)) {
        const name = String(row.detail ? `${row.label}（${row.detail}）` : row.label).replaceAll('|', '\\|')
        lines.push(
          `| ${name} | ${row.calls.toLocaleString('zh-CN')} | ${formatTokens(row.cacheRead)} | ${formatTokens(row.input)} | ${formatTokens(row.output)} | ${formatTokens(row.tokens)} | ${formatMoney(row.cost, table)} | ${formatPercent(row.cost, source.totals.cost)} |`,
        )
      }
      if (source.rows.length > 12) lines.push('', `…另有 ${source.rows.length - 12} 项，用 group_by=owner 看全量。`)
    }
    lines.push('')
  }
  if (withoutCalls.length > 0) {
    lines.push('### 本区间没有消耗的来源')
    for (const source of withoutCalls) {
      lines.push(`- **${source.title}**：0 次调用；最近一次 ${formatDateTime(source.lastMs, timeZone)}（${source.lastLabel || '—'}）`)
    }
    lines.push('')
  }

  // 未登记：裸 uuid 会话没有被任何来源认领。多半是某个插件烧的，而它漏了登记。
  const unreg = result.unattributed
  if (unreg && unreg.totals.calls > 0) {
    lines.push('### 未登记的插件会话')
    lines.push('')
    lines.push(
      `**${formatMoney(unreg.totals.cost, table)}**（占本区间 ${formatPercent(unreg.totals.cost, totals.cost)}）· 调用 ${unreg.totals.calls.toLocaleString('zh-CN')} 次 · ${unreg.rows.length} 个会话`,
    )
    lines.push('')
    lines.push('| 会话 | 调用 | 成本 | 最近一次 |')
    lines.push('|---|---:|---:|---|')
    for (const row of unreg.rows.slice(0, 8)) {
      const name = String(row.label).slice(0, 40).replaceAll('|', '\\|')
      lines.push(`| ${name} | ${row.calls.toLocaleString('zh-CN')} | ${formatMoney(row.cost, table)} | ${formatDateTime(row.lastMs, timeZone)} |`)
    }
    if (unreg.rows.length > 8) lines.push('', `…另有 ${unreg.rows.length - 8} 个会话。`)
    lines.push('')
    lines.push(
      `这些会话没有来源登记（可能是新插件、或某个插件漏记了一条）。让它在自己的数据根写一份 \`${SOURCE_FILE_NAME}\`，下次报告就会单列成一块；格式见 \`docs/SOURCES.zh.md\`。`,
    )
    lines.push('')
  }
  if (result.delegated && result.delegated.calls > 0 && result.totals.calls > 0) {
    lines.push(
      `子代理（delegationDepth ≥ 1）：调用 ${result.delegated.calls.toLocaleString('zh-CN')} 次 · ${formatMoney(result.delegated.cost, table)}（占 ${formatPercent(result.delegated.cost, totals.cost)}），已计入合计。`,
    )
    lines.push('')
  }

  // 评价：先给结论，再给省钱动作。
  const evaluation = buildEvaluation(result, table, timeZone, now)
  if (evaluation) {
    const gradeText = { efficient: '高效', steady: '稳健', heavy: '偏重', poor: '待优化' }[evaluation.grade]
    const scored = evaluation.metrics.filter((item) => item.scored)
    const reference = evaluation.metrics.filter((item) => !item.scored)
    lines.push(`### 评价：${gradeText}（${evaluation.score}/100）`)
    lines.push(`- ${evaluation.verdict}`)
    lines.push(
      `- 每 1k 输出实际 ${formatMoneySmall(evaluation.costPerKOut, table)}（生成 ${formatMoneySmall(evaluation.genCostPerKOut, table)} + 重读 ${formatMoneySmall(evaluation.readCostPerKOut, table)}）`,
    )
    lines.push(`- ${scored.map((item) => `${item.label} ${item.value}`).join(' · ')}`)
    if (reference.length > 0) lines.push(`- 参考：${reference.map((item) => `${item.label} ${item.value}`).join(' · ')}`)
    for (const row of evaluation.compare) {
      const dir = Math.abs(row.change) < 0.001 ? '持平' : row.change > 0 ? '↑' : '↓'
      const previousText = row.unit === 'money' ? formatMoneySmall(row.previous, table) : Math.round(row.previous).toLocaleString('zh-CN') + ' token'
      lines.push(`- 较上期：${row.label} ${dir} ${Math.abs(row.change * 100).toFixed(1)}%（上期 ${previousText}）`)
    }
    lines.push(`- ${evaluation.basis}`)
    lines.push('')
  }

  // 省钱指导：与面板同一份，避免两处口径分叉。
  const coaching = buildCoaching(result, table, timeZone, now)

  if (coaching.length > 0) {
    lines.push('### 怎么用更省')
    for (const item of coaching) lines.push(`- **${item.title}**：${item.detail}`)
  }
  const status = describeCurrentPrice(table, timeZone, now)
  if (status) lines.push('', status)

  if (!table) {
    lines.push('')
    lines.push('价格表没读到：只统计 token，成本显示为 0。检查 `价格表.json` 是否存在且是合法 JSON。')
  }

  return lines.join('\n')
}

function whaleShare(part, whole) {
  return whole > 0 ? part / whole : 0
}

function cacheHitRate(totals) {
  const prompt = totals.input + totals.cacheRead
  return prompt ? totals.cacheRead / prompt : 0
}

/**
 * 价格表的节假日只覆盖到某一天：之后按工作日算，高峰期会把法定节假日算贵（×2）。
 * 这里只判断「表比今天旧」并说清后果，不改统计——补日期是人的事。
 */
function holidayNotice(table, timeZone, now) {
  const list = Array.isArray(table?.peak?.holidays) ? table.peak.holidays : []
  if (!list.length) return ''
  const last = list.map(String).sort().at(-1)
  const today = dayKey(now, timeZone)
  if (!last || today <= last) return ''
  const multiplier = Number(table?.peak?.offPeakMultiplier ?? 0.5)
  return `节假日表只覆盖到 ${last}（今天是 ${today}）：之后的法定节假日按工作日计价，成本可能偏高（高峰价 = 空闲 × ${Number.isFinite(multiplier) ? multiplier : 0.5}）。把后续日期补进 价格表.json 的 peak.holidays。`
}

function describeCurrentPrice(table, timeZone, now) {
  if (!table?.peak) return ''
  const peak = isPeak(table, now, timeZone)
  const next = nextTransition(table, now, timeZone)
  const multiplier = Number(table.peak.offPeakMultiplier ?? 1)
  const stateText = peak ? '高峰价' : '空闲价'
  if (!next) return `当前处于${stateText}。`
  const when = formatDateTime(next.at, timeZone)
  return `当前处于${stateText}；${when} 转${next.peak ? '高峰价' : `空闲价（×${multiplier}）`}。`
}

/** 从这批数直接算出的判断；报告与界面共用同一份，避免两处口径分叉。 */
function buildInsights(result, table, timeZone, now) {
  const { groupBy, totals, rows } = result
  const promptTokens = totals.input + totals.cacheRead
  const insights = []
  if ((groupBy === 'project' || groupBy === 'session') && rows.length > 0 && totals.cost > 0) {
    const topRow = rows[0]
    if (topRow.cost / totals.cost >= 0.25) {
      insights.push(`成本集中在「${topRow.label}」：占 ${formatPercent(topRow.cost, totals.cost)}，先动它性价比最高。`)
    }
  }
  const savingIfOffPeak = totals.peakCost * (1 - Number(table?.peak?.offPeakMultiplier ?? 1))
  if (savingIfOffPeak > 0.005) {
    insights.push(
      `低谷调度：${formatPercent(totals.peakCost, totals.cost)} 的成本落在高峰价；同样的用量全挪到空闲时段可省 ${formatMoney(savingIfOffPeak, table)}。`,
    )
  }
  const hitRate = cacheHitRate(totals)
  if (totals.calls > 0 && hitRate < 0.8) {
    insights.push(`缓存命中率 ${formatPercent(totals.cacheRead, promptTokens)}：偏低，长上下文重复请求会明显变贵。`)
  } else if (totals.calls > 0) {
    insights.push(
      `缓存命中率 ${formatPercent(totals.cacheRead, promptTokens)}：成本已主要压在上下文长度 × 调用次数上，减少无效轮次比换模型更直接。`,
    )
  }
  const holiday = holidayNotice(table, timeZone, now)
  if (holiday) insights.push(holiday)
  const status = describeCurrentPrice(table, timeZone, now)
  if (status) insights.push(status)
  return insights
}

/* ---------------------------------------------------------------- 评价 */

/** 按“低/高更好”的阶梯打分。steps 为 [[阈值, 分值], ...]，按从优到劣排列。 */
function lowScore(value, steps) {
  for (const [limit, score] of steps) if (value <= limit) return score
  return 3
}
function highScore(value, steps) {
  for (const [limit, score] of steps) if (value >= limit) return score
  return 3
}

/**
 * 对“这笔钱换来的东西”做结构评价：只看用量结构（产出密度、重读负担、轮次、
 * 峰谷、缓存、短问答），不看内容质量——内容好不好，日志里读不出来。
 */
function buildEvaluation(result, table, timeZone, now) {
  const { totals, previous } = result
  const calls = totals.calls
  const output = totals.output
  if (!calls || !output) return null

  const prompt = totals.input + totals.cacheRead
  const outputPerCall = output / calls
  const readPerOutput = prompt / output
  const callsPerTurn = totals.turns > 0 ? calls / totals.turns : 0
  const offPeakShare = totals.cost > 0 ? totals.offPeakCost / totals.cost : 0
  const hit = cacheHitRate(totals)
  const thinShare = totals.thin.calls / calls
  const costPerKOut = (totals.cost / output) * 1000
  const genCostPerKOut = (totals.costParts.output / output) * 1000
  const readCostPerKOut = ((totals.costParts.input + totals.costParts.cacheRead) / output) * 1000

  // 四个参与打分的维度：产出、重读、峰谷、缓存。轮次与短问答只作参考——
  // 它们混着工具往返，不能直接判成浪费。
  const metrics = [
    {
      key: 'output',
      label: '产出密度',
      value: `${Math.round(outputPerCall).toLocaleString('zh-CN')} token/次`,
      hint: '每次调用的输出量',
      issue: '每次调用的产出偏低',
      scored: true,
      max: 25,
      score: highScore(outputPerCall, [[1000, 25], [600, 19], [350, 12], [150, 7]]),
    },
    {
      key: 'read',
      label: '重读负担',
      value: `${Math.round(readPerOutput)}:1`,
      hint: '每产出 1 token 要读回多少上下文',
      issue: '每产出一单位输出要重读太多上下文',
      scored: true,
      max: 25,
      score: lowScore(readPerOutput, [[80, 25], [150, 19], [250, 12], [400, 7]]),
    },
    {
      key: 'peak',
      label: '峰谷利用',
      value: `${Math.round(offPeakShare * 100)}% 空闲`,
      hint: '成本落在空闲价的比例',
      issue: '高峰时段占得太多',
      scored: true,
      max: 25,
      score: highScore(offPeakShare, [[0.85, 25], [0.65, 19], [0.45, 12], [0.2, 7]]),
    },
    {
      key: 'cache',
      label: '缓存利用',
      value: `${(hit * 100).toFixed(1)}%`,
      hint: '缓存命中率',
      issue: '缓存没吃满',
      scored: true,
      max: 25,
      score: highScore(hit, [[0.97, 25], [0.9, 19], [0.8, 12], [0.6, 7]]),
    },
    {
      key: 'turn',
      label: '轮次密度',
      value: callsPerTurn ? `${callsPerTurn.toFixed(1)} 次/轮` : '—',
      hint: '每轮对话的模型调用次数（含工具往返，仅供参考）',
      scored: false,
      max: 0,
      score: 0,
    },
    {
      key: 'thin',
      label: '短问答占比',
      value: `${(thinShare * 100).toFixed(1)}%`,
      hint: '输出极少但读入很多的调用（含工具往返，仅供参考）',
      scored: false,
      max: 0,
      score: 0,
    },
  ]

  const scored = metrics.filter((item) => item.scored)
  const score = Math.round((scored.reduce((sum, item) => sum + item.score, 0) / (scored.length * 25)) * 100)
  const grade = score >= 80 ? 'efficient' : score >= 65 ? 'steady' : score >= 45 ? 'heavy' : 'poor'
  const weakest = [...scored].sort((a, b) => a.score - b.score)[0]
  const verdict =
    grade === 'efficient'
      ? `钱花得值：结构健康，主要余量在${weakest.label}。`
      : grade === 'steady'
        ? `整体合理，但${weakest.issue}——这是现在最值得动的一处。`
        : grade === 'heavy'
          ? `成本偏重：${weakest.issue}，先动它。`
          : `效率偏低：钱主要花在重读上下文上，先改结构再谈省钱。`

  const compare = []
  if (previous && previous.calls > 0 && previous.output > 0) {
    const prevCostPerK = (previous.cost / previous.output) * 1000
    const prevOutPerCall = previous.output / previous.calls
    if (prevCostPerK > 0) {
      const change = (costPerKOut - prevCostPerK) / prevCostPerK
      compare.push({ label: '每 1k 输出成本', current: costPerKOut, previous: prevCostPerK, change, better: change <= 0, unit: 'money' })
    }
    if (prevOutPerCall > 0) {
      const change = (outputPerCall - prevOutPerCall) / prevOutPerCall
      compare.push({ label: '每次调用产出', current: outputPerCall, previous: prevOutPerCall, change, better: change >= 0, unit: 'tokens' })
    }
  }

  return {
    score,
    grade,
    verdict,
    costPerKOut,
    genCostPerKOut,
    readCostPerKOut,
    metrics,
    compare,
    basis: '只看用量结构，不看内容质量',
  }
}

/* ---------------------------------------------------------------- 省钱指导 */

/**
 * 从这批数直接算出来的行动建议。每条只说「改什么、能省多少、依据是什么」，
 * 不做“多用好 AI”这类正确但无用的话。
 */
function buildCoaching(result, table, timeZone, now) {
  const { totals, rows, longest } = result
  if (!totals.calls) return []
  const promptTokens = totals.input + totals.cacheRead
  const multiplier = Number(table?.peak?.offPeakMultiplier ?? 1)
  const cacheShare = totals.cost > 0 ? totals.costParts.cacheRead / totals.cost : 0
  const outputShare = totals.cost > 0 ? totals.costParts.output / totals.cost : 0
  const hitRate = cacheHitRate(totals)
  const items = []

  // 1. 短问答背长上下文——最具体的浪费
  if (totals.thin.calls > 0 && totals.thin.cost / Math.max(totals.cost, 1e-9) >= 0.03) {
    items.push({
      level: 'warn',
      title: `${totals.thin.calls.toLocaleString('zh-CN')} 次「短问答」背着长上下文`,
      detail: `输出不到 200 token，但每次读进去 20 万以上，合计 ${formatMoney(totals.thin.cost, table)}（${formatPercent(totals.thin.cost, totals.cost)}）。这类多是工具往返和「确认一下／再改一句」：每一步都在重读全部上下文。减少不必要的确认轮次、把要求一次说清，是最直接的省法。`,
    })
  }

  // 2. 峰谷调度
  if (totals.peakCost > 0) {
    const saving = totals.peakCost * (1 - multiplier)
    if (saving > 0.05) {
      items.push({
        level: 'warn',
        title: `高峰时段花了 ${formatMoney(totals.peakCost, table)}（${formatPercent(totals.peakCost, totals.cost)}）`,
        detail: `同样的用量全挪到空闲时段可省 ${formatMoney(saving, table)}。长任务、批量分析、要跑很多轮的活，放到 18:00 后或周末；高峰只做短问答。`,
      })
    }
  }

  // 3. 钱花在“重读”还是“生成”
  if (cacheShare > 0.45) {
    const saving = totals.cost * cacheShare * 0.2
    items.push({
      level: 'info',
      title: `真正「生成」的只占成本 ${formatPercent(totals.costParts.output, totals.cost)}`,
      detail: `其余 ${formatPercent(totals.costParts.cacheRead, totals.cost)} 是每轮重读上下文（缓存命中率 ${formatPercent(hitRate, 1)}）。平均上下文 ${formatTokens(promptTokens / totals.calls)} token，它是成本的主因：同样任务把上下文压 20%，约省 ${formatMoney(saving, table)}。`,
    })
  }

  // 4. 会话长度
  if (longest && longest.calls >= 400) {
    items.push({
      level: 'info',
      title: `最长的一个会话 ${longest.calls.toLocaleString('zh-CN')} 次调用（${formatMoney(longest.cost, table)}）`,
      detail: `会话越长，后面每一步都在为前面全部内容重复付费。一个任务做完就新开一个，比在同一个会话里换话题省得多。`,
    })
  }

  // 5. 缓存状态
  if (hitRate < 0.9) {
    items.push({
      level: 'warn',
      title: `缓存命中率 ${formatPercent(hitRate, 1)}，偏低`,
      detail: `同一个问题在不同会话里反复问，会按未命中价重新收。尽量在同一会话里连续追问，少来回切。`,
    })
  } else if (hitRate >= 0.98) {
    items.push({
      level: 'good',
      title: `缓存已接近极限（命中率 ${formatPercent(hitRate, 1)}）`,
      detail: `命中价已经是未命中价的一个零头，这块没多少可挤了；下一步只能减上下文或减轮次，见前面「生成 vs 重读」和「会话过长」两条。`,
    })
  }

  // 6. 本月节奏（只在区间包含“现在”时给，否则会给正在看历史月份的人添乱）
  const coversNow = result.range.end >= now - 60_000
  if (coversNow && totals.mtd.cost > 0) {
    const p = zonedParts(now, timeZone)
    const monthStart = zonedMonthStart(p.year, p.month, timeZone)
    const nextStart = p.month === 12 ? zonedMonthStart(p.year + 1, 1, timeZone) : zonedMonthStart(p.year, p.month + 1, timeZone)
    const elapsed = Math.max(1, now - monthStart)
    const projected = (totals.mtd.cost / elapsed) * (nextStart - monthStart)
    items.push({
      level: 'info',
      title: `本月已花 ${formatMoney(totals.mtd.cost, table)}，按当前节奏月底约 ${formatMoney(projected, table)}`,
      detail: `这是按挂牌价的等值成本。把本月高峰时段的长任务挪到空闲，这部分费用能再省 ${formatPercent(1 - multiplier, 1)}。`,
    })
  }

  if ((result.groupBy === 'project' || result.groupBy === 'session') && rows.length > 0 && totals.cost > 0 && rows[0].cost / totals.cost >= 0.4) {
    items.push({
      level: 'info',
      title: `最大的一块是「${rows[0].label}」`,
      detail: `占 ${formatPercent(rows[0].cost, totals.cost)}。先看这个项目的会话：是需求反复，还是每步都在重读很长的上下文。前者改流程，后者改上下文结构。`,
    })
  }

  const rank = { warn: 0, info: 1, good: 2 }
  return items
    .sort((a, b) => (rank[a.level] ?? 3) - (rank[b.level] ?? 3))
    .slice(0, 6)
}

/** 界面用的 JSON：只放数字和字符串，Set 一律转数组，保证 lossless JSON。 */
function coverageOf(ledger, timeZone) {
  let first = 0
  let last = 0
  for (const session of Object.values(ledger.sessions)) {
    if (!session.first || !session.last) continue
    if (!first || session.first < first) first = session.first
    if (session.last > last) last = session.last
  }
  if (!first) return { from: null, to: null, months: [] }
  const months = []
  const startParts = zonedParts(first, timeZone)
  const endParts = zonedParts(last, timeZone)
  let year = startParts.year
  let month = startParts.month
  for (let guard = 0; guard < 120; guard += 1) {
    months.push(`${year}-${pad2(month)}`)
    if (year === endParts.year && month === endParts.month) break
    month += 1
    if (month > 12) {
      month = 1
      year += 1
    }
  }
  return { from: first, to: last, months: months.reverse() }
}

function wireReport(result, context) {
  const { table, timeZone, scan, now } = context
  const { range, groupBy, totals, rows } = result
  const promptTokens = totals.input + totals.cacheRead
  const startShown = range.start > 0 ? range.start : totals.firstMs || range.end
  const peak = table?.peak
  return {
    generatedAt: now,
    label: range.label,
    from: startShown,
    to: range.end,
    timeZone,
    groupBy,
    currency: table?.currency ?? 'CNY',
    symbol: table?.symbol ?? '¥',
    priceSource: table?.source ?? '',
    priceFetchedAt: table?.fetchedAt ?? '',
    coverage: context.coverage ?? null,
    peakRule: peak
      ? {
          windows: peak.windows ?? [],
          offPeakMultiplier: Number(peak.offPeakMultiplier ?? 1),
          weekdays: peak.weekdays ?? [1, 2, 3, 4, 5],
        }
      : null,
    current: peak
      ? (() => {
          const next = nextTransition(table, now, timeZone)
          return { peak: isPeak(table, now, timeZone), nextAt: next?.at ?? null, nextPeak: next?.peak ?? null }
        })()
      : null,
    totals: {
      calls: totals.calls,
      input: totals.input,
      output: totals.output,
      cacheRead: totals.cacheRead,
      cacheWrite: totals.cacheWrite,
      totalTokens: totals.input + totals.output + totals.cacheRead + totals.cacheWrite,
      cost: totals.cost,
      saving: totals.saving,
      peakCost: totals.peakCost,
      offPeakCost: totals.offPeakCost,
      costParts: totals.costParts,
      turns: Math.round(totals.turns),
      tools: Math.round(totals.tools),
      cacheHitRate: promptTokens ? totals.cacheRead / promptTokens : 0,
      avgCostPerCall: totals.calls ? totals.cost / totals.calls : 0,
      avgContextTokens: totals.calls ? promptTokens / totals.calls : 0,
      unpricedCalls: totals.unpriced,
      unpricedModels: [...totals.unpricedModels],
    },
    rows: rows.map((row) => ({
      label: row.label,
      calls: row.calls,
      input: row.input,
      output: row.output,
      cacheRead: row.cacheRead,
      cacheWrite: row.cacheWrite,
      cost: row.cost,
      share: totals.cost > 0 ? row.cost / totals.cost : 0,
    })),
    series: result.series,
    seriesUnit: result.seriesUnit,
    previous: result.previous,
    longest: result.longest ? { calls: result.longest.calls, cost: result.longest.cost, label: result.longest.label } : null,
    evaluation: buildEvaluation(result, table, timeZone, now),
    coaching: buildCoaching(result, table, timeZone, now),
    mtd: totals.mtd,
    sources: (result.sources ?? []).map((source) => ({
      id: source.id,
      title: source.title,
      note: source.note,
      totals: source.totals,
      share: source.share,
      lastMs: source.lastMs,
      lastLabel: source.lastLabel,
      rows: source.rows.map((row) => ({
        label: row.label,
        group: row.group,
        detail: row.detail,
        calls: row.calls,
        tokens: row.tokens,
        input: row.input,
        output: row.output,
        cacheRead: row.cacheRead,
        cacheWrite: row.cacheWrite,
        cost: row.cost,
        lastMs: row.lastMs,
        share: source.totals.cost > 0 ? row.cost / source.totals.cost : 0,
      })),
    })),
    unattributed: {
      totals: result.unattributed.totals,
      share: result.unattributed.share,
      rows: result.unattributed.rows.map((row) => ({
        id: row.id,
        label: row.label,
        cwd: row.cwd,
        calls: row.calls,
        cost: row.cost,
        tokens: row.tokens,
        lastMs: row.lastMs,
      })),
    },
    delegated: result.delegated,
    // 兼容：老面板按这两个字段渲染，值由来源表推出。
    whaleLink: result.whaleLink
      ? {
          totals: result.whaleLink.totals,
          share: result.whaleLink.share,
          owners: result.whaleLink.owners.map((row) => ({
            label: row.label,
            calls: row.calls,
            tokens: row.tokens,
            input: row.input,
            output: row.output,
            cacheRead: row.cacheRead,
            cacheWrite: row.cacheWrite,
            cost: row.cost,
            share: whaleShare(row.cost, result.whaleLink.totals.cost),
          })),
        }
      : null,
    yunxiang:
      result.yunxiang && result.yunxiang.totals.calls > 0
        ? {
            totals: result.yunxiang.totals,
            share: result.yunxiang.share,
            sessions: result.yunxiang.sessions.map((row) => ({
              label: row.label,
              detail: row.detail,
              calls: row.calls,
              tokens: row.tokens,
              input: row.input,
              output: row.output,
              cacheRead: row.cacheRead,
              cacheWrite: row.cacheWrite,
              cost: row.cost,
              share: result.yunxiang.totals.cost > 0 ? row.cost / result.yunxiang.totals.cost : 0,
            })),
          }
        : null,
    insights: buildInsights(result, table, timeZone, now),
    scan: scan
      ? { sessions: scan.sessions, parsed: scan.parsed, failed: scan.failed, sources: scan.sources ?? null }
      : null,
  }
}

/* ---------------------------------------------------------------- 对外入口 */

export async function buildReport(config = {}, query = {}, context = {}) {
  const settings = resolveSettings(config)
  const now = Date.now()
  const ledgerFile = resolveHome(settings.cacheFile)
  const ledger = await loadLedger(ledgerFile)
  const before = Object.keys(ledger.sessions).length
  const scan = refreshLedger(settings, ledger)
  if (scan.parsed > 0 || scan.changed || before === 0) {
    try {
      await saveLedger(ledgerFile, ledger)
    } catch {
      // 台账写不进去只影响下次扫描耗时，本次报告仍可用。
    }
  }

  let table
  try {
    table = JSON.parse(readFileSync(resolveHome(settings.priceFile), 'utf8'))
  } catch {
    table = undefined
  }
  const timeZone = table?.timeZone || settings.timeZone

  const normalized = { ...query }
  if (typeof normalized.month === 'string' && /^\d{4}-\d{2}$/.test(normalized.month.trim())) {
    normalized.period = `month:${normalized.month.trim()}`
  }
  const result = aggregate(ledger, table, normalized, timeZone, now, context.sessionId)
  const frame = { table, timeZone, scan, now, coverage: coverageOf(ledger, timeZone) }
  const text = renderReport(result, frame)
  return { text, data: wireReport(result, frame) }
}

function toolDefinition(settings) {
  return {
    name: 'ai_usage_report',
    description:
      '统计 AI 用度与成本：从本机会话日志读 provider 上报的每一次 token 用量，按项目 / 会话 / 模型 / 日期 / 来源 / 对话对象汇总，并按价格表（默认 DeepSeek 官方峰谷挂牌价）折算成钱，同时给出省钱建议。每个「来源」（任何自己开会话的插件）单独列一节，按它自己登记的明细拆（例如跟哪个对象聊、哪一次任务），登记见 docs/SOURCES.zh.md；本区间没消耗的来源会写「最近一次」，不会静默消失；没有被任何来源登记的插件会话单列为「未登记的插件会话」。用户问「10 月花了多少」用 month=2026-10；问任意区间用 from/to；本月用 period=month。group_by=owner 按来源+明细拆，source 按来源拆。scope=current 看当前对话。首次扫描历史日志要几秒，之后按文件增量。',
    parameters: {
      type: 'object',
      properties: {
        period: {
          type: 'string',
          enum: ['today', '7d', '30d', 'month', 'all'],
          description: '统计区间，默认 30d。',
        },
        scope: {
          type: 'string',
          enum: ['all', 'current'],
          description: 'all=全部会话（默认）；current=只看当前这次对话。',
        },
        group_by: {
          type: 'string',
          enum: ['project', 'session', 'model', 'day', 'owner', 'source'],
          description: '分组维度，默认 project。owner=按来源里的明细（如对话对象、任务名）拆；source=按来源拆。',
        },
        top: { type: 'integer', minimum: 1, maximum: 50, description: '分组表行数，默认 15。' },
        session_id: { type: 'string', description: '只统计某个会话，可只写 id 片段。' },
        month: { type: 'string', description: '按自然月，YYYY-MM，如 2026-10；优先于 period。' },
        from: { type: 'string', description: '自定义区间起点 YYYY-MM-DD；与 to 同时给才生效。' },
        to: { type: 'string', description: '自定义区间终点 YYYY-MM-DD；包含当天。' },
      },
      additionalProperties: false,
    },
    output: {
      schema: { type: 'object' },
      render: (_args, value) => [{ type: 'text', text: value?.text ?? '' }],
    },
    execute: async (args, exec) => {
      const report = await buildReport(settings, args && typeof args === 'object' ? args : {}, {
        sessionId: exec?.agent?.session?.id,
      })
      return { text: report.text }
    },
  }
}
