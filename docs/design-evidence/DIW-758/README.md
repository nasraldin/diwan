# DIW-758 · Run details rail (first states)

Built on 11 November 2026 through the official Figma MCP in *Diwan — Desktop App* (`hSP2B27tqrvRslqODuVMeU`), page **04 · Agents & Runs**, section `101:53202` (S04 · Run), three new rows at the end. Written from [run details and context usage](../../platform/run-details-and-context.md).

| State | EN·Light | EN·Dark | AR·Light | AR·Dark |
|---|---|---|---|---|
| Environment (with the model as reported) and Context (used, window, bar, breakdown) | `234:15377` | `234:15601` | `234:15820` | `234:16044` |
| Loaded (tools, tool servers with their state, skills), Instruction files, Changes | `234:16263` | `234:16503` | `234:16743` | `234:16983` |
| Context near the limit (warning tone, the note, a compaction), with the model and loaded tools not reported | `234:17223` | `234:17446` | `234:17669` | `234:17892` |

## Parts

*Key Value Row* instances in groups styled like the existing Details group; the section headings are the existing "Run details" heading. The context bar is built in place with the track and fill paints of *Account Meter* (Active for normal, Cooling for the warning tone).

## Checked

Looked at the first state in EN·Light and the third in AR·Dark. The other ten frames were not looked at one by one.

## Second pass: steps on the Timeline

One more row in the same section, *Steps with durations*: EN·Light `276:69530`, EN·Dark `276:69747`, AR·Light `276:69960`, AR·Dark `276:70177`. The Timeline with the *Steps only* filter on: running steps pinned at the top with their elapsed time and a count in the heading; finished steps with their duration and result (succeeded, failed with the exit code, cancelled); and a step the agent reported only once, which shows no duration and says why. Built from *Timeline Event*, *Section Header* and *Control Pill*. Looked at EN·Light and AR·Dark.

Found: *Timeline Event* has no result tone. A failed step looks like a succeeded one except for its words (the failed test still has a green tile). The part needs a state for failed and cancelled. Durations in Arabic read "04 د 1" in places: the same number-and-unit order question as before.

The rail's bar now uses *Context Bar*.

## Not done: still owed by DIW-758

- The rail replaces the acceptance criteria in these frames; how the two share the rail (tabs, or one scrolling column) is not decided or drawn.
- Context: approximate ("≈"), not reported, not started, and a finished run's final values.
- Loaded: the expanded tool list; a failed tool server.
- Changes with a change request and its checks.
- In the Arabic frames the percentage reads "%84" beside Arabic text; the number format needs a decision with [19](../../19-voice-and-copy.md).

## Library gaps

- **A context bar** (a meter without an account) as a library part.
- The example values (token counts, model, files) are made up.
