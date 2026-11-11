# DIW-802 · Activity, insights and the Library (first states)

Built on 11 November 2026 through the official Figma MCP in *Diwan — Desktop App* (`hSP2B27tqrvRslqODuVMeU`), page **05 · Usage & Credits**. Written from [activity, insights and the Library](../../platform/activity-and-library.md).

| Screen | Where | EN·Light | EN·Dark | AR·Light | AR·Dark |
|---|---|---|---|---|---|
| Usage · Activity: totals and the streak, the heatmap with Daily, Weekly, Cumulative, and "How you work" | section `109:3873`, last row | `241:5810` | `241:6868` | `241:7524` | `241:8582` |
| Library: tabs, kind and date filters, a grid of files with where each came from | new section `243:8961` (S18 · Library) | `243:8962` | `243:9203` | `243:9441` | `243:9688` |
| Library, empty | same section | `243:9932` | `243:10139` | `243:10345` | `243:10558` |
| Library, Images tab: three images, breadcrumb *Images* | same section | `291:10103` | `291:10333` | `291:10563` | `291:10793` |
| Library, no results: Exports with *Last 7 days*, *Clear filters* | same section | `291:11023` | `291:11222` | `291:11421` | `291:11620` |
| Library, item menu: open, show where it came from, download, favourite, delete | same section | `294:11500` | `294:11848` | `294:12205` | `294:12570` |
| Library, delete refused: names the gate and the task, *Show the gate* | same section | `294:11779` | `294:12121` | `294:12484` | `294:12843` |
| Library, list view: one row per file with where it came from and its date, newest first | same section | `300:13258` | `300:13537` | `300:13816` | `300:14095` |
| Library, Documents tab | same section | `325:13945` | `325:14204` | `325:14463` | `325:14722` |
| Library, Exports tab | same section | `325:14981` | `325:15240` | `325:15499` | `325:15758` |
| Library, Favourites tab | same section | `325:16017` | `325:16276` | `325:16535` | `325:16794` |
| Library, search by name: a search field in the filter row, one match | same section | `325:17053` | `325:17311` | `325:17569` | `325:17827` |
| Library, viewer: a document open over the Library with its name, where it came from, and download, show where it came from, favourite, delete | same section | `325:18085` | `325:18321` | `325:18554` | `325:18789` |

The Library frames add a **Library** item to the sidebar after Usage.

## Parts

*KPI Tile*, *Activity Heatmap*, *Segmented Control/3*, *Key Value Row*, *Tab*, *Select*, *Empty State*, *Nav Item*. The Library item card is built in place (a preview area, the name, one line of details).

## Checked

Looked at Activity in EN·Light and AR·Dark (the activity card had collapsed to no width; fixed and looked at again in AR·Dark), and the Library grid in EN·Light and AR·Dark. After that, the count badge on the Library item was hidden and the Arabic grid was made to start from the right; those two fixes were not looked at again.

## Not done: still owed by DIW-802

- Activity: the weekly and cumulative views, a day selected with its runs, empty, loading, could not load, the table view for screen readers, each theme.
- "How you work" with the model line absent, and the skills and connections lines.
- Library: (the grid and list switch is now on all 28 Library frames, a two-part segmented control beside the filters: [image](library-list-switch-ar-light.png); the *More* button reached the tiles after the publish) (the list view itself is drawn, looked at in EN·Dark and AR·Light: [image](library-list-en-dark.png); its dates were first assigned by position and did not match the files, which was corrected), the other three tabs with content, search, an item's viewer, a favourite shown on an item. The item menu is built from Menu Items in a local frame. The library's Library Item now has a *More* button in the corner of its preview (property *Show more*, on by default; [image](library-item-more-button.png)); it appears in the screens after the library is published.

The item menu and the refused delete were looked at in EN·Light ([menu](library-item-menu-en-light.png), [refused](library-delete-refused-en-light.png)) and the refused delete in AR·Dark; the rest were not looked at one by one.

Added later the same day: the Images tab and the no-results state, looked at in AR·Light ([image](library-images-ar-light.png)) and EN·Dark ([image](library-no-results-en-dark.png)); the other six frames were not looked at one by one. Two faults were found and fixed while drawing them: the breadcrumb still said *All*, and the Arabic grid started from the left once it held fewer than four items. The screen specification is [S18](../../screens/S18-library.md).

## Found

- **The library's *Activity Heatmap* says "no streak"** in its description; the owner has since chosen to show streaks as plain numbers. The tiles show them; the part's description should be corrected.
- The heatmap carries its own title and card, so inside the Activity card it is a card in a card.
- The Library item has no library part, and no icon for the Library exists: the list icon stands in.
- The preview areas are empty placeholders.
- In Arabic, sizes read "KB 412": the unit order needs a decision with [19](../../19-voice-and-copy.md).

## The remaining tabs, search and the viewer (11 November 2026)

Looked at the viewer in AR·Light ([image](library-viewer-ar-light.png)), search in EN·Light and, after its fix, AR·Light ([image](library-search-ar-light.png)), and Documents in AR·Dark. Two faults found and fixed:

- **The search field pushed the grid/list switch out of the row.** The field is now 180 px and the two filters are narrower in the four search frames.
- **A longer Arabic breadcrumb ran under the sidebar button** ([image](library-documents-ar-dark-breadcrumb-under-sidebar.png)). This was not only here: a sweep of the whole file moved 130 Arabic breadcrumbs so that each ends 16 px before the sidebar, the same gap the English frames have. Every Arabic frame was then measured: all are at 16 px, except four Lifecycle frames at 15 or 18.

Still owed: a mark on a favourite item (the library has no star or heart icon); image and export viewers; loading and could not load; search with no match; the Library with the sidebar collapsed.

