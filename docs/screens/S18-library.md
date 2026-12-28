# S18 · Library · المكتبة

> **Beta screen reference.** Preserve the actions, states and evidence that remain applicable. [Workspace styles](../diwan/workspaces.md) own layout, navigation and visual design. The frame below is not a template for new work.

> **Status: approved, planned** ([FR-95](../platform/activity-and-library.md#the-library-fr-95), owner, 11 November 2026). Not built. Desktop design partly done in DIW-802: see *Design* at the end, including what is not designed yet.

**Purpose:** find any file Diwan holds: what the owner attached, what runs produced and what was exported, each with where it came from.

**Where:** a **Library** item in the sidebar after Usage. It is a view over stores that already exist; it holds nothing itself.

## Layout
- Page header: title, and a project filter (*All projects*).
- Tabs: **All · Images · Documents · Exports · Favourites**. The breadcrumb names the selected tab.
- Filters: kind and date. Search by name. A two-part switch chooses grid or list.
- Grid or list of items. An item shows a preview, its name, kind, size, and the project and the run or conversation it came from, or when it was made.

## An item
- Opens in the viewer for its kind ([documents and artifacts](../platform/documents-and-artifacts.md)). Active content is never executed.
- Actions: open, show where it came from, download, favourite, delete.
- Deleting evidence that a gate depends on is refused, and the message names the gate.

## States
- **Empty:** nothing has been attached, produced or exported yet. Says what will appear here; one action opens a run.
- **No results:** the tab and filters match nothing. Says which filter excluded everything; one action clears the filters.
- Loading, could not load, and an item whose file is gone are owed (see *Design*).

## Rules
- Sizes and dates follow the number rules in [19 §4](../19-voice-and-copy.md): Western digits in both languages, Arabic unit names in Arabic.
- File names and task keys are identifiers: never translated, never reordered.
- In Arabic the grid starts from the right.
- No folders in the first version.

## iOS
Not designed. A list with the same tabs is expected; it is not specified here.

## Design (Figma — Desktop App › 05 · Usage & Credits)
Section `243:8961`, each row in **EN·Light · EN·Dark · AR·Light · AR·Dark**:
- All: tabs, filters and a grid of eight files
- Empty
- Images tab: three images, the breadcrumb says *Images*
- No results: the Exports tab with *Last 7 days*, and *Clear filters*
- Item menu: Open, Show where it came from, Download, Add to favourites, Delete
- Delete refused: a dialog that names the gate and the task, with *Show the gate*
- List view: one row per file, newest first
- Documents, Exports and Favourites tabs
- Search by name
- Viewer: a document, an image and an exported run, each open over the Library with its actions

Node ids and what was looked at are in the [evidence](../design-evidence/DIW-802/README.md).

Not designed yet: search with no match, loading, could not load, the collapsed sidebar, real previews in the tiles, and an icon for the Library (the list icon stands in).

## Desktop UI on this branch

The Library design preview includes category and text filters, grid and list views, favourites and a read-only example document viewer.
