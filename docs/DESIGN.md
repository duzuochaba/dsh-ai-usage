# Usage analysis · Design and implementation

English | [中文](DESIGN.zh.md)

> Engineering doc for maintainers. For usage, see [`../README.md`](../README.md).

## 1. Positioning

It uses only the usage **reported by providers in session logs** and does three things: cost (with an editable price table), break down (session / project / model / date / source), and suggest (heuristic evaluation + action items).

All data comes from the local `~/.dsh/sessions/<project>/<session directory>/session.v4.jsonl.zstd`. It does not call models, intercept requests or modify sessions.

## 2. Data pipeline

| Item | Source |
|:--|:--|
| Tokens for each call | `usage` of `assistant/message`: `inputTokens` / `outputTokens` / `cacheReadTokens` / `cacheWriteTokens` |
| Time, model, provider | the message's `time` and `message.source` (peak/off-peak is decided per message using `timeZone`) |
| Project, title | session header `cwd`; `session/title` |
| Source and detail | `用度来源.json` under each plugin's data root (see `docs/SOURCES.md`) |
| Session hierarchy | session header `delegationDepth`: `0` + bare uuid + no registration = unregistered plugin session; `≥1` = subagent (listed separately, not counted as unregistered) |
| Turns, tool round trips | counts from `turn/start` and `tool/call` (used as evaluation reference) |

**How scanning works**: after multi-frame zstd decompression only the line types above are parsed; message bodies and tool results never enter memory. Session directories accept both `session-<id>` and a bare uuid. The ledger is cached in `cacheFile` (default `~/.dsh/cache/dsh-ai-usage/台账.json`), incrementally by `(size, mtime)`, and rebuilt in full when the version does not match; deleting it triggers an automatic rebuild.

**No guessing sources**: guessing attribution from cwd / title / heartbeats would mix in subagents and cross-project sessions, and be wrong in a way that looks right. There are only two kinds of source: the declaration table, or an explicit "unregistered".

## 3. Pricing rules

By default it uses DeepSeek official list prices (CNY / million tokens). `价格表.json` stores peak prices; the off-peak price = peak price × `offPeakMultiplier` (default 0.5).

- Peak/off-peak rule (default example): Monday to Friday 09:00–12:00 and 14:00–18:00 are peak, everything else is off-peak (including weekends and public holidays all day).
- `holidays` must be filled in for the current year's holiday schedule; when it is stale the report warns (later holidays are priced as working days, which may overstate cost).
- `versions` takes the last version with `from <= call date`, so price changes are supported.
- An unpriced model first tries the `"*"` wildcard; if neither matches it is counted as "unpriced": tokens are still counted, cost is not.
- Changing the price table needs no restart; it takes effect on the next call.

## 4. Evaluation algorithm

Four dimensions, 25 points each:

| Dimension | Calculation | Thresholds (good → poor) |
|:--|:--|:--|
| Output density | output tokens ÷ number of calls | ≥1000→25; ≥600→19; ≥350→12; ≥150→7 |
| Re-read burden | (uncached input + cache read) ÷ output | ≤80→25; ≤150→19; ≤250→12; ≤400→7 |
| Off-peak utilization | off-peak cost ÷ total cost | ≥85%→25; ≥65%→19; ≥45%→12; ≥20%→7 |
| Cache utilization | cache read ÷ (uncached input + cache read) | ≥97%→25; ≥90%→19; ≥80%→12; ≥60%→7 |

Grades: ≥80 efficient · ≥65 solid · ≥45 heavy · <45 needs improvement. Turn density and short Q&A share are displayed only and not scored. The verdict names the weakest dimension; thresholds live in `buildEvaluation` in `index.js`.

**Suggestions** (`buildCoaching`, at most 6, warn → info → good): short Q&A carried over long context, peak/off-peak scheduling, generation vs re-reading, overly long sessions, cache state, this month's pace, the largest chunk (top group ≥40%).

## 5. Read-only API

- `GET /ai-usage/report?period=30d&group_by=project&top=12` (also accepts `period=month:2026-10`, `from=…&to=…`)
- Main response fields: `totals` (calls / input / output / cacheRead / cacheWrite / cost / peakCost / offPeakCost / turns / tools / cacheHitRate / avgCostPerCall), `series`, `rows`, `previous`, `evaluation`, `coaching`, `sources`, `unattributed`, `delegated`, `coverage`, `current`, `peakRule`.

Both endpoints are registered on DSH `webServer` and follow DSH's access control; they return only aggregate numbers, paths and titles, never conversation bodies.

## 6. Entry points and UI

- Placement: right sidebar tab + session title bar button; it does not take over the main view.
- Panel from top to bottom: period bar → totals card → evaluation card → suggestions → peak/off-peak split → cost curve → source cards → unregistered sessions → project ranking.
- Time ranges: Today / 7 days / 30 days / This month / All; month dropdown; custom start/end.

## 7. Directory structure and maintenance points

```text
dsh-ai-usage/
├── index.js          # Host: scan logs, ledger, buildReport / buildEvaluation / buildCoaching, tools, two endpoints
├── client.js         # Client: right sidebar panel
├── cordis.patch.yml  # plugin row and default configuration
├── 价格表.json        # unit prices, peak/off-peak windows, holidays
├── locale/ · icon.svg
├── 模板/登记来源.mjs
├── docs/
└── README.md
```

- Change evaluation / suggestions: `buildEvaluation` / `buildCoaching`.
- Change rules: pricing → `价格表.json`; sources → `docs/SOURCES.md`.
- After changing code: toggle the plugin off and on once in plugin management (Host); `client.js` changes additionally need a page refresh.

## 8. Failure isolation and known limitations

- Unreadable price table → tokens only; corrupt log → skip that session; unwritable ledger → only affects how long the next scan takes.
- Failed requests, usage from other machines and the in-flight turn may be missing; a failed request that never wrote `assistant/message` is not in the log.
- Project names show the last three segments of `cwd`; data is still grouped by the full path.
- The evaluation is heuristic and does not judge content quality; list price ≠ actual bill.
- It only covers the local `~/.dsh/sessions`; it needs Node ≥ 22.15 for `zstdDecompressSync`.
- The legacy ledger fallback keys `whaleLinkLedger` / `yunxiangLedger` are off by default (not read unless configured); new plugins should register via the `用度来源.json` convention.

## 9. Changelog (public)

- 2026-12-20 Public first release v0.1.0: renamed to `dsh-ai-usage`, added MIT license, public README and design doc; content corresponds to internal v1.7.1.
- 2026-12-15 v1.7.1: short paths now accept backslashes and Windows case differences; README states Node ≥ 22.15.
- 2026-12-04 v1.5.0: sources switched to generic declaration (`用度来源.json`); added "unregistered plugin sessions" and zero-consumption grey source cards; `group_by` gains `source`.
