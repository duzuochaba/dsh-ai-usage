# 用度分析 · 设计与实现

中文 | [English](DESIGN.md)

> 面向维护者的工程文档。用法见 [`../README.zh.md`](../README.zh.md)。

## 1. 定位

只用 provider 在会话日志里**上报的用量**，做三件事：算钱（按可改的价格表）、拆账（会话 / 项目 / 模型 / 日期 / 来源）、给建议（启发式评价 + 行动建议）。

数据全部来自本机 `~/.dsh/sessions/<项目>/<会话目录>/session.v4.jsonl.zstd`。不调模型、不拦请求、不改会话。

## 2. 数据管线

| 对象 | 来源 |
|:--|:--|
| 每一次调用的 token | `assistant/message` 的 `usage`：`inputTokens` / `outputTokens` / `cacheReadTokens` / `cacheWriteTokens` |
| 时间、模型、provider | 消息的 `time` 与 `message.source`（按 `timeZone` 判峰谷，逐条消息判） |
| 项目、标题 | 会话头 `cwd`；`session/title` |
| 来源与明细 | 各插件数据根下的 `用度来源.json`（见 `docs/SOURCES.zh.md`） |
| 会话层级 | 会话头 `delegationDepth`：`0` + 裸 uuid + 无登记 = 未登记的插件会话；`≥1` = 子代理（单列，不算未登记） |
| 轮次、工具往返 | `turn/start` 与 `tool/call` 计数（评价参考） |

**扫描方式**：多帧 zstd 解压后只解析上述几类行；正文与工具结果不进内存。会话目录同时接受 `session-<id>` 与裸 uuid。台账缓存在 `cacheFile`（默认 `~/.dsh/cache/dsh-ai-usage/台账.json`），按 `(size, mtime)` 增量，版本不符整份重建；删掉自动重建。

**不猜来源**：按 cwd / 标题 / 心跳猜归属会把子代理、跨项目会话混进来，而且错得像对的。只有两种来源：登记表，或者明说「未登记」。

## 3. 计价口径

默认用 DeepSeek 官方挂牌价（元 / 百万 token）。`价格表.json` 里写高峰价，空闲价 = 高峰价 × `offPeakMultiplier`（默认 0.5）。

- 峰谷规则（示例默认）：周一至周五 09:00–12:00、14:00–18:00 为高峰，其余空闲（含周末、法定节假日全天）。
- `holidays` 需要按当年放假安排自己补；过期时报告会提示（之后的节假日按工作日计价，成本可能偏高）。
- `versions` 按 `from <= 调用日期` 取最后一版，支持调价。
- 未定价模型先试 `"*"` 通配；都没有就计「未定价」：token 照算、成本不计。
- 改价格表不需要重启，下一次调用即生效。

## 4. 评价算法

四项打分各 25 分：

| 维度 | 计算 | 阈值（好 → 差） |
|:--|:--|:--|
| 产出密度 | 输出 token ÷ 调用次数 | ≥1000→25；≥600→19；≥350→12；≥150→7 |
| 重读负担 | （未命中输入 + 缓存读）÷ 输出 | ≤80→25；≤150→19；≤250→12；≤400→7 |
| 峰谷利用 | 空闲成本 ÷ 总成本 | ≥85%→25；≥65%→19；≥45%→12；≥20%→7 |
| 缓存利用 | 缓存读 ÷（未命中输入 + 缓存读） | ≥97%→25；≥90%→19；≥80%→12；≥60%→7 |

档位：≥80 高效 · ≥65 稳健 · ≥45 偏重 · <45 待优化。轮次密度与短问答占比只展示不打分。结论句点名最弱的一项；阈值在 `index.js` 的 `buildEvaluation`。

**建议**（`buildCoaching`，最多 6 条，warn → info → good）：短问答背长上下文、峰谷调度、生成 vs 重读、会话过长、缓存状态、本月节奏、最大的一块（分组 Top1 占 ≥40%）。

## 5. 只读接口

- `GET /ai-usage/report?period=30d&group_by=project&top=12`（也接受 `period=month:2026-10`、`from=…&to=…`）
- 返回的主要字段：`totals`（calls / input / output / cacheRead / cacheWrite / cost / peakCost / offPeakCost / turns / tools / cacheHitRate / avgCostPerCall）、`series`、`rows`、`previous`、`evaluation`、`coaching`、`sources`、`unattributed`、`delegated`、`coverage`、`current`、`peakRule`。

两个接口都注册在 DSH `webServer` 上，沿用 DSH 的访问控制；只返回汇总数字、路径、标题，不含对话正文。

## 6. 入口与界面

- 座位：右侧栏页签 + 会话标题栏按钮；不占主界面。
- 面板自上而下：时段条 → 合计卡 → 评价卡 → 建议 → 峰谷拆分 → 成本曲线 → 来源卡 → 未登记会话 → 项目排行。
- 时间区间：今天 / 7 天 / 30 天 / 本月 / 全部；按月下拉；自定义起止。

## 7. 目录结构与维护点

```text
dsh-ai-usage/
├── index.js          # Host：扫日志、台账、buildReport / buildEvaluation / buildCoaching、工具、两个接口
├── client.js         # Client：右侧栏面板
├── cordis.patch.yml  # 插件行与默认配置
├── 价格表.json        # 单价、峰谷时段、节假日
├── locale/ · icon.svg
├── 模板/登记来源.mjs
├── docs/
└── README.md
```

- 改评价/建议：`buildEvaluation` / `buildCoaching`。
- 改口径：计价 → `价格表.json`；来源 → `docs/SOURCES.zh.md`。
- 改代码后：插件管理里关一次再开一次（Host）；`client.js` 变更另刷新页面。

## 8. 失败隔离与已知限制

- 价格表读不到 → 只出 token；日志读坏 → 跳过该会话；台账写不进 → 只影响下次扫描耗时。
- 失败请求、跨机用量、进行中的一轮缺数；失败请求若未落 `assistant/message` 则不在日志里。
- 项目名取 `cwd` 末三段显示，数据仍按完整路径分组。
- 评价是启发式，不评价内容质量；挂牌价 ≠ 账单实付。
- 只覆盖本机 `~/.dsh/sessions`；需要 Node ≥ 22.15 的 `zstdDecompressSync`。
- 旧账本兜底键 `whaleLinkLedger` / `yunxiangLedger` 默认关闭（不配置就不读）；新插件请按 `用度来源.json` 约定登记。

## 9. 变更记录（公开版）

- 2026-12-20 公开首发 v0.1.0：改名 `dsh-ai-usage`，补齐 MIT 许可、公开 README 与设计文档；内容对应内部 v1.7.1。
- 2026-12-15 v1.7.1：短路径兼容反斜杠与 Windows 大小写；README 写明 Node ≥ 22.15。
- 2026-12-04 v1.5.0：来源改成通用登记（`用度来源.json`）；新增「未登记的插件会话」与来源零消耗灰卡；`group_by` 加 `source`。
