# DIW-802 · Activity, insights and the Library (first states)

Built on 11 November 2026 through the official Figma MCP in *Diwan — Desktop App* (`hSP2B27tqrvRslqODuVMeU`), page **05 · Usage & Credits**. Written from [activity, insights and the Library](../../platform/activity-and-library.md).

| Screen | Where | EN·Light | EN·Dark | AR·Light | AR·Dark |
|---|---|---|---|---|---|
| Usage · Activity: totals and the streak, the heatmap with Daily, Weekly, Cumulative, and "How you work" | section `109:3873`, last row | `241:5810` | `241:6868` | `241:7524` | `241:8582` |
| Library: tabs, kind and date filters, a grid of files with where each came from | new section `243:8961` (S18 · Library) | `243:8962` | `243:9203` | `243:9441` | `243:9688` |
| Library, empty | same section | `243:9932` | `243:10139` | `243:10345` | `243:10558` |

The Library frames add a **Library** item to the sidebar after Usage.

## Parts

*KPI Tile*, *Activity Heatmap*, *Segmented Control/3*, *Key Value Row*, *Tab*, *Select*, *Empty State*, *Nav Item*. The Library item card is built in place (a preview area, the name, one line of details).

## Checked

Looked at Activity in EN·Light and AR·Dark (the activity card had collapsed to no width; fixed and looked at again in AR·Dark), and the Library grid in EN·Light and AR·Dark. After that, the count badge on the Library item was hidden and the Arabic grid was made to start from the right; those two fixes were not looked at again.

## Not done: still owed by DIW-802

- Activity: the weekly and cumulative views, a day selected with its runs, empty, loading, could not load, the table view for screen readers, each theme.
- "How you work" with the model line absent, and the skills and connections lines.
- Library: the list view, each tab, search, no results, an item's detail and viewer, favourite, a refused delete that names the gate.
- The screen specification `docs/screens/S18-library.md` is not written.

## Found

- **The library's *Activity Heatmap* says "no streak"** in its description; the owner has since chosen to show streaks as plain numbers. The tiles show them; the part's description should be corrected.
- The heatmap carries its own title and card, so inside the Activity card it is a card in a card.
- The Library item has no library part, and no icon for the Library exists: the list icon stands in.
- The preview areas are empty placeholders.
- In Arabic, sizes read "KB 412": the unit order needs a decision with [19](../../19-voice-and-copy.md).
