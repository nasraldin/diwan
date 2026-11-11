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

Open: whether discussion is its own tab or part of Activity (drawn under Activity); threads on the diff itself and on a run; the mention picker. The thread heading upper-cases a file name (CANCEL.TS) because the *Section Header* style upper-cases Latin text.

## Not done: still owed by DIW-843

- Threads **in place** on the task detail, the run and the diff (this is drawn as a page of its own, which is not where they will live); the mention picker; edited and deleted comments; no access.
- **Where it lives in the app.** No sidebar item or tab is drawn for it; the navigation is undecided.
- Only this one state. The example names, numbers and dates are invented.
- The specification's open decisions are not settled by this drawing.
