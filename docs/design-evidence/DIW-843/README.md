# DIW-843 · Discussion (first screen)

Built on 11 November 2026 through the official Figma MCP in *Diwan — Desktop App* (`hSP2B27tqrvRslqODuVMeU`), new page **10 · Lifecycle (FR-97–103)** (`245:470`), section `246:3199`. Written from [the specification](../../platform/discussion.md).

| | EN·Light | EN·Dark | AR·Light | AR·Dark |
|---|---|---|---|---|
| S24 · Discussion | `246:3200` | `246:3412` | `246:3624` | `246:3836` |

**Shows:** An open thread on a line of a diff with a person, an agent and a mention; a resolved thread; a code host review comment.

**Parts:** the app shell of the Usage screen, with groups of rows built in place (library text styles and colour variables) and library *Section Header*, *Capsule Button*, *Toggle* and *Select*.

**Checked:** Looked at EN·Light (`discussion-en-light.png`).

## Second screen: threads in place

Page **03 · Task detail**, a new row *Discussion*: EN·Light `285:21615`, EN·Dark `285:21881`, AR·Light `285:22141`, AR·Dark `285:22407`. The threads sit inside the task sheet, under the Activity tab: an open thread on a line of a file with a person, an agent and a mention, and Resolve; a resolved thread with Reopen; a code host review comment; a reply field that says an agent can do only what the author may ask. This is where discussion lives; the standalone page drawn first (S24) is a reference for the content only. Looked at EN·Light and AR·Dark.

**Fixed and decided since:**

- Discussion has **its own tab** with a count, beside Activity. Activity is the record of what happened; discussion is people and agents talking, and mixing them hides both.
- Thread headings keep a file name as written (cancel.ts, not CANCEL.TS).
- **Mention picker** (`287:23294`, `287:24036`, `287:24732`, `287:25474`): typing @ lists people and agents; a person without access to the project is shown and cannot be chosen; an agent says what mentioning it does. Looked at EN·Light (`mention-picker-en-light.png`).
- **A thread on a diff line already exists** in the Diff screens (the reviewer's inline comment with reply and resolve). A second, separate thread drawn above the diff duplicated it and was removed. The inline comment is the pattern for diff-line threads.

Still to draw: a thread on a run.

## Not done: still owed by DIW-843

- Threads **in place** on the task detail, the run and the diff (this is drawn as a page of its own, which is not where they will live); the mention picker; edited and deleted comments; no access.
- **Where it lives in the app.** No sidebar item or tab is drawn for it; the navigation is undecided.
- Only this one state. The example names, numbers and dates are invented.
- The specification's open decisions are not settled by this drawing.
