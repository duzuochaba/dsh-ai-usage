# Source declaration convention: whoever opens the session declares it

English | [中文](SOURCES.zh.md)

> Convention version v1 · Audience: **any plugin that opens an Agent session on behalf of the user**
> The consumer is the usage analysis plugin (`dsh-ai-usage`); this document is the single source of truth for how it recognizes sources.

## 1. Why this convention exists

The session log (`~/.dsh/sessions/<project>/<session>/session.v4.jsonl.zstd`) tells you **how many tokens were spent**, but not **who opened the session or why**. When a plugin opens a session for the user, the money lands in the total, but you cannot tell which plugin or which task burned it.

If every source had to be added by changing the usage analysis code, **every new plugin that burns tokens would mean a change to usage analysis and a new release**. It is now a file convention: the plugin that creates the session writes a JSON file itself, and usage analysis discovers it by directory — a new plugin never has to touch a line of its code.

## 2. Where to put it

```
<plugin data root>/用度来源.json          ← must be named exactly this
```

By default usage analysis scans the **next level below** `~/.dsh` for `用度来源.json`, so it is enough for the plugin data root to live there:

| Location | Covers |
|:--|:--|
| `~/.dsh/*/用度来源.json` | DSH plugin data directories (scanned by default) |

Is the data root somewhere else? Add the path to the `ai-usage` config in `cordis.patch.yml`; no code change is needed:

```yaml
- insert:
    - id: ai-usage
      name: 'dsh-ai-usage'
      config:
        sourceDirs: ['~/.dsh', '~/别的地方']   # scan the next level below these directories
        sourceFiles: ['~/某插件/来源.json']                 # or point at files directly
```

## 3. What the file looks like

```json
{
  "version": 1,
  "source": { "id": "my-plugin", "title": "我的插件", "note": "任务 / 提醒", "order": 10 },
  "sessions": {
    "466e95e1-00fe-4dd3-bb23-d5293898f2a6": {
      "label": "项目 A",
      "group": "任务",
      "detail": "",
      "updatedAt": 1796319000000
    }
  }
}
```

| Field | Required | Description |
|:--|:--:|:--|
| `source.id` | ✓ | Stable identifier; the report and panel merge by it. You may change the title, but not the id |
| `source.title` | ✓ | Display name; also the report section title |
| `source.note` | | Subtitle in parentheses, e.g. "任务 / 提醒" (tasks / reminders) |
| `source.order` | | Sort weight for equal cost, smaller first; default 50 |
| `sessions.<sessionId>` | ✓ | Key is the **session directory name verbatim** (`session-<uuid>` or bare uuid), with no prefix transformation |
| `.label` | ✓ | How this row is named: which object it talks with, which task; multiple sessions with the same label merge into one row |
| `.group` | | Second-level group (tasks / reminders / group chats etc.), for finer UI breakdown |
| `.detail` | | Subtitle (session title), appended after the label for display |
| `.updatedAt` | | Millisecond timestamp; when two sources claim the same session, the newer one wins |

**Do not** put tokens, amounts, paths or conversation bodies in it — tokens are always read from the session log; this file holds only the "claim relationship".

## 4. Three hard rules

1. **Write only your own file, atomically**: temp file + `rename`. Two processes writing the same file overwrite each other.
2. **Write as soon as the session is created**, do not wait until it ends: a crash, power loss or plugin reinstall loses the whole session if you "write at the end".
3. **One session belongs to only one source**. If two sources do claim the same session, usage analysis takes the newer `updatedAt` and counts the other as a conflict; the report shows "⚠ N sessions are claimed by two sources at once" — if you see that, someone wrote it wrong.

## 5. When to write, when to update

| Moment | Action |
|:--|:--|
| Session created successfully | Write one row (sessionId → label) |
| The label changes (renamed, a different collaborator, a different topic) | Overwrite the same row and refresh `updatedAt` |
| The session is deleted | Nothing to do; usage analysis only recognizes session directories that really exist in the log |

## 6. How to verify registration worked

```bash
# 1. The source appears in the report (Host-side read-only endpoint; use your DSH's actual port)
curl -s 'http://127.0.0.1:61234/ai-usage/report?period=7d' | jq '.sources[] | {id, title, calls: .totals.calls}'

# 2. The report text has the matching section; with no consumption in this range it is listed under "sources with no consumption in this range"
```

**Reverse check**: delete `用度来源.json` and look at the report again — those sessions should fall into "unregistered plugin sessions". If they do, the declaration file really is the only basis.

## 7. Legacy ledger fallback

In this public copy the legacy ledger fallback is off by default (`whaleLinkLedger` / `yunxiangLedger` are not read unless configured). **New plugins must not invent yet another ledger format**: write a `用度来源.json` as described here; each plugin writes its own, and nobody needs to read anyone else's ledger.

## 8. Known boundaries

- "Unregistered" is detected by **bare uuid directory + `delegationDepth = 0` + no declaration**. If a plugin opens sessions with the `session-` prefix, it is treated as a human-opened main conversation and will not appear as "unregistered" — declaration is still the only reliable means.
- If a session runs both plugin tasks and other work, those tokens are also attributed to that source (session granularity).
- Delete the source file and historical consumption immediately falls back to "unregistered"; old claims are not kept.
- Sessions across machines / profiles are not in this machine's logs; declaring them will not make them appear.
