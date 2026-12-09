# Desktop Figma frame audit

Follow-up for [PR #149](https://github.com/nasraldin/diwan/pull/149) on 8 December 2026. Figma MCP identified 24 pages and 1,801 frame entries, including 1,781 at 1440 × 900. That includes language and theme variants, flow instances and design references. The two separators contain no frames. [Desktop App design](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=0-1)

The route names below open from **Desktop design previews**. First run and sign-in use the regular desktop entry points. **Interaction checked** means the corresponding behavior was exercised in the renderer with sample data in English light and Arabic dark. **Rendered** records that the corresponding UI was opened and inspected. **Route mapped** records where to review the state and carries no individual verification claim. All 34 preview entry routes rendered at 1440 × 900 and 1000 × 760 in English and Arabic in both themes. All 48 S03 variants rendered and the sheet measured 640 px at the design width. Inbox and Library state checks also ran across the four combinations. First-run and sign-in checks used a simulated preload and covered both layouts with selected states. The first-run and sign-in comparison used the renderer and sample connection, authentication and workspace responses. Pixel-level parity remains open for individual states and variants.

**Compared in four variants** means the source frame was reviewed and the corresponding screen or state was opened in English light/dark and Arabic light/dark. The 9 December follow-up compared all 356 previously mapped entries, including Settings, the standalone theme trials, and the historical F0, F1 and F7 flow instances. There are no entries left with a route-only review status. The renderer checks used 1440 × 900 and 1000 × 760 windows.

**Theme trial compared** records that the standalone frame’s specified theme, accent or accessibility palette was applied in the renderer at both window sizes.

The table links each state to its first frame and records its sibling node IDs in the order EN light, EN dark, AR light and AR dark where those variants exist. Standalone references and historical frames have their own rows.

## Regular desktop entry points

Product walkthroughs use the same renderer components as the audit routes. Start from **Workflow examples** on the corresponding page, use a direct entry below, or search the command palette. The active route shows when its data is an example.

| Desktop area | Entry points |
|---|---|
| Home, Inbox, Assistant and commands | **Needs you** opens the approval example. The Inbox and Assistant panels open their workspaces. Search opens planning, other workflows, and design references. |
| Workspace and projects | Overview opens the setup walkthrough, including accounts, code hosts, and the Assistant draft. New project Review opens provisioning with the current draft. |
| Board and lifecycle | Board opens **Plan a feature**, **Specifications**, **Security**, and **Operations** from its header. The Board examples include columns, List, Task detail, evidence, approval and discussion. |
| Agents, Runs and Terminal | Agents opens Live, Profiles, Accounts, Runners, Automations, and Performance examples. Run opens the terminal example. |
| Usage and Library | Usage opens **Activity**. Library opens the example registry and its media and language links. |
| Settings | The regular Settings dialog opens the selected section’s walkthrough, the full-page policies, and **Languages & text**. |
| System and app level | System opens the selected control tab’s example, service status, startup, and in-app menu bar controls. Workspaces, Machines, Members, and installation Usage and Settings open their examples within their own areas. |
| Cover and Explorations | **Design references** in the command palette. |

## Cover

Preview route or entry point: `cover`. The Board within the MacBook is an illustration using example cards. [Figma page](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=0-1)

| Figma state | Variant node IDs | Review |
|---|---|---|
| [Cover](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=2-2) | `2:2` | Compared in four variants |
| [Cover typography](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=885-71) | `885:71` | Compared in four variants |
| [Meta](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=885-209) | `885:209` | Compared in four variants |
| [Diwan cover lockup](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=886-880) | `886:880` | Compared in four variants |
| [Mockup · MacBook](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=889-985) | `889:985` | Compared in four variants |

## Separator 1:2

[Empty page](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=1-2).

## 00a · First run & sign-in (S12)

Preview route or entry point: First run and sign-in. [Figma page](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=6-2)

| Figma state | Variant node IDs | Review |
|---|---|---|
| [S12 · A1 Welcome · Conversation · Default](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=46-1604) | `46:1604`, `46:1710`, `46:1784`, `46:1914` | Rendered |
| [S12 · A1 Welcome · Conversation · Keyboard focus](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=46-2015) | `46:2015`, `46:2092`, `46:2167`, `46:2270` | Compared in four variants |
| [S12 · A1 Welcome · Step by step · Default](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=46-2372) | `46:2372`, `46:2457`, `46:2535`, `46:2650` | Rendered |
| [S12 · A1 Welcome · Step by step · Keyboard focus](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=46-2759) | `46:2759`, `46:2838`, `46:2917`, `46:3026` | Compared in four variants |
| [S12 · A2 Where runs · Conversation · Asking](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=47-2234) | `47:2234`, `47:2640`, `47:2892`, `47:3227` | Rendered |
| [S12 · A2 Where runs · Conversation · Answered](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=47-3545) | `47:3545`, `47:3808`, `47:4071`, `47:4445` | Compared in four variants |
| [S12 · A2 Where runs · Step by step](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=47-4817) | `47:4817`, `47:5082`, `47:5276`, `47:5522` | Rendered |
| [S12 · A2 Server · Conversation · Checking](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=48-3683) | `48:3683`, `48:3976`, `48:4263`, `48:4664` | Compared in four variants |
| [S12 · A2 Server · Conversation · Success](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=48-5056) | `48:5056`, `48:5368`, `48:5675`, `48:6090` | Compared in four variants |
| [S12 · A2 Server · Conversation · Error](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=48-6501) | `48:6501`, `48:6820`, `48:7137`, `48:7559` | Interaction checked |
| [S12 · A2 Server · Conversation · Taken](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=48-7980) | `48:7980`, `48:8288`, `48:8595`, `48:9006` | Compared in four variants |
| [S12 · A2 Server · Step by step · Checking](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=48-9424) | `48:9424`, `48:9657`, `48:9880`, `48:10163` | Compared in four variants |
| [S12 · A2 Server · Step by step · Success](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=48-10439) | `48:10439`, `48:10667`, `48:10892`, `48:11168` | Compared in four variants |
| [S12 · A2 Server · Step by step · Error](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=48-11442) | `48:11442`, `48:11671`, `48:11898`, `48:12175` | Interaction checked |
| [S12 · A2 Server · Step by step · Taken](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=48-12451) | `48:12451`, `48:12677`, `48:12903`, `48:13177` | Compared in four variants |
| [S12 · B1 Owner account · Conversation · Filling](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=49-7813) | `49:7813`, `49:8155`, `49:8469`, `49:8886` | Interaction checked |
| [S12 · B1 Owner account · Conversation · Weak](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=49-9290) | `49:9290`, `49:9612`, `49:9930`, `49:10356` | Compared in four variants |
| [S12 · B1 Owner account · Conversation · Breached](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=49-10779) | `49:10779`, `49:11103`, `49:11427`, `49:11849` | Compared in four variants |
| [S12 · B1 Owner account · Step by step · Filling](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=49-12279) | `49:12279`, `49:12509`, `49:12736`, `49:12997` | Interaction checked |
| [S12 · B1 Owner account · Step by step · Weak](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=49-13256) | `49:13256`, `49:13477`, `49:13698`, `49:13956` | Compared in four variants |
| [S12 · B1 Owner account · Step by step · Breached](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=49-14215) | `49:14215`, `49:14442`, `49:14669`, `49:14927` | Compared in four variants |
| [S12 · B1b Touch ID · Conversation · Offer](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=50-10856) | `50:10856`, `50:11093`, `50:11322`, `50:11654` | Rendered |
| [S12 · B1b Touch ID · Conversation · Waiting](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=50-11975) | `50:11975`, `50:12207`, `50:12437`, `50:12760` | Compared in four variants |
| [S12 · B1b Touch ID · Conversation · Cancelled](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=50-13082) | `50:13082`, `50:13365`, `50:13644`, `50:14028` | Compared in four variants |
| [S12 · B1b Touch ID · Step by step · Offer](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=50-14417) | `50:14417`, `50:14579`, `50:14741`, `50:14934` | Rendered |
| [S12 · B1b Touch ID · Step by step · Waiting](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=50-15128) | `50:15128`, `50:15291`, `50:15454`, `50:15648` | Compared in four variants |
| [S12 · B1b Touch ID · Step by step · Cancelled](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=50-15843) | `50:15843`, `50:16028`, `50:16213`, `50:16429` | Compared in four variants |
| [S12 · B1c Recovery codes · Conversation · Unsaved](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=50-16653) | `50:16653`, `50:16906`, `50:17153`, `50:17490` | Rendered |
| [S12 · B1c Recovery codes · Conversation · Saved](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=50-17826) | `50:17826`, `50:18094`, `50:18362`, `50:18727` | Compared in four variants |
| [S12 · B1c Recovery codes · Step by step · Unsaved](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=50-19099) | `50:19099`, `50:19285`, `50:19471`, `50:19688` | Rendered |
| [S12 · B1c Recovery codes · Step by step · Saved](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=50-19906) | `50:19906`, `50:20091`, `50:20276`, `50:20492` | Compared in four variants |
| [S12 · B2 About you · Conversation · Hours](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=51-15284) | `51:15284`, `51:15561`, `51:15824`, `51:16213` | Rendered |
| [S12 · B2 About you · Conversation · Hearing](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=51-16587) | `51:16587`, `51:16882`, `51:17177`, `51:17600` | Compared in four variants |
| [S12 · B2 About you · Step by step](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=51-18024) | `51:18024`, `51:18301`, `51:18572`, `51:18908` | Rendered |
| [S12 · B3 First workspace · Conversation](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=52-17032) | `52:17032`, `52:17370`, `52:17683`, `52:18123` | Compared in four variants |
| [S12 · B3 First workspace · Step by step](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=52-18550) | `52:18550`, `52:18931`, `52:19294`, `52:19719` | Compared in four variants |
| [S12 · B3b Agent freedom · Conversation · Choosing](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=53-18277) | `53:18277`, `53:18831`, `53:19345`, `53:20141` | Compared in four variants |
| [S12 · B3b Agent freedom · Conversation · Creating](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=53-20913) | `53:20913`, `53:21425`, `53:21935`, `53:22710` | Compared in four variants |
| [S12 · B3b Agent freedom · Step by step · Choosing](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=53-23484) | `53:23484`, `53:23923`, `53:24362`, `53:24985` | Compared in four variants |
| [S12 · B3b Agent freedom · Step by step · Creating](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=53-25609) | `53:25609`, `53:26048`, `53:26487`, `53:27110` | Compared in four variants |
| [S12 · Sign in · Touch ID](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=54-22697) | `54:22697`, `54:22771`, `54:22837`, `54:22913` | Rendered |
| [S12 · Sign in · Waiting](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=54-22984) | `54:22984`, `54:23052`, `54:23118`, `54:23190` | Compared in four variants |
| [S12 · Sign in · Password](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=54-23261) | `54:23261`, `54:23347`, `54:23429`, `54:23517` | Interaction checked |
| [S12 · Sign in · Wrong password](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=54-23604) | `54:23604`, `54:23688`, `54:23770`, `54:23858` | Compared in four variants |
| [S12 · Sign in · Locked](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=54-23945) | `54:23945`, `54:24043`, `54:24133`, `54:24233` | Compared in four variants |
| [S12 · Sign in · Recovery code](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=54-24328) | `54:24328`, `54:24399`, `54:24470`, `54:24545` | Interaction checked |

## 00b · Workspace overview (S14)

Preview route or entry point: `workspace-setup`. [Figma page](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=6-3)

| Figma state | Variant node IDs | Review |
|---|---|---|
| [S14 · Setup · C1 This machine](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=66-2726) | `66:2726`, `66:3094`, `66:3462`, `66:3984` | Compared in four variants |
| [S14 · Setup · Assistant joins](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=66-4507) | `66:4507`, `66:4898`, `66:5282`, `66:5861` | Compared in four variants |
| [S14 · Setup · C2 Add machine](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=67-1890) | `67:1890`, `67:2349`, `67:2746`, `67:3324` | Compared in four variants |
| [S14 · Setup · C2 Code expired](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=67-3886) | `67:3886`, `67:4309`, `67:4726`, `67:5302` | Compared in four variants |
| [S14 · Setup · C2 Machine offline](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=67-5873) | `67:5873`, `67:6291`, `67:6702`, `67:7262` | Compared in four variants |
| [S14 · Setup · C3 Agent accounts](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=67-7818) | `67:7818`, `67:8714`, `67:9124`, `67:9689` | Compared in four variants |
| [S14 · Setup · C4 Code hosts](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=67-10247) | `67:10247`, `67:10750`, `67:11236`, `67:11861` | Compared in four variants |
| [S14 · Setup · C4 Host error](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=67-12480) | `67:12480`, `67:12991`, `67:13500`, `67:14143` | Compared in four variants |
| [S14 · Setup · C5 First project](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=67-14785) | `67:14785`, `67:15148`, `67:15511`, `67:15983` | Compared in four variants |
| [S14 · Setup · Locked tooltip](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=67-16456) | `67:16456`, `67:16807`, `67:17136`, `67:17585` | Compared in four variants |
| [S14 · Dashboard](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=69-9135) | `69:9135`, `69:9759`, `69:10104`, `69:10639` | Compared in four variants |
| [S14 · Dashboard · Calm](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=69-11157) | `69:11157`, `69:11548`, `69:11875`, `69:12373` | Compared in four variants |
| [S14 · Dashboard · Collapsed](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=129-21269) | `129:21269`, `129:21555`, `129:21838`, `129:22246` | Compared in four variants |
| [S14 · F0 · C5 asked the Assistant](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=386-15289) | `386:15289`, `386:15701`, `386:16315`, `386:16727` | Compared in four variants |

## 01 · Home

Preview route or entry point: `home`. [Figma page](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=1-3)

| Figma state | Variant node IDs | Review |
|---|---|---|
| [S01 · Home](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=79-15) | `79:15`, `79:458`, `79:825`, `79:1415` | Compared in four variants |
| [S01 · Home · Answered](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=79-1958) | `79:1958`, `79:2326`, `79:2694`, `79:3226` | Compared in four variants |
| [S01 · Home · All clear](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=79-3759) | `79:3759`, `79:4046`, `79:4331`, `79:4779` | Compared in four variants |
| [S01 · Home · Pause all confirm](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=79-5226) | `79:5226`, `79:5606`, `79:5985`, `79:6550` | Compared in four variants |
| [S01 · Home · Paused](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=79-7115) | `79:7115`, `79:7576`, `79:8026`, `79:8596` | Compared in four variants |
| [S01 · Home · Offline](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=79-9159) | `79:9159`, `79:9550`, `79:9938`, `79:10504` | Compared in four variants |
| [S01 · Home · Collapsed](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=128-6938) | `128:6938`, `128:7243`, `128:7548`, `128:7979` | Compared in four variants |
| [S01 · Home · Collapsed hover](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=129-22669) | `129:22669`, `129:22819`, `129:22966`, `129:23122` | Compared in four variants |
| [S01 · Home · Account menu](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=221-8502) | `221:8502`, `221:8733`, `221:8911`, `221:9142` | Compared in four variants |
| [S01 · F1 · New runs under Running now](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=385-46525) | `385:46525`, `385:46845`, `385:47165`, `385:47485` | Interaction checked |

## 00c · New project (S15)

Preview route or entry point: `project-creation`, `project-import`, `provisioning`, New project wizard. [Figma page](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=6-4)

| Figma state | Variant node IDs | Review |
|---|---|---|
| [S15 · D1 Start](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=73-15) | `73:15`, `73:356`, `73:667`, `73:1106` | Compared in four variants |
| [S15 · D2 Basics](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=73-1520) | `73:1520`, `73:1903`, `73:2270`, `73:2730` | Compared in four variants |
| [S15 · D3 Code · New](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=73-3183) | `73:3183`, `73:3478`, `73:3771`, `73:4157` | Compared in four variants |
| [S15 · D3 Code · Import](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=73-4542) | `73:4542`, `73:4889`, `73:5200`, `73:5611` | Interaction checked |
| [S15 · D3 Code · Local folder](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=73-6022) | `73:6022`, `73:6303`, `73:6568`, `73:6928` | Compared in four variants |
| [S15 · D1 Start · Collapsed](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=129-9090) | `129:9090`, `129:9365`, `129:9633`, `129:9958` | Compared in four variants |
| [S15 · D4 Starting point](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=74-3248) | `74:3248`, `74:3645`, `74:4010`, `74:4481` | Compared in four variants |
| [S15 · D5 Context](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=74-4943) | `74:4943`, `74:5342`, `74:5712`, `74:6176` | Compared in four variants |
| [S15 · D6 Agents & limits](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=74-6636) | `74:6636`, `74:6993`, `74:7338`, `74:7799` | Compared in four variants |
| [S15 · D7 Review](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=74-8260) | `74:8260`, `74:8681`, `74:9043`, `74:9542` | Compared in four variants |
| [S15 · Provisioning · Running](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=75-6171) | `75:6171`, `75:6503`, `75:6823`, `75:7247` | Compared in four variants |
| [S15 · Provisioning · Failed](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=75-7663) | `75:7663`, `75:7998`, `75:8328`, `75:8785` | Compared in four variants |
| [S15 · Ready](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=75-9238) | `75:9238`, `75:9578`, `75:9918`, `75:10338` | Compared in four variants |
| [S15 · Closing · Keep draft](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=75-10759) | `75:10759`, `75:11054`, `75:11299`, `75:11640` | Compared in four variants |
| [S15 · F0 · D7 Review (Home)](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=386-25471) | `386:25471`, `386:25890`, `386:26309`, `386:26728` | Interaction checked. Starts with a sample draft. Node provisioning is represented by local UI states. |
| [S15 · F0 · Provisioning (Home)](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=386-27147) | `386:27147`, `386:27520`, `386:27893`, `386:28266` | Interaction checked |
| [S15 · F0 · Ready (Home)](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=386-28639) | `386:28639`, `386:29016`, `386:29393`, `386:29770` | Interaction checked |

## 02 · Board

Preview route or entry point: `board`, `plan`, `project-creation`. [Figma page](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=1-4)

| Figma state | Variant node IDs | Review |
|---|---|---|
| [S02 · Board](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=100-806) | `100:806`, `100:1752`, `100:2554`, `100:3514` | Compared in four variants |
| [S02 · Board · Backlog open](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=100-4459) | `100:4459`, `100:5480`, `100:6482`, `100:7645` | Compared in four variants |
| [S02 · Board · Drag blocked](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=100-8790) | `100:8790`, `100:9680`, `100:10554`, `100:11587` | Compared in four variants |
| [S02 · Board · Loading](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=100-12605) | `100:12605`, `100:12965`, `100:13325`, `100:13794` | Compared in four variants |
| [S02 · Board · Empty](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=100-14264) | `100:14264`, `100:14549`, `100:14832`, `100:15234` | Compared in four variants |
| [S02 · Board · Paused](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=100-15635) | `100:15635`, `100:16472`, `100:17303`, `100:18279` | Compared in four variants |
| [S02 · Board · Filter empty](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=100-19253) | `100:19253`, `100:19557`, `100:19858`, `100:20271` | Compared in four variants |
| [S02 · Board · Collapsed](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=128-18679) | `128:18679`, `128:19424`, `128:20159`, `128:21004` | Compared in four variants |
| [S02 · Board · List](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=134-426) | `134:426`, `134:1005`, `134:1527`, `134:2118` | Compared in four variants |
| [S02 · F1 · Plan accepted](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=385-31796) | `385:31796`, `385:32497`, `385:33196`, `385:33897` | Interaction checked |
| [S02 · F1 · Two runs started](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=385-34596) | `385:34596`, `385:35338`, `385:36079`, `385:36821` | Interaction checked |
| [S02 · F0 · First project, empty board (Home)](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=386-47514) | `386:47514`, `386:47830`, `386:48146`, `386:48462` | Interaction checked |

## 03 · Task detail

Preview route or entry point: `task`, Board task sheet. [Figma page](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=1-5)

| Figma state | Variant node IDs | Review |
|---|---|---|
| [S03 · Task · Approval](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=100-67127) | `100:67127`, `100:67890`, `100:68630`, `100:69393` | Rendered |
| [S03 · Task · Question](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=100-70137) | `100:70137`, `100:70876`, `100:71607`, `100:72357` | Interaction checked |
| [S03 · Task · Running](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=100-73100) | `100:73100`, `100:73830`, `100:74560`, `100:75293` | Interaction checked |
| [S03 · Task · Failed](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=100-76027) | `100:76027`, `100:76766`, `100:77504`, `100:78250` | Interaction checked |
| [S03 · Task · Diff](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=100-78996) | `100:78996`, `100:79649`, `100:80297`, `100:80949` | Interaction checked |
| [S03 · Task · Runs](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=100-81601) | `100:81601`, `100:82252`, `100:82902`, `100:83556` | Rendered |
| [S03 · Task · Activity](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=100-84210) | `100:84210`, `100:84862`, `100:85507`, `100:86162` | Rendered |
| [S03 · Task · Menu](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=100-86811) | `100:86811`, `100:87629`, `100:88441`, `100:89262` | Interaction checked. Profile, provider and pause operate on the sample task. The editor action shows the branch for use in your editor. |
| [S03 · Task · Done](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=100-90078) | `100:90078`, `100:90820`, `100:91562`, `100:92304` | Rendered |
| [S03 · Task · Approval · Collapsed](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=128-93643) | `128:93643`, `128:94367`, `128:95078`, `128:95805` | Rendered. Rendered after collapsing the sidebar. The sheet kept its 640 px width. |
| [S03 · Task · Discussion](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=285-21615) | `285:21615`, `285:21881`, `285:22141`, `285:22407` | Interaction checked |
| [S03 · Task · Discussion · Mention picker](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=287-23294) | `287:23294`, `287:24036`, `287:24732`, `287:25474` | Interaction checked |

## 02b · Plan proposal (S11)

Preview route or entry point: `plan`, `plan-feature`. [Figma page](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=119-51013)

| Figma state | Variant node IDs | Review |
|---|---|---|
| [S11 · Plan · Review](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=120-2097) | `120:2097`, `120:2480`, `120:2863`, `120:3323` | Compared in four variants |
| [S11 · Plan · Edit task](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=120-3788) | `120:3788`, `120:4226`, `120:4659`, `120:5179` | Compared in four variants |
| [S11 · Plan · Menu](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=120-5690) | `120:5690`, `120:6108`, `120:6523`, `120:7018` | Compared in four variants |
| [S11 · Plan · Re-plan](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=120-7515) | `120:7515`, `120:7926`, `120:8337`, `120:8828` | Compared in four variants |
| [S11 · Plan · Accepted](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=120-10851) | `120:10851`, `120:11233`, `120:11615`, `120:12071` | Compared in four variants |
| [S11 · Plan · Discard](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=120-12528) | `120:12528`, `120:12941`, `120:13351`, `120:13840` | Compared in four variants |
| [S11 · Plan · Drafting](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=120-153986) | `120:153986`, `120:154261`, `120:154536`, `120:154888` | Compared in four variants |
| [S11 · Plan · Review · Collapsed](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=128-170637) | `128:170637`, `128:170953`, `128:171269`, `128:171618` | Compared in four variants |

## 03b · Approval (S05)

Preview route or entry point: `approval`. [Figma page](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=94-2)

| Figma state | Variant node IDs | Review |
|---|---|---|
| [S05 · Approval · Review](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=100-93054) | `100:93054`, `100:93313`, `100:93549`, `100:93808` | Interaction checked |
| [S05 · Approval · Always allow](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=101-42678) | `101:42678`, `101:43260`, `101:43770`, `101:44298` | Interaction checked |
| [S05 · Approval · Approved](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=101-45696) | `101:45696`, `101:46210`, `101:46724`, `101:47238` | Interaction checked |
| [S05 · Approval · Decided](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=101-47540) | `101:47540`, `101:47802`, `101:48042`, `101:48304` | Compared in four variants |
| [S05 · Approval · Expired](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=101-49429) | `101:49429`, `101:49693`, `101:49934`, `101:50198` | Interaction checked |
| [S05 · Approval · Deny](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=101-51324) | `101:51324`, `101:51583`, `101:51821`, `101:52080` | Compared in four variants |
| [S05 · Approval · Review · Collapsed](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=128-120324) | `128:120324`, `128:120579`, `128:120834`, `128:121089` | Compared in four variants |

## 04 · Agents & Runs

Preview route or entry point: `run`, `agents`, `terminal`. [Figma page](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=1-6)

| Figma state | Variant node IDs | Review |
|---|---|---|
| [S04 · Run](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=101-53210) | `101:53210`, `101:53696`, `101:54150`, `101:54713` | Compared in four variants |
| [S04 · Run · Question](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=101-55259) | `101:55259`, `101:55726`, `101:56185`, `101:56750` | Interaction checked |
| [S04 · Run · Terminal](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=101-57312) | `101:57312`, `101:57743`, `101:58143`, `101:58630` | Compared in four variants |
| [S04 · Run · Take over](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=101-59122) | `101:59122`, `101:59534`, `101:59946`, `101:60455` | Compared in four variants |
| [S04 · Run · Files](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=101-60969) | `101:60969`, `101:61416`, `101:61863`, `101:62397` | Compared in four variants |
| [S04 · Run · Handoff](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=101-62936) | `101:62936`, `101:63364`, `101:63788`, `101:64290` | Compared in four variants |
| [S04 · Run · Paused](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=101-64793) | `101:64793`, `101:65263`, `101:65728`, `101:66282` | Compared in four variants |
| [S04 · Run · Failed](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=101-66839) | `101:66839`, `101:67219`, `101:67598`, `101:68052` | Compared in four variants |
| [S04 · Run · Collapsed](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=128-108792) | `128:108792`, `128:109179`, `128:109566`, `128:109996` | Compared in four variants |
| [S04 · Run · Details · Environment and context](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=234-15377) | `234:15377`, `234:15601`, `234:15820`, `234:16044` | Interaction checked |
| [S04 · Run · Details · Loaded, instructions and changes](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=234-16263) | `234:16263`, `234:16503`, `234:16743`, `234:16983` | Interaction checked |
| [S04 · Run · Details · Context near the limit](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=234-17223) | `234:17223`, `234:17446`, `234:17669`, `234:17892` | Interaction checked |
| [S04 · Run · Export dialog](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=235-18387) | `235:18387`, `235:18585`, `235:18779`, `235:18977` | Interaction checked |
| [S04 · Run · Export dialog · Private project](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=235-19171) | `235:19171`, `235:19347`, `235:19522`, `235:19698` | Interaction checked. Sample privacy rules passed. Export saves a summary from synthetic data. |
| [S04 · Run · Steps with durations](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=276-69530) | `276:69530`, `276:69747`, `276:69960`, `276:70177` | Compared in four variants. Timeline includes example durations and event filters. |
| [S04 · Run · Composer with controls](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=279-20912) | `279:20912`, `279:21114`, `279:21281`, `279:21483` | Compared in four variants. The composer includes an example attachment and a context shortcut. |
| [S04 · Run · Files · Thread on a line](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=292-22107) | `292:22107`, `292:22370`, `292:23091`, `292:23888` | Compared in four variants |
| [S04 · Run · Terminal · Arabic text](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=299-22662) | `299:22662`, `299:22893`, `299:23124`, `299:23355` | Compared in four variants. Run includes a read-only transcript. The terminal includes the Arabic transcript sample. |
| [S07 · Agents · Live](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=105-8199) | `105:8199`, `105:8519`, `105:8839`, `105:9339` | Compared in four variants |
| [S07 · Agents · Profiles](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=106-9831) | `106:9831`, `106:10192`, `106:10549`, `106:11012` | Compared in four variants |
| [S07 · Agents · Profile editor](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=106-11488) | `106:11488`, `106:11934`, `106:12374`, `106:12928` | Interaction checked |
| [S07 · Agents · Accounts](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=106-13474) | `106:13474`, `106:13897`, `106:14309`, `106:14816` | Compared in four variants |
| [S07 · Agents · Add account](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=106-15313) | `106:15313`, `106:15785`, `106:16249`, `106:16808` | Compared in four variants |
| [S07 · Agents · Runners](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=106-17360) | `106:17360`, `106:17680`, `106:18000`, `106:18395` | Compared in four variants |
| [S07 · Agents · Profiles · Collapsed](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=128-164414) | `128:164414`, `128:164712`, `128:165010`, `128:165361` | Compared in four variants |
| [S25 · Terminal panel](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=308-23637) | `308:23637`, `308:23776`, `308:23911`, `308:24049` | Compared in four variants |
| [S25 · Terminal panel · New terminal menu](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=308-24184) | `308:24184`, `308:24363`, `308:24539`, `308:24718` | Interaction checked |
| [S25 · Terminal panel · Disconnected](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=308-24894) | `308:24894`, `308:25041`, `308:25186`, `308:25333` | Compared in four variants |
| [S25 · Terminal panel · Ended](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=309-28755) | `309:28755`, `309:28884`, `309:29011`, `309:29140` | Compared in four variants |
| [S25 · Terminal panel · Refused by policy](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=309-29267) | `309:29267`, `309:29398`, `309:29528`, `309:29659` | Compared in four variants |
| [S25 · Terminal panel · Paste several lines](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=309-29789) | `309:29789`, `309:29906`, `309:30022`, `309:30139` | Interaction checked |
| [S25 · Terminal panel · Hidden direction characters](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=309-30255) | `309:30255`, `309:30369`, `309:30483`, `309:30597` | Compared in four variants |
| [S25 · Terminal panel · Starting](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=311-35587) | `311:35587`, `311:35690`, `311:35793`, `311:35896` | Compared in four variants |
| [S25 · Terminal panel · Open a link](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=311-35999) | `311:35999`, `311:36116`, `311:36232`, `311:36349` | Compared in four variants |
| [S25 · Terminal panel · Full height](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=311-36465) | `311:36465`, `311:36568`, `311:36671`, `311:36774` | Compared in four variants |
| [S25 · Terminal panel · Resizing](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=315-40674) | `315:40674`, `315:40765`, `315:40856`, `315:40947` | Compared in four variants |
| [S25 · Terminal panel · Under the Run view](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=315-41038) | `315:41038`, `315:41317`, `315:41596`, `315:41875` | Compared in four variants |

## 05 · Usage & Credits

Preview route or entry point: `usage`, `library`. [Figma page](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=1-7)

| Figma state | Variant node IDs | Review |
|---|---|---|
| [S08 · Usage](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=109-3881) | `109:3881`, `109:4222`, `109:4563`, `109:4985` | Compared in four variants |
| [S08 · Usage · Loading](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=110-3907) | `110:3907`, `110:4197`, `110:4482`, `110:4847` | Compared in four variants |
| [S08 · Usage · Empty](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=110-5208) | `110:5208`, `110:5519`, `110:5806`, `110:6198` | Compared in four variants |
| [S08 · Usage · Error](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=110-6567) | `110:6567`, `110:6893`, `110:7205`, `110:7612` | Compared in four variants |
| [S08 · Usage · Breakdown](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=110-8018) | `110:8018`, `110:8329`, `110:8640`, `110:9026` | Compared in four variants |
| [S08 · Usage · Budget reached](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=110-9413) | `110:9413`, `110:9689`, `110:9965`, `110:10322` | Compared in four variants |
| [S08 · Usage · Collapsed](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=128-165729) | `128:165729`, `128:166049`, `128:166328`, `128:166680` | Compared in four variants |
| [S08 · Usage · Activity](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=241-5810) | `241:5810`, `241:6868`, `241:7524`, `241:8582` | Compared in four variants |
| [S08 · Usage · Activity · Heatmap in keyboard focus](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=327-17187) | `327:17187`, `327:18313`, `327:18941`, `327:20115` | Interaction checked |
| [S08 · Usage · Activity · Nothing yet](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=327-20791) | `327:20791`, `327:21517`, `327:22234`, `327:22956` | Compared in four variants |
| [S08 · Usage · Activity · Loading](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=327-23669) | `327:23669`, `327:24388`, `327:25102`, `327:25815` | Compared in four variants |
| [S08 · Usage · Activity · Could not load](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=327-26523) | `327:26523`, `327:27249`, `327:27964`, `327:28683` | Compared in four variants |
| [S08 · Usage · Activity · Weekly](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=337-23378) | `337:23378`, `337:24076`, `337:24743`, `337:25489` | Interaction checked. Ten weeks total 253 runs. The heatmap, charts and table share the data. |
| [S08 · Usage · Activity · Cumulative](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=337-26204) | `337:26204`, `337:26906`, `337:27575`, `337:28319` | Interaction checked |
| [S08 · Usage · Activity · Day selected](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=341-25074) | `341:25074`, `341:26390`, `341:27706`, `341:29118` | Interaction checked. 14 October shows 9 runs and 1.9M tokens, with three sample run links. |
| [S08 · Usage · Activity · Table view](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=341-25712) | `341:25712`, `341:27028`, `341:28392`, `341:29804` | Interaction checked |
| [S18 · Library](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=243-8962) | `243:8962`, `243:9203`, `243:9441`, `243:9688` | Rendered |
| [S18 · Library · Empty](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=243-9932) | `243:9932`, `243:10139`, `243:10345`, `243:10558` | Interaction checked |
| [S18 · Library · Images](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=291-10103) | `291:10103`, `291:10333`, `291:10563`, `291:10793` | Interaction checked |
| [S18 · Library · No results](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=291-11023) | `291:11023`, `291:11222`, `291:11421`, `291:11620` | Interaction checked |
| [S18 · Library · Item menu](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=294-11500) | `294:11500`, `294:11848`, `294:12205`, `294:12570` | Interaction checked |
| [S18 · Library · Delete refused](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=294-11779) | `294:11779`, `294:12121`, `294:12484`, `294:12843` | Interaction checked |
| [S18 · Library · List](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=300-13258) | `300:13258`, `300:13537`, `300:13816`, `300:14095` | Interaction checked |
| [S18 · Library · Documents](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=325-13945) | `325:13945`, `325:14204`, `325:14463`, `325:14722` | Interaction checked |
| [S18 · Library · Exports](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=325-14981) | `325:14981`, `325:15240`, `325:15499`, `325:15758` | Interaction checked |
| [S18 · Library · Favourites](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=325-16017) | `325:16017`, `325:16276`, `325:16535`, `325:16794` | Interaction checked |
| [S18 · Library · Search](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=325-17053) | `325:17053`, `325:17311`, `325:17569`, `325:17827` | Interaction checked |
| [S18 · Library · Viewer](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=325-18085) | `325:18085`, `325:18321`, `325:18554`, `325:18789` | Interaction checked |
| [S18 · Library · Viewer · Image](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=342-28537) | `342:28537`, `342:28637`, `342:28737`, `342:28837` | Interaction checked. The image viewer passed with a reconstructed checkout preview. It has no binary image download. |
| [S18 · Library · Viewer · Export](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=342-28937) | `342:28937`, `342:29032`, `342:29127`, `342:29222` | Interaction checked. The viewer renders a static transcript and saves plain text. The HTML export sample is partial. |

## 06 · Settings & Policies

Full-page preview: `settings-page`. Dialog preview: `settings`. The older Appearance cards and the newer Appearance options are at `settings-appearance-cards` and `settings-appearance-options`. [Figma page](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=1-8)

| Figma state | Variant node IDs | Review |
|---|---|---|
| [S09 · Settings · Autonomy](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=113-199) | `113:199`, `113:785`, `113:1321`, `113:2017` | Compared in four variants |
| [S09 · Settings · Override](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=113-2674) | `113:2674`, `113:3258`, `113:3822`, `113:4527` | Compared in four variants |
| [S09 · Settings · Confirm Auto](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=113-5212) | `113:5212`, `113:5765`, `113:6317`, `113:7000` | Compared in four variants |
| [S09 · Settings · Explain](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=113-7683) | `113:7683`, `113:8275`, `113:8860`, `113:9572` | Compared in four variants |
| [S09 · Settings · Policy rules](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=113-10278) | `113:10278`, `113:10642`, `113:10992`, `113:11479` | Compared in four variants |
| [S09 · Settings · Approvals](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=113-11953) | `113:11953`, `113:12278`, `113:12601`, `113:13046` | Compared in four variants |
| [S09 · Settings · Notifications](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=113-13490) | `113:13490`, `113:13950`, `113:14394`, `113:14976` | Compared in four variants |
| [S09 · Settings · Channels](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=114-127579) | `114:127579`, `114:127946`, `114:128300`, `114:128782` | Compared in four variants |
| [S09 · Settings · Agents](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=114-129257) | `114:129257`, `114:129619`, `114:129954`, `114:130413` | Compared in four variants |
| [S09 · Settings · Skills](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=114-130869) | `114:130869`, `114:131179`, `114:131489`, `114:131924` | Compared in four variants |
| [S09 · Settings · Projects](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=114-132358) | `114:132358`, `114:132733`, `114:133106`, `114:133601` | Compared in four variants |
| [S09 · Settings · Devices](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=114-134095) | `114:134095`, `114:134403`, `114:134694`, `114:135109` | Compared in four variants |
| [S09 · Settings · Appearance](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=114-135521) | `114:135521`, `114:136214`, `114:136540`, `114:136986` | Compared in four variants |
| [S09 · Settings · Activity](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=114-137433) | `114:137433`, `114:137810`, `114:138187`, `114:138684` | Compared in four variants |
| [S09 · Settings · Autonomy · Collapsed](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=128-167008) | `128:167008`, `128:167489`, `128:167963`, `128:168515` | Compared in four variants |
| [S09 · Settings · Modal · Appearance](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=210-16675) | `210:16675`, `210:16980`, `210:17283`, `210:17588` | Compared in four variants |
| [S09 · Settings · Modal · Search results](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=214-17883) | `214:17883`, `214:18169`, `214:18448`, `214:18734` | Compared in four variants |
| [S09 · Settings · Modal · Search no results](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=214-19013) | `214:19013`, `214:19243`, `214:19472`, `214:19702` | Compared in four variants |
| [S09 · Settings · Modal · Locked and linked](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=214-19931) | `214:19931`, `214:20225`, `214:20512`, `214:20806` | Compared in four variants |
| [S09 · Settings · Modal · Sign in again](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=214-21093) | `214:21093`, `214:21328`, `214:21563`, `214:21798` | Compared in four variants |
| [S09 · Settings · Modal · Account](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=223-21528) | `223:21528`, `223:21843`, `223:22151`, `223:22466` | Interaction checked |
| [S09 · Settings · Modal · Sign-in and security](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=223-22774) | `223:22774`, `223:23097`, `223:23420`, `223:23743` | Compared in four variants |
| [S09 · Settings · Modal · Appearance (new)](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=223-24066) | `223:24066`, `223:24420`, `223:24774`, `223:25128` | Compared in four variants |
| [S09 · Settings · Modal · Language](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=223-25482) | `223:25482`, `223:25756`, `223:26030`, `223:26304` | Interaction checked |
| [S09 · Settings · Modal · Keyboard](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=224-24385) | `224:24385`, `224:24683`, `224:24975`, `224:25273` | Compared in four variants |
| [S09 · Settings · Modal · Assistant](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=224-25565) | `224:25565`, `224:25865`, `224:26165`, `224:26465` | Compared in four variants |
| [S09 · Settings · Modal · Notifications](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=224-26765) | `224:26765`, `224:27068`, `224:27371`, `224:27674` | Compared in four variants |
| [S09 · Settings · Modal · Notch](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=224-27977) | `224:27977`, `224:28248`, `224:28519`, `224:28790` | Compared in four variants |
| [S09 · Settings · Modal · Preview features](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=224-29061) | `224:29061`, `224:29317`, `224:29573`, `224:29829` | Compared in four variants |
| [S09 · Settings · Modal · Autonomy and policy](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=225-28261) | `225:28261`, `225:28586`, `225:28904`, `225:29229` | Compared in four variants |
| [S09 · Settings · Modal · Agents and runs](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=225-29547) | `225:29547`, `225:29870`, `225:30193`, `225:30516` | Compared in four variants |
| [S09 · Settings · Modal · Accounts](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=225-30839) | `225:30839`, `225:31122`, `225:31404`, `225:31687` | Interaction checked |
| [S09 · Settings · Modal · Machines and keys](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=225-31969) | `225:31969`, `225:32235`, `225:32501`, `225:32767` | Interaction checked |
| [S09 · Settings · Modal · Skills and connections](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=225-33033) | `225:33033`, `225:33340`, `225:33647`, `225:33954` | Interaction checked |
| [S09 · Settings · Modal · Projects](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=225-34261) | `225:34261`, `225:34563`, `225:34865`, `225:35167` | Interaction checked |
| [S09 · Settings · Modal · Privacy and data](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=225-35469) | `225:35469`, `225:35780`, `225:36091`, `225:36402` | Compared in four variants |
| [S09 · Settings · Modal · Activity log](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=225-36713) | `225:36713`, `225:37003`, `225:37293`, `225:37583` | Interaction checked |
| [S09 · Settings · Modal · Extensions · Discover](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=238-31468) | `238:31468`, `238:31755`, `238:32036`, `238:32323` | Compared in four variants |
| [S09 · Settings · Modal · Extensions · Sources](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=238-32604) | `238:32604`, `238:32886`, `238:33168`, `238:33450` | Compared in four variants |
| [S09 · Settings · Modal · Extensions · Review before install](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=238-33732) | `238:33732`, `238:34024`, `238:34316`, `238:34608` | Compared in four variants |
| [S09 · Settings · Modal · Extensions · Update](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=238-34900) | `238:34900`, `238:35163`, `238:35426`, `238:35689` | Compared in four variants |
| [S09 · Settings · Modal · Extensions · New skill](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=238-35952) | `238:35952`, `238:36254`, `238:36556`, `238:36858` | Compared in four variants |
| [S09 · Settings · Modal · Appearance · Themes and accent](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=255-40578) | `255:40578`, `255:40774`, `255:40965`, `255:41161` | Compared in four variants |
| [S09 · Settings · Modal · Appearance · Theme applied](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=255-41352) | `255:41352`, `255:41543`, `255:41734`, `255:41925` | Compared in four variants |
| [S09 · Settings · Modal · Theme editor](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=259-45370) | `259:45370`, `259:45664`, `259:45949`, `259:46244` | Interaction checked |
| [S09 · Settings · Modal · Sign-in and security · Passkeys](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=271-47844) | `271:47844`, `271:48144`, `271:48442`, `271:48669` | Compared in four variants |
| [S09 · Settings · Modal · Sign-in and security · Devices and sessions](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=271-48894) | `271:48894`, `271:49196`, `271:49498`, `271:49727` | Compared in four variants |
| [S09 · Settings · Modal · Privacy and data · Erase confirmation](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=271-49956) | `271:49956`, `271:50046`, `271:50136`, `271:50226` | Compared in four variants |
| [S09 · Settings · Modal · Sign-in and security · Security history](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=286-50438) | `286:50438`, `286:50755`, `286:51068`, `286:51312` | Compared in four variants |
| [S09 · Settings · Modal · Privacy and data · Storage](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=286-51552) | `286:51552`, `286:51866`, `286:52178`, `286:52518` | Compared in four variants |
| [S09 · Settings · Modal · Keyboard · Change a shortcut](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=286-52854) | `286:52854`, `286:53170`, `286:53486`, `286:53826` | Compared in four variants |
| [S09 · Settings · Modal · Extensions · Source unreachable](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=289-53103) | `289:53103`, `289:53419`, `289:53729`, `289:54071` | Compared in four variants |
| [S09 · Settings · Modal · Extensions · Install refused](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=289-54405) | `289:54405`, `289:54708`, `289:55009`, `289:55336` | Interaction checked |
| [S09 · Settings · Modal · Extensions · Connection states](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=289-55661) | `289:55661`, `289:55976`, `289:56291`, `289:56630` | Compared in four variants |
| [S09 · Settings · Modal · Terminal](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=305-56331) | `305:56331`, `305:56700`, `305:57059`, `305:57460` | Compared in four variants |
| [S09 · Settings · Modal · Terminal · Text and safety](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=305-57849) | `305:57849`, `305:58181`, `305:58511`, `305:58867` | Interaction checked |
| [S09 · Settings · Modal · Terminal · Theme menu](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=312-59041) | `312:59041`, `312:59412`, `312:59777`, `312:60071` | Compared in four variants |
| [S09 · Settings · Modal · Terminal · Font menu](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=312-60359) | `312:60359`, `312:60714`, `312:61069`, `312:61347` | Compared in four variants |
| [S09 · Settings · Modal · Terminal · Shell menu](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=312-61625) | `312:61625`, `312:61947`, `312:62269`, `312:62514` | Compared in four variants |
| [S09 · Settings · Modal · Terminal · Font refused](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=312-62759) | `312:62759`, `312:63024`, `312:63287`, `312:63475` | Compared in four variants |
| [S09 · Settings · Modal · Terminal · Reset confirmation](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=312-63661) | `312:63661`, `312:63927`, `312:64192`, `312:64381` | Interaction checked |
| [S09 · Settings · Modal · Theme editor · Dark side](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=317-63520) | `317:63520`, `317:63717`, `317:63914`, `317:64114` | Compared in four variants |
| [S09 · Settings · Modal · Appearance · Your own theme in the picker](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=317-64314) | `317:64314`, `317:64629`, `317:64944`, `317:65182` | Compared in four variants |
| [S09 · Settings · Modal · Theme editor · Colour picker](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=319-65777) | `319:65777`, `319:66205`, `319:66632`, `319:67083` | Compared in four variants |
| [S09 · Settings · Modal · Theme editor · Import refused](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=321-67001) | `321:67001`, `321:67428`, `321:67853`, `321:68303` | Interaction checked |
| [S09 · Settings · Modal · Appearance · Your theme menu](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=321-68751) | `321:68751`, `321:69104`, `321:69451`, `321:69727` | Compared in four variants |
| [S09 · Settings · Modal · Appearance · Delete your theme](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=321-69997) | `321:69997`, `321:70100`, `321:70203`, `321:70306` | Compared in four variants |
| [S09 · Settings · Modal · Appearance · Custom accent](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=321-70409) | `321:70409`, `321:70740`, `321:71071`, `321:71328` | Compared in four variants |
| [S09 · Settings · Modal · Sign-in and security · Devices and sessions · Pair a device](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=392-72280) | `392:72280`, `392:72545`, `392:72808`, `392:72996` | Interaction checked |
| [S09 · Settings · Modal · Sign-in and security · Devices and sessions · Pairing code](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=392-73182) | `392:73182`, `392:73675`, `392:74167`, `392:74583` | Interaction checked |
| [S02 · Board · Theme Red–green · Light](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=247-35125) | `247:35125` | Theme trial compared |
| [S02 · Board · Theme Red–green · Dark](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=247-35197) | `247:35197` | Theme trial compared |
| [S02 · Board · Theme Blue–yellow · Light](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=247-35269) | `247:35269` | Theme trial compared |
| [S02 · Board · Theme Blue–yellow · Dark](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=247-35341) | `247:35341` | Theme trial compared |
| [S02 · Board · Theme High contrast · Light](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=247-35413) | `247:35413` | Theme trial compared |
| [S02 · Board · Theme High contrast · Dark](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=247-35485) | `247:35485` | Theme trial compared |
| [S01 · Home · Accent Teal · Light](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=247-35557) | `247:35557` | Theme trial compared |
| [S01 · Home · Accent Leaf · Light](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=247-35636) | `247:35636` | Theme trial compared |
| [S01 · Home · Accent Sunflower · Light](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=247-35715) | `247:35715` | Theme trial compared |
| [S01 · Home · Accent Rose · Light](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=247-35794) | `247:35794` | Theme trial compared |
| [S01 · Home · Accent Plum · Light](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=247-35873) | `247:35873` | Theme trial compared |
| [S01 · Home · Accent Teal · Dark](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=247-35952) | `247:35952` | Theme trial compared |
| [S01 · Home · Accent Leaf · Dark](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=247-36031) | `247:36031` | Theme trial compared |
| [S01 · Home · Accent Sunflower · Dark](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=247-36110) | `247:36110` | Theme trial compared |
| [S01 · Home · Accent Rose · Dark](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=247-36189) | `247:36189` | Theme trial compared |
| [S01 · Home · Accent Plum · Dark](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=247-36268) | `247:36268` | Theme trial compared |
| [Trial · S04 Run · Red–green · Dark](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=253-207617) | `253:207617` | Theme trial compared |
| [Trial · Settings Privacy AR · Blue–yellow · Light](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=253-207713) | `253:207713` | Theme trial compared |
| [Trial · S04 Run · Red–green · Light](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=265-47082) | `265:47082` | Theme trial compared |
| [Trial · S04 Run · Blue–yellow · Light](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=265-47178) | `265:47178` | Theme trial compared |
| [Trial · S04 Run · Blue–yellow · Dark](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=265-47274) | `265:47274` | Theme trial compared |

## 06b · Languages & text (S17)

Preview route or entry point: `languages`. [Figma page](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=162-2)

| Figma state | Variant node IDs | Review |
|---|---|---|
| [S17 · Languages · Languages](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=163-3) | `163:3`, `163:384`, `163:748`, `163:1129` | Compared in four variants |
| [S17 · Languages · Text editor](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=165-958) | `165:958`, `165:1428`, `165:1889`, `165:2359` | Compared in four variants |
| [S17 · Languages · Source changed](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=167-1524) | `167:1524`, `167:1928`, `167:2328`, `167:2731` | Compared in four variants |
| [S17 · Languages · Review & publish](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=167-3131) | `167:3131`, `167:3437`, `167:3736`, `167:4041` | Compared in four variants |
| [S17 · Languages (on S09 Approvals) · Preview in app](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=168-2807) | `168:2807`, `168:2963`, `168:3105`, `168:3266` | Compared in four variants |
| [S17 · Languages · Add language](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=168-3414) | `168:3414`, `168:3687`, `168:3954`, `168:4227` | Compared in four variants |
| [S17 · Languages · History](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=169-4359) | `169:4359`, `169:4685`, `169:5005`, `169:5331` | Compared in four variants |
| [S17 · Languages · translates](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=169-5652) | `169:5652`, `169:5980`, `169:6305`, `169:6633` | Compared in four variants |
| [S17 · Languages · Import report](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=169-6959) | `169:6959`, `169:7261`, `169:7563`, `169:7865` | Compared in four variants |
| [S17 · Languages · Conflict](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=171-6511) | `171:6511`, `171:6867`, `171:7221`, `171:7557` | Compared in four variants |
| [S17 · Languages · Offline](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=171-7892) | `171:7892`, `171:8110`, `171:8320`, `171:8538` | Compared in four variants |
| [S17 · Languages · Empty](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=171-8749) | `171:8749`, `171:8927`, `171:9102`, `171:9280` | Compared in four variants |
| [S17 · Languages · Add language · Step 1](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=366-9624) | `366:9624`, `366:9915`, `366:10206`, `366:10497` | Compared in four variants |
| [S17 · Languages · Add language · Step 2](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=366-10861) | `366:10861`, `366:11114`, `366:11366`, `366:11619` | Compared in four variants |
| [S17 · Languages · Add language · Step 4](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=366-11944) | `366:11944`, `366:12221`, `366:12494`, `366:12771` | Compared in four variants |
| [S17 · Languages · Loading](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=366-13117) | `366:13117`, `366:13283`, `366:13448`, `366:13614` | Compared in four variants |
| [S17 · Languages · Error](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=366-14312) | `366:14312`, `366:14463`, `366:14613`, `366:14764` | Compared in four variants |
| [S17 · Languages · Locked](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=367-13786) | `367:13786`, `367:14190`, `367:14592`, `367:14999` | Compared in four variants |
| [S17 · Languages · Pack disabled](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=367-15402) | `367:15402`, `367:15732`, `367:16059`, `367:16389` | Compared in four variants |
| [S17 · S09 Appearance & language · Active packs](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=367-17486) | `367:17486`, `367:17814`, `367:18131`, `367:18460` | Compared in four variants |

## 07 · Notifications

Preview route or entry point: `inbox`. [Figma page](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=1-9)

| Figma state | Variant node IDs | Review |
|---|---|---|
| [S06 · Inbox · Needs you](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=103-93018) | `103:93018`, `103:93541`, `103:94062`, `103:94612` | Rendered |
| [S06 · Inbox · Reply](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=103-94932) | `103:94932`, `103:95245`, `103:95557`, `103:95874` | Interaction checked |
| [S06 · Inbox · Updates](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=103-96187) | `103:96187`, `103:96485`, `103:96780`, `103:97084` | Interaction checked |
| [S06 · Inbox · FYI](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=103-97380) | `103:97380`, `103:97658`, `103:97934`, `103:98212` | Interaction checked |
| [S06 · Inbox · Delivery](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=103-98489) | `103:98489`, `103:98811`, `103:99133`, `103:99460` | Interaction checked |
| [S06 · Inbox · Empty](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=103-99783) | `103:99783`, `103:100037`, `103:100291`, `103:100553` | Interaction checked |
| [S06 · Inbox · Quiet hours](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=103-100816) | `103:100816`, `103:101140`, `103:101464`, `103:101788` | Interaction checked |
| [S06 · Inbox · Offline](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=103-102113) | `103:102113`, `103:102454`, `103:102791`, `103:103129` | Interaction checked |
| [S06 · Inbox · Rail](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=103-103467) | `103:103467`, `103:103673`, `103:103879`, `103:104085` | Interaction checked |
| [S06 · Inbox · Needs you · Collapsed](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=128-163217) | `128:163217`, `128:163519`, `128:163815`, `128:164117` | Compared in four variants |

## 08 · Command palette

Preview route or entry point: `palette`. [Figma page](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=1-10)

| Figma state | Variant node IDs | Review |
|---|---|---|
| [S10 · Palette · Open](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=119-41245) | `119:41245`, `119:41679`, `119:42096`, `119:42531` | Compared in four variants |
| [S10 · Palette · Task key](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=119-42730) | `119:42730`, `119:42894`, `119:43056`, `119:43221` | Compared in four variants |
| [S10 · Palette · Words](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=119-45145) | `119:45145`, `119:45306`, `119:45465`, `119:45626` | Compared in four variants |
| [S10 · Palette · Preview](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=119-46666) | `119:46666`, `119:46839`, `119:46979`, `119:47123` | Interaction checked |
| [S10 · Palette · No results](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=119-48144) | `119:48144`, `119:48282`, `119:48418`, `119:48556` | Compared in four variants |
| [S10 · Palette · Mixed language](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=119-49573) | `119:49573`, `119:49712`, `119:49851`, `119:49992` | Compared in four variants |
| [S10 · Palette · Open · Collapsed](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=128-169077) | `128:169077`, `128:169293`, `128:169509`, `128:169727` | Compared in four variants |
| [S10 · F1 · Plan a feature](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=385-17993) | `385:17993`, `385:18335`, `385:18677`, `385:19020` | Interaction checked. Confirmation joins the feature-planning flow. Exact spacing was not compared. |

## 09 · Assistant (S16)

Preview route or entry point: `assistant`, `assistant-handoff`. [Figma page](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=6-5)

| Figma state | Variant node IDs | Review |
|---|---|---|
| [S16 · Empty](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=77-15) | `77:15`, `77:374`, `77:672`, `77:1192` | Compared in four variants |
| [S16 · Answer](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=77-1665) | `77:1665`, `77:2056`, `77:2404`, `77:2948` | Compared in four variants |
| [S16 · Confirm action](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=77-3482) | `77:3482`, `77:3858`, `77:4177`, `77:4686` | Compared in four variants |
| [S16 · Deep thinking](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=77-5192) | `77:5192`, `77:5561`, `77:5899`, `77:6384` | Compared in four variants |
| [S16 · Provider switched](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=77-6862) | `77:6862`, `77:7193`, `77:7522`, `77:8024` | Compared in four variants |
| [S16 · Basic mode](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=77-8525) | `77:8525`, `77:8940`, `77:9277`, `77:9772` | Interaction checked |
| [S16 · Setup help](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=77-10258) | `77:10258`, `77:10568`, `77:10876`, `77:11356` | Compared in four variants. Setup guidance is an example. Node-dependent actions stay in the regular setup flow. |
| [S16 · Fills new project](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=77-11835) | `77:11835`, `77:12144`, `77:12453`, `77:12935` | Interaction checked |
| [S16 · Task context](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=77-13418) | `77:13418`, `77:13770`, `77:14088`, `77:14601` | Compared in four variants |
| [S16 · Full view](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=77-15102) | `77:15102`, `77:15353`, `77:15604`, `77:15992` | Compared in four variants |
| [S16 · Empty · Collapsed](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=128-30314) | `128:30314`, `128:30563`, `128:30808`, `128:31178` | Compared in four variants |
| [S16 · Composer · Controls](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=229-10005) | `229:10005`, `229:10151`, `229:10297`, `229:10443` | Compared in four variants |
| [S16 · Composer · Model menu](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=229-10589) | `229:10589`, `229:10869`, `229:11105`, `229:11385` | Compared in four variants |
| [S16 · Composer · Pinned model and limits](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=229-11621) | `229:11621`, `229:11787`, `229:11952`, `229:12118` | Compared in four variants |
| [S16 · Composer · Commands menu](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=266-12176) | `266:12176`, `266:12605`, `266:12986`, `266:13415` | Interaction checked |
| [S16 · Composer · Attachments](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=266-13796) | `266:13796`, `266:14106`, `266:14416`, `266:14726` | Compared in four variants |
| [S16 · Composer · Answering](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=269-14951) | `269:14951`, `269:15286`, `269:15589`, `269:15924` | Compared in four variants |
| [S16 · Composer · Effort menu](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=269-16227) | `269:16227`, `269:16656`, `269:17045`, `269:17474` | Compared in four variants |
| [S16 · Composer · Where menu](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=269-17863) | `269:17863`, `269:18255`, `269:18644`, `269:19036` | Compared in four variants |
| [S16 · Composer · Scope menu](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=270-17174) | `270:17174`, `270:17645`, `270:18062`, `270:18533` | Compared in four variants |
| [S16 · Composer · Autonomy explanation](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=270-18950) | `270:18950`, `270:19338`, `270:19725`, `270:20113` | Compared in four variants |
| [S16 · Composer · Connections (superseded by Add menu)](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=270-20500) | `270:20500`, `270:20936`, `270:21369`, `270:21805` | Compared in four variants. The historical standalone menu is accessible through the preview scenario. The current menu is nested under Add. |
| [S16 · Composer · Add menu](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=274-70513) | `274:70513`, `274:70942`, `274:71330`, `274:71759` | Compared in four variants |
| [S16 · Composer · Voice listening](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=279-42794) | `279:42794`, `279:43174`, `279:43510`, `279:43890` | Compared in four variants |
| [S16 · Composer · Voice not available](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=279-44226) | `279:44226`, `279:44595`, `279:44931`, `279:45300` | Compared in four variants |
| [S16 · F7 · Why is AJR-142 blocked](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=383-24567) | `383:24567`, `383:24854`, `383:25141`, `383:25428` | Interaction checked |
| [S16 · F7 · Give AJR-142 to Codex](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=384-25419) | `384:25419`, `384:25687`, `384:25955`, `384:26223` | Interaction checked |
| [S16 · F7 · AJR-142 given to Codex](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=384-26491) | `384:26491`, `384:26780`, `384:27068`, `384:27357` | Interaction checked |
| [S16 · F7 · Later, answered by Codex](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=384-27645) | `384:27645`, `384:27911`, `384:28177`, `384:28443` | Interaction checked |

## 10 · Lifecycle (FR-97–103)

Preview route or entry point: `security`, `automations`, `specifications`, `operations`, `performance`, `discussion`. [Figma page](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=245-470)

| Figma state | Variant node IDs | Review |
|---|---|---|
| [S19 · Project security](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=245-472) | `245:472`, `245:714`, `245:941`, `245:1183` | Compared in four variants |
| [S19 · Project security · Finding](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=281-3741) | `281:3741`, `281:3900`, `281:4057`, `281:4216` | Compared in four variants |
| [S19 · Project security · Empty](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=333-7916) | `333:7916`, `333:8001`, `333:8086`, `333:8172` | Compared in four variants |
| [S19 · Project security · Finding · Accept finding](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=343-10292) | `343:10292`, `343:10462`, `343:10628`, `343:10798` | Compared in four variants |
| [S20 · Automations](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=245-1411) | `245:1411`, `245:1640`, `245:1869`, `245:2098` | Compared in four variants |
| [S20 · Automations · Editor](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=281-4373) | `281:4373`, `281:4556`, `281:4737`, `281:4920` | Compared in four variants |
| [S20 · Automations · Empty](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=333-8257) | `333:8257`, `333:8343`, `333:8429`, `333:8515` | Compared in four variants |
| [S20 · Automations · Editor · Event trigger](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=343-10964) | `343:10964`, `343:11174`, `343:11384`, `343:11594` | Compared in four variants |
| [S21 · Specifications](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=245-2328) | `245:2328`, `245:2547`, `245:2766`, `245:2985` | Compared in four variants |
| [S21 · Specifications · Document](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=281-5101) | `281:5101`, `281:5230`, `281:5359`, `281:5488` | Compared in four variants |
| [S21 · Specifications · Empty](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=333-8601) | `333:8601`, `333:8680`, `333:8759`, `333:8838` | Compared in four variants |
| [S21 · Specifications · Document · Coverage](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=343-11804) | `343:11804`, `343:11948`, `343:12092`, `343:12236` | Compared in four variants |
| [S22 · Operations](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=246-1526) | `246:1526`, `246:1751`, `246:1970`, `246:2195` | Compared in four variants |
| [S22 · Operations · Incident](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=281-5617) | `281:5617`, `281:5764`, `281:5911`, `281:6058` | Compared in four variants |
| [S22 · Operations · Empty](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=333-8917) | `333:8917`, `333:9000`, `333:9083`, `333:9166` | Compared in four variants |
| [S22 · Operations · Incident · Runbook approval](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=343-12380) | `343:12380`, `343:12540`, `343:12700`, `343:12860` | Compared in four variants |
| [S23 · Agent performance](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=246-2415) | `246:2415`, `246:2612`, `246:2807`, `246:3004` | Compared in four variants |
| [S23 · Agent performance · Suggestion](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=281-6205) | `281:6205`, `281:6331`, `281:6457`, `281:6583` | Compared in four variants |
| [S23 · Agent performance · Empty](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=333-9249) | `333:9249`, `333:9328`, `333:9407`, `333:9486` | Compared in four variants |
| [S23 · Agent performance · Rebuilding](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=343-13020) | `343:13020`, `343:13097`, `343:13172`, `343:13249` | Compared in four variants |
| [S24 · Discussion](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=246-3200) | `246:3200`, `246:3412`, `246:3624`, `246:3836` | Compared in four variants |

## Separator 1:11

[Empty page](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=1-11).

## Flows & Prototype

Preview route or entry point: `plan-feature`, `assistant-handoff`, first run, `project-creation`. [Figma page](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=1-12)

| Figma state | Variant node IDs | Review |
|---|---|---|
| [F1 · 01 · S01 · Home](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=389-16962) | `389:16962`, `389:21007`, `390:55419`, `390:60377` | Compared in four variants |
| [F1 · 02 · S10 · Palette · Open](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=389-17140) | `389:17140`, `389:21402`, `390:55821`, `390:60772` | Compared in four variants |
| [F1 · 03 · S10 · F1 · Plan a feature](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=389-17352) | `389:17352`, `389:21846`, `390:56268`, `390:61216` | Interaction checked |
| [F1 · 04 · S11 · Plan · Drafting](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=389-17461) | `389:17461`, `389:21955`, `390:56377`, `390:61325` | Interaction checked |
| [F1 · 05 · S11 · Plan · Review](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=389-17565) | `389:17565`, `389:22310`, `390:56735`, `390:61680` | Interaction checked |
| [F1 · 06 · S11 · Plan · Accepted](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=389-17669) | `389:17669`, `389:22646`, `390:57104`, `390:62040` | Interaction checked |
| [F1 · 07 · S02 · F1 · Plan accepted](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=389-17762) | `389:17762`, `389:22739`, `390:57197`, `390:62133` | Interaction checked |
| [F1 · 08 · S02 · F1 · Two runs started](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=389-17930) | `389:17930`, `389:23380`, `390:57283`, `390:62215` | Interaction checked |
| [F1 · 09 · S01 · F1 · New runs under Running now](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=389-18098) | `389:18098`, `389:23548`, `390:57451`, `390:62383` | Interaction checked |
| [F7 · 01 · S01 · Home](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=389-37300) | `389:37300`, `389:39184`, `389:41661`, `389:44144` | Compared in four variants |
| [F7 · 02 · S16 · Empty](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=389-37457) | `389:37457`, `389:39487`, `389:41964`, `389:44447` | Compared in four variants |
| [F7 · 03 · S16 · F7 · Why is AJR-142 blocked](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=389-37629) | `389:37629`, `389:39808`, `389:42288`, `389:44768` | Interaction checked |
| [F7 · 04 · S16 · F7 · Give AJR-142 to Codex](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=389-37822) | `389:37822`, `389:40143`, `389:42625`, `389:45103` | Interaction checked |
| [F7 · 05 · S16 · F7 · AJR-142 given to Codex](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=389-37997) | `389:37997`, `389:40477`, `389:42959`, `389:45437` | Interaction checked |
| [F7 · 06 · S16 · F7 · Later, answered by Codex](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=389-38106) | `389:38106`, `389:40586`, `389:43068`, `389:45546` | Interaction checked |
| [F0 · 01 · S12 · A1 Welcome · Conversation · Default](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=389-46676) | `389:46676`, `389:53603`, `389:62705`, `389:71812` | Interaction checked. Uses existing first run. The full prototype was not replayed with native authentication. |
| [F0 · 02 · S12 · A2 Where runs · Conversation · Asking](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=389-46797) | `389:46797`, `389:53769`, `389:62871`, `389:71978` | Interaction checked |
| [F0 · 03 · S12 · A2 Where runs · Conversation · Answered](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=389-46908) | `389:46908`, `389:53880`, `389:62982`, `389:72089` | Compared in four variants |
| [F0 · 04 · S12 · B1 Owner account · Conversation · Filling](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=389-46992) | `389:46992`, `389:54071`, `389:63173`, `389:72280` | Interaction checked |
| [F0 · 05 · S12 · B1b Touch ID · Conversation · Offer](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=389-47150) | `389:47150`, `389:54281`, `389:63383`, `389:72490` | Interaction checked |
| [F0 · 06 · S12 · B1b Touch ID · Conversation · Waiting](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=389-47270) | `389:47270`, `389:54401`, `389:63503`, `389:72610` | Compared in four variants |
| [F0 · 07 · S12 · B1c Recovery codes · Conversation · Unsaved](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=389-47406) | `389:47406`, `389:54605`, `389:63707`, `389:72814` | Interaction checked |
| [F0 · 08 · S12 · B1c Recovery codes · Conversation · Saved](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=389-47571) | `389:47571`, `389:54888`, `389:63990`, `389:73097` | Compared in four variants |
| [F0 · 09 · S12 · B2 About you · Conversation · Hours](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=389-47722) | `389:47722`, `389:55117`, `389:64219`, `389:73326` | Interaction checked |
| [F0 · 10 · S12 · B2 About you · Conversation · Hearing](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=389-47919) | `389:47919`, `389:55392`, `389:64494`, `389:73601` | Compared in four variants |
| [F0 · 11 · S12 · B3 First workspace · Conversation](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=389-48119) | `389:48119`, `389:55680`, `389:64782`, `389:73889` | Compared in four variants |
| [F0 · 12 · S12 · B3b Agent freedom · Conversation · Choosing](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=389-48320) | `389:48320`, `389:56098`, `389:65200`, `389:74307` | Compared in four variants |
| [F0 · 13 · S12 · B3b Agent freedom · Conversation · Creating](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=389-48455) | `389:48455`, `389:56233`, `389:65335`, `389:74442` | Compared in four variants |
| [F0 · 14 · S14 · Setup · C1 This machine](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=389-48609) | `389:48609`, `389:56501`, `389:65603`, `389:74710` | Compared in four variants |
| [F0 · 15 · S14 · Setup · Assistant joins](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=389-48871) | `389:48871`, `389:56899`, `389:66001`, `389:75108` | Compared in four variants |
| [F0 · 16 · S14 · Setup · C3 Agent accounts](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=389-49128) | `389:49128`, `389:57278`, `389:66380`, `389:75487` | Compared in four variants |
| [F0 · 17 · S14 · Setup · C4 Code hosts](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=389-49387) | `389:49387`, `389:57698`, `389:66800`, `389:75907` | Compared in four variants |
| [F0 · 18 · S14 · Setup · C5 First project](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=389-49570) | `389:49570`, `389:58045`, `389:67147`, `389:76254` | Compared in four variants |
| [F0 · 19 · S14 · F0 · C5 asked the Assistant](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=389-49714) | `389:49714`, `389:58346`, `389:67448`, `389:76555` | Compared in four variants |
| [F0 · 20 · S15 · F0 · D7 Review (Home)](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=389-49919) | `389:49919`, `389:58760`, `389:67864`, `389:76969` | Interaction checked |
| [F0 · 21 · S15 · F0 · Provisioning (Home)](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=389-50129) | `389:50129`, `389:58970`, `389:68074`, `389:77179` | Interaction checked |
| [F0 · 22 · S15 · F0 · Ready (Home)](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=389-50239) | `389:50239`, `389:59346`, `389:68451`, `389:77555` | Interaction checked |
| [F0 · 23 · S02 · F0 · First project, empty board (Home)](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=389-50350) | `389:50350`, `389:59457`, `389:68562`, `389:77666` | Interaction checked |

## Explorations

Preview route or entry point: `explorations`. [Figma page](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=1-13)

| Figma state | Variant node IDs | Review |
|---|---|---|
| [Direction B · Welcome](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=21-28) | `21:28` | Compared in four variants |
| [Frame](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=21-36) | `21:36` | Compared in four variants |
| [Frame](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=21-69) | `21:69` | Compared in four variants |
| [Direction B · Where runs](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=21-75) | `21:75` | Compared in four variants |
| [Frame](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=21-81) | `21:81` | Compared in four variants |
| [Live preview](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=21-124) | `21:124` | Compared in four variants |
| [Frame](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=21-147) | `21:147` | Compared in four variants |
| [Direction C · Welcome](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=26-14) | `26:14` | Compared in four variants |
| [Frame](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=26-18) | `26:18` | Compared in four variants |
| [Frame](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=26-23) | `26:23` | Compared in four variants |
| [Frame](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=26-41) | `26:41` | Compared in four variants |
| [Direction C · Where runs](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=26-76) | `26:76` | Compared in four variants |
| [Frame](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=26-77) | `26:77` | Compared in four variants |
| [Frame](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=26-116) | `26:116` | Compared in four variants |
| [Frame](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=26-121) | `26:121` | Compared in four variants |

## 11 · System (S26)

Preview route or entry point: `system-controls`. [Figma page](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=829-71)

| Figma state | Variant node IDs | Review |
|---|---|---|
| [S26 · System · Processes](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=835-8201) | `835:8201`, `835:9079`, `835:9765`, `835:10643` | Compared in four variants |
| [S26 · System · Processes · Detail](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=835-11330) | `835:11330`, `835:12032`, `835:12712`, `835:13414` | Compared in four variants |
| [S26 · System · Processes · Stop agent](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=835-14095) | `835:14095`, `835:14795`, `835:15494`, `835:16194` | Compared in four variants |
| [S26 · System · Resources](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=835-16894) | `835:16894`, `835:17539`, `835:18184`, `835:18829` | Compared in four variants |
| [S26 · System · Resources · Restart needed](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=835-19475) | `835:19475`, `835:20096`, `835:20716`, `835:21337` | Compared in four variants |
| [S26 · System · Licences](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=836-8183) | `836:8183`, `836:8770`, `836:9176`, `836:9761` | Compared in four variants |
| [S26 · System · Licences · Add](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=836-10168) | `836:10168`, `836:10677`, `836:11165`, `836:11673` | Compared in four variants |
| [S26 · System · Modules](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=837-10118) | `837:10118`, `837:10919`, `837:11526`, `837:12327` | Compared in four variants |
| [S26 · System · Modules · Detail](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=837-12935) | `837:12935`, `837:13551`, `837:14147`, `837:14763` | Compared in four variants |
| [S26 · System · Modules · Install review](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=837-15360) | `837:15360`, `837:15766`, `837:16168`, `837:16574` | Compared in four variants |
| [S26 · System · Processes · Empty group](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=855-15442) | `855:15442`, `855:15853`, `855:16264`, `855:16674` | Compared in four variants |
| [S26 · System · Resources · Above hardware](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=855-17085) | `855:17085`, `855:17352`, `855:17618`, `855:17884` | Compared in four variants |
| [S26 · System · Resources · Hardware changed](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=855-18150) | `855:18150`, `855:18416`, `855:18680`, `855:18945` | Compared in four variants |
| [S26 · System · Licences · Online check](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=855-19209) | `855:19209`, `855:19373`, `855:19537`, `855:19700` | Compared in four variants |
| [S26 · System · Licences · Nothing to license](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=855-19864) | `855:19864`, `855:20028`, `855:20191`, `855:20354` | Compared in four variants |
| [S26 · System · Modules · Lockdown](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=855-20517) | `855:20517`, `855:20951`, `855:21383`, `855:21816` | Compared in four variants |
| [S26 · System · Modules · Marked view](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=855-22248) | `855:22248`, `855:22668`, `855:23087`, `855:23506` | Compared in four variants |
| [S26 · System · Processes · Force stop](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=856-23094) | `856:23094`, `856:23308`, `856:23521`, `856:23734` | Compared in four variants |
| [S26 · System · Processes · Disable core service](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=856-23947) | `856:23947`, `856:24160`, `856:24373`, `856:24585` | Compared in four variants |
| [S26 · System · Processes · Leftovers](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=856-24798) | `856:24798`, `856:25006`, `856:25213`, `856:25420` | Compared in four variants |
| [S26 · System · Processes · Read-only](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=856-25627) | `856:25627`, `856:26055`, `856:26481`, `856:26908` | Compared in four variants |
| [S26 · System · Modules · Install review · Refused](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=857-34000) | `857:34000`, `857:34327`, `857:34646`, `857:34972` | Compared in four variants |
| [S26 · System · Modules · Install review · Fetch](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=857-35291) | `857:35291`, `857:35599`, `857:35907`, `857:36214` | Compared in four variants |
| [S26 · System · Modules · Install review · Approve](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=857-36522) | `857:36522`, `857:36861`, `857:37199`, `857:37537` | Compared in four variants |
| [S26 · System · Modules · Install review · Installed](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=857-37875) | `857:37875`, `857:38190`, `857:38505`, `857:38819` | Compared in four variants |
| [S26 · System · Modules · Install review · Update](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=857-39134) | `857:39134`, `857:39457`, `857:39780`, `857:40102` | Compared in four variants |

## 12 · System status & members (S27)

Preview route or entry point: `service`, `service-setup`, `members`. [Figma page](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=839-71)

| Figma state | Variant node IDs | Review |
|---|---|---|
| [S27 · Tray menu](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=839-244) | `839:244`, `839:406`, `839:524`, `839:686` | Compared in four variants. Tray UI is reviewable inside the app. The native OS tray is outside this UI pass. |
| [S27 · Window closed notice](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=839-3323) | `839:3323`, `839:4072`, `839:4792`, `839:5540` | Compared in four variants |
| [S27 · System stopped](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=839-6261) | `839:6261`, `839:6516`, `839:6769`, `839:7024` | Compared in four variants |
| [S27 · System unreachable](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=839-7278) | `839:7278`, `839:7532`, `839:7786`, `839:8040` | Compared in four variants |
| [S27 · System starting](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=839-8295) | `839:8295`, `839:8582`, `839:8866`, `839:9153` | Compared in four variants |
| [S27 · Settings · System](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=840-5975) | `840:5975`, `840:6607`, `840:7058`, `840:7552` | Compared in four variants |
| [S27 · First run · Where it runs](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=840-8004) | `840:8004`, `840:8220`, `840:8370`, `840:8586` | Interaction checked |
| [S27 · First run · Register the service](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=841-6413) | `841:6413`, `841:6628`, `841:6839`, `841:7054` | Interaction checked |
| [S27 · First run · Services starting](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=841-7266) | `841:7266`, `841:7506`, `841:7746`, `841:7986` | Interaction checked |
| [S27 · Sign in · Who is signing in](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=841-8227) | `841:8227`, `841:8338`, `841:8418`, `841:8529` | Compared in four variants |
| [S27 · Members](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=842-8175) | `842:8175`, `842:8947`, `842:9531`, `842:10165` | Compared in four variants |
| [S27 · Members · Invite](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=842-10750) | `842:10750`, `842:11414`, `842:12067`, `842:12730` | Compared in four variants |
| [S27 · Members · Detail](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=842-13384) | `842:13384`, `842:13823`, `842:14253`, `842:14692` | Compared in four variants |
| [S27 · Settings · System · Stop confirm](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=857-50833) | `857:50833`, `857:51016`, `857:51198`, `857:51380` | Compared in four variants |
| [S27 · Settings · System · Remove service](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=857-51562) | `857:51562`, `857:51774`, `857:51986`, `857:52197` | Compared in four variants |
| [S27 · Settings · System · Update](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=857-52409) | `857:52409`, `857:52614`, `857:52819`, `857:53023` | Compared in four variants |
| [S27 · Members · States](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=857-53228) | `857:53228`, `857:53566`, `857:53904`, `857:54241` | Compared in four variants |
| [S27 · Members · Last Owner](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=857-54579) | `857:54579`, `857:54786`, `857:54993`, `857:55199` | Compared in four variants |

## 13 · App level (S28)

Preview route or entry point: `app-level`. [Figma page](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=853-10781)

| Figma state | Variant node IDs | Review |
|---|---|---|
| [S28 · Workspaces](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=853-10790) | `853:10790`, `853:11868`, `853:12296`, `853:13016` | Compared in four variants |
| [S28 · Machines](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=853-13446) | `853:13446`, `853:13885`, `853:14320`, `853:14760` | Compared in four variants |
| [S28 · Usage](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=853-15197) | `853:15197`, `853:15599`, `853:15989`, `853:16392` | Compared in four variants |
| [S28 · Workspaces · Empty](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=860-4050) | `860:4050`, `860:4323`, `860:4595`, `860:4868` | Compared in four variants |
| [S28 · Workspaces · Pause](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=860-5141) | `860:5141`, `860:5325`, `860:5508`, `860:5692` | Compared in four variants |
| [S28 · Machines · Add](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=860-5876) | `860:5876`, `860:6092`, `860:6296`, `860:6511` | Compared in four variants |
| [S28 · Usage · Limit reached](https://www.figma.com/design/hSP2B27tqrvRslqODuVMeU/Diwan-Desktop-App?node-id=860-6716) | `860:6716`, `860:6886`, `860:7054`, `860:7224` | Compared in four variants |
