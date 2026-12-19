# Usage analysis · dsh-ai-usage

English | [中文](README.zh.md)

> DeepSeek Harness (DSH) plugin · Host + Client · version 0.1.0

Turn the token usage that providers report in **local session logs** into money, split by session / project / model / date / peak-off-peak hours. You get an **efficiency score** and concrete suggestions for spending less. Nothing is re-estimated: the price table is a JSON you can edit. The panel lives in the right sidebar and takes no model context.

**What it saves you:** breaks every token bill down by session, project and peak/off-peak hours and points at the first thing to fix — less wasted spend and no digging through logs.

![Usage analysis panel with fictional demo data: totals, efficiency score, suggestions, daily cost and project breakdown.](docs/screenshot.jpg)

> Screenshot: real DSH UI with fictional demo data; no real account or project is shown.


## What it answers

| Question | Where to look |
|---|---|
| How much did this conversation cost? | Tool with `scope=current`; panel "Today" |
| Which project is the most expensive? | Group by `cwd`; project ranking in the panel |
| How much did October cost? | Tool with `month=2026-10`; panel "By month" |
| How much goes to generation vs re-reading context? | Per-1k-output cost split into generation + re-read |
| Is my usage efficient? | 0–100 efficiency score + one-line verdict |
| How can I spend less? | Up to 6 actionable suggestions, usually with amounts |
| Run more now or later? | Peak/off-peak bar: current state, next switch, time left |
| How much did an external source spend? | Tool with `group_by=owner`; source cards (split by the source's own labels) |
| Which other plugins burn tokens? | "Unregistered plugin sessions" card; same section in the report |
| Why is a source missing today? | It never silently disappears: the report lists "last seen", the panel shows a zero card |

## What it is not

- **Not a content-quality score.** Logs only contain tokens, time and sessions; the score measures usage structure.
- **Not a bill reconciliation.** Defaults to official list prices ("equivalent cost"); your actual bill is authoritative.
- **Does not intercept requests or modify sessions.** It only reads logs already on disk.
- **Does not store conversation bodies.** The ledger keeps time, model, provider, four token counts, cwd and title.

## Usage

### In chat: the `ai_usage_report` tool

Ask e.g. "How much did AI cost over the last 30 days, and which project is the most expensive?", "How much did October cost?" (`month=2026-10`), "How much did this conversation cost?" (`scope=current`), "Can I save by moving everything to off-peak hours?".

| Parameter | Values | Meaning |
|---|---|---|
| `period` | `today` / `7d` / `30d` / `month` / `all` | default `30d` |
| `month` | `YYYY-MM` | natural month, takes precedence over `period` |
| `from` / `to` | `YYYY-MM-DD` | custom range, both required to take effect |
| `scope` | `all` / `current` | `current` = this conversation only |
| `group_by` | `project` / `session` / `model` / `day` / `owner` / `source` | default `project`; `owner` = source details, `source` = source |
| `top` | 1–50 | number of grouped rows, default 15 |
| `session_id` | any id fragment | restrict to one session |

The tool and the panel share one `buildReport`: same evaluation, same suggestions, same accounting.

### Panel

**Entry**: the bar-chart button right of the session title; or right sidebar "+" → "用度分析".

From top to bottom: peak/off-peak bar → totals card (cost, cache hit rate, calls / tokens / average) → evaluation card (0–100, four dimensions, per-1k-output cost) → how to spend less → peak split bar → cost curve (by day; by hour for "today") → source cards → unregistered plugin sessions → project ranking.

Ranges: Today / 7 days / 30 days / This month / All; month dropdown; custom start/end dates.


## Install

```sh
dsh plugin --profile desktop add github:duzuochaba/dsh-ai-usage
```

Requires DSH `^0.3.0-rc.4`, **Node ≥ 22.15** (uses `node:zlib` `zstdDecompressSync` for `.jsonl.zstd`), no npm dependencies.

After changing code: toggle the plugin off/on once in Plugin Manager (Host reloads); refresh the page for `client.js` changes. Editing `价格表.json` needs no restart.

## Configuration (`cordis.patch.yml`)

- `sessionsRoot`: session log root, default `~/.dsh/sessions`
- `timeZone`: default `Asia/Shanghai`; the price table's `timeZone` wins
- `priceFile`: price table, default `价格表.json` in the plugin directory (edit `models` rates and `peak` windows / holidays; effective on the next call)
- `cacheFile`: ledger at `~/.dsh/cache/dsh-ai-usage/台账.json`; delete to rebuild
- `sourceDirs`: scan these directories' children for source declarations (`用度来源.json`); default `~/.dsh` (add your plugin data dirs if elsewhere)
- `sourceFiles`: explicit source declaration files

## Cost and privacy

- **Always-on cost**: one tool schema (~1k characters per request); **zero system-prompt injection**; UI takes no tokens.
- **Speed**: first full scan of `~/.dsh/sessions` takes seconds; afterwards incremental by `(size, mtime)`; warm reads are fast (depends on log size).
- **Failure isolation**: unreadable price table → tokens only; bad log → that session is skipped; unwritable ledger → only slows the next scan. Sessions are never affected.
- **Privacy**: reads local logs only; `/ai-usage/report` is registered on DSH's web server (DSH access control applies) and return aggregates, project paths, session titles and source labels — no conversation bodies.

## Known limitations

- The evaluation is heuristic, not a substitute for human judgment.
- List price ≠ actual bill; plans, discounts and credits are not included — edit the table.
- Failed requests, usage on other machines and the in-flight turn may be missing.
- Project names show the last three `cwd` segments; extremely rare same-name paths can look like one row (data still groups by full path).
- Covers only local `~/.dsh/sessions`.
- **Sources are declared, not guessed**: see [`docs/来源登记约定.md`](docs/来源登记约定.md) — a plugin writes `用度来源.json` in its own data root and this plugin discovers it.
- Unregistered plugin sessions land in "unregistered plugin sessions" — a hint, not an error.
- One session belongs to one source (session granularity).
- **Holidays are hand-maintained**: `peak.holidays` only covers dates you entered; the report warns when the table looks stale.

## Docs

- Design, pricing, evaluation, read-only APIs, maintenance: [`docs/DESIGN.md`](docs/DESIGN.md) (Chinese)
- Source declaration convention: [`docs/来源登记约定.md`](docs/来源登记约定.md) (Chinese)

## License

[MIT](LICENSE)
