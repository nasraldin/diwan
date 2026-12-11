# Activity, insights and the Library

**Status:** approved target requirements (owner, 11 November 2026); not implemented. Community scope. Requirements FR-94 (activity and insights) and FR-95 (Library). Tasks DIW-802–805, in the [implementation plan](../superpowers/plans/2026-11-11-activity-and-library.md).

**Scope diagram:** [where the data comes from](#where-the-data-comes-from) below; it reads the stores in [data ownership](../architecture/data.md#who-owns-which-data).

These came up while reviewing other products' settings and profile pages. In Diwan they are not settings: they are views of work that was done, so they live with [Usage](../screens/S08-usage.md) and as a screen of their own. The [Settings](settings.md) specification covers everything that is a setting.

## What exists today

| | Today |
|---|---|
| Tokens and cost per run | **Built**: `usage` run events, summed on the run |
| The Usage screen | Specified and designed ([S08](../screens/S08-usage.md)): period, KPIs, accounts, charts, budgets. Not built (DIW-114, DIW-507) |
| An activity calendar, lifetime totals, "how you work" | Not specified |
| Recent run artifacts | **Built**: Library shows file-change events from up to eight distinct runs, with active runs listed first. Each item opens the run. Attachments and stored artifact contents still need the planned artifact store (P26) |
| The work pane beside a run | Specified on [S04](../screens/S04-run.md): Timeline, Terminal, Files changed. Timeline, a read-only terminal and the file list are built |

## Activity and insights (FR-94)

Two additions to the Usage screen. They answer "how much have I been using Diwan, and how?", which the existing cost charts do not.

### Activity

- **A calendar of the last twelve months**, one cell a day, shaded by tokens used. Three views: daily, weekly, and cumulative (a running total as a line). A cell opens that day's runs.
- **Totals:** tokens since the installation began, the busiest day, the longest single run, and the number of runs.
- **Streaks:** the longest and the current run of consecutive days with activity. The owner chose to include them (11 November 2026); they are shown as plain numbers, with no badge, goal or reminder, so the screen stays calm ([10](../10-ux-and-information-architecture.md), U7).
- It follows the Usage screen's scope and period controls and its rules: estimates are marked "≈", numbers are Western digits in both languages.

### How you work

A short list, computed from runs:

- the agent, model and reasoning level used most, each with its share;
- runs by outcome: succeeded, failed, cancelled, handed off;
- the skills and connections used most, once the registry exists (DIW-501);
- handoffs after a provider limit, and how long work waited for an answer.

Rules:

- **Counted, never judged.** These are tallies from the event log. No model summarises or scores the owner.
- A value that needs data Diwan does not have yet (the model, before [run details](run-details-and-context.md) is built) is absent, not estimated.
- Everything stays on the owner's server. When teams exist, a member sees their own activity; anything across people is a separate, later decision.

### Colour and accessibility

The calendar's shading is one hue in steps, readable in every [theme](settings.md#appearance), with the exact value in a tooltip and in a table view for screen readers. It never uses the status colours.
Tab initially enters the activity grid on its first available date. Arrow keys move between dates in the grid.

## The Library (FR-95)

A screen in the sidebar for everything that is a file: what the owner attached, what runs produced and what was exported.

- **Sources:** attachments sent to the Assistant; files and images runs produced as outputs (artifacts, P26); exported runs ([sharing a run](run-sharing.md)); evidence from tests, when the quality engine exists.
- **Views:** grid and list; tabs for All, Images, Documents, Exports and Favourites; filter by project, kind and date; search by name.
- **An item** shows its name, kind, size, the project and the run or conversation it came from, and when. It opens in the viewer for its kind ([documents and artifacts](documents-and-artifacts.md)); active content is never executed.
- **Actions:** open, show where it came from, download, favourite, delete. Deleting evidence that a gate depends on is refused, and says which gate.
- **Folders** are not in the first version: project, kind and favourites cover finding things, and a second hierarchy beside projects is one more thing to keep tidy.

It is a view over stores that exist or are planned. It adds no store of its own: an item is deleted from, and counted in, the store it lives in ([Settings › Privacy and data › Storage](settings.md#privacy-and-data)).

## The work pane beside a run

One of the reviewed products puts tabs for changes, a terminal, files and a browser beside the conversation. Diwan already specifies this as the Run view's tabs, so nothing new is needed; the mapping is recorded here so it is not specified twice.

| Reviewed | In Diwan | State |
|---|---|---|
| Changes | Files changed, with a diff | List built; diff is P06 (DIW-706) |
| Terminal | Terminal tab | Read-only terminal built; taking over input is P13 (DIW-713) |
| Files | Files in the run's workspace | P21, P22 (DIW-721, DIW-722) |
| Browser | A live view of the app in its environment | P13 (DIW-713), under the browser-tool controls in [quality and environments](quality-and-environments.md#browser-automation-tools) |

A general-purpose browser with suggested sites is out of scope: Diwan shows the application being built and tested, not the web.

## Where the data comes from

```mermaid
flowchart LR
  events[("Event log<br/>runs, usage, outcomes")]
  runs[("Runs<br/>agent, model, duration")]
  attach[("Attachments")]
  artifacts[("Artifact store<br/>planned · P26")]
  exports[("Exported runs")]
  rollup["Daily roll-up<br/>computed on the server"]
  usage["Usage screen<br/>Activity · How you work"]
  library["Library screen"]
  recent["File-change events<br/>up to eight distinct runs"]
  viewers["Viewers by kind<br/>planned · P22"]

  events --> rollup
  events --> recent
  recent --> library
  runs --> rollup
  rollup --> usage
  attach --> library
  artifacts -.-> library
  exports --> library
  library --> viewers

  classDef planned stroke-dasharray: 5 5
  class artifacts,viewers planned
```

The roll-up is a projection of the event log, rebuilt from it at any time; it is not a new authority.

## Acceptance evidence

- The calendar's totals for a period equal the sum of that period's `usage` events; the three views agree with each other.
- A day with no activity shows empty, not zero spend with a shade.
- "How you work" shows no model line until runs report a model.
- The calendar is readable in each theme, including the colour-vision themes, and has a table equivalent.
- The Library lists an attachment, a run output and an export, each linking back to where it came from; a file that a gate depends on cannot be deleted.
- English left-to-right and Arabic right-to-left, light and dark.

## Out of scope

A public profile, sharing activity with others, comparing people, badges or goals. Folders in the Library. A general-purpose browser.
