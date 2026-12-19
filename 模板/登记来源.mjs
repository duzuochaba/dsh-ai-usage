/**
 * 来源登记 · 可复制助手（模板，不是依赖）
 *
 * 任何会替用户开 Agent 会话的插件都可以把这段抄进自己的代码里：
 * 会话一建立就 `registerUsageSession(...)`，用度分析下次读报告就会把它单独成块。
 * 约定全文见 `docs/SOURCES.zh.md`；本文件不上架、不被别的插件 import。
 *
 * 用法：
 *   import { registerUsageSession } from './用度登记.mjs'
 *   registerUsageSession({
 *     root: DATA_ROOT,                      // 插件自己的数据根，如 ~/my-plugin
 *     source: { id: 'my-plugin', title: '我的插件', note: '任务 / 提醒', order: 10 },
 *     sessionId,                            // 会话目录名原样
 *     label: collabName ? `协同 · ${collabName}` : peerName,
 *     group: collabName ? '协同' : '好友',
 *     detail: sessionTitle,
 *   })
 */
import { readFileSync, writeFileSync, renameSync } from 'node:fs'
import { join } from 'node:path'

const FILE_NAME = '用度来源.json'

export function registerUsageSession({ root, source, sessionId, label, group = '', detail = '', updatedAt = Date.now() }) {
  if (!root || !source?.id || !sessionId) return false
  const file = join(root, FILE_NAME)
  let data = { version: 1, source, sessions: {} }
  try {
    const parsed = JSON.parse(readFileSync(file, 'utf8'))
    if (parsed && typeof parsed === 'object' && parsed.sessions && typeof parsed.sessions === 'object') {
      // 保留文件里已有的项：只增改自己这一条，别人的记录不碰。
      data = {
        version: 1,
        source: { ...source, ...(parsed.source && typeof parsed.source === 'object' ? parsed.source : {}) },
        sessions: parsed.sessions,
      }
    }
  } catch {
    /* 首次或文件写坏：重建，不抛给调用方——登记失败不能影响主流程。 */
  }
  data.sessions[sessionId] = { label: String(label || sessionId), group, detail, updatedAt }
  try {
    const tmp = `${file}.${process.pid}.tmp`
    writeFileSync(tmp, `${JSON.stringify(data, null, 2)}\n`, { mode: 0o600 })
    renameSync(tmp, file)
    return true
  } catch {
    return false
  }
}
