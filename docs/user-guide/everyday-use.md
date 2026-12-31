# Everyday use

## Home

Recent failed runs appear under **Needs you**. If Diwan can’t load your runs, choose **Try again** in that section.

Home greets you and shows **Running now**: every run on your machines, live. The sidebar holds **Home**, **Board**, **Agents**, **Usage** and **Settings**; its button at the top folds it to icons.

In **Agents**, use the action next to a run to pause or resume it. If the action fails, stay on that run and try again from the same row.

On **Board** or in **Inbox**, press Tab to focus the title of an item and Enter to open it. Other actions, such as **Archive**, have their own buttons.

Press Escape to close a Board detail sheet and return to the card. If a run action fails, the sheet shows the error and lets you try again.

![Home with a run](images/home-running.jpg)

[عرض هذه الشاشة بالعربية](images/home-running-arabic.jpg)

## Runs

To use this computer with its local node, open **Start a run** and select **Choose a home folder and connect this machine**. Choose a folder for the runner’s identity and working data. Sign in to a supported agent CLI on this computer and configure a [local authorization program](../platform/node-service.md#local-runner-authorization) for its runner. Once the machine and account appear, choose the Git folder for your run. You can close Diwan while the run continues.

In a short window, scroll inside the **Start a run** dialog to reach the buttons.

**Start a run** on a folder on one of your machines. Its page follows it as it happens:

- the **timeline** of what the agent did, with tokens and cost;
- the **terminal**, the agent's own output, shown as text only;
- **files** it changed.

Open **Library** to find file changes from recent runs. Select a file entry to open the run that recorded it.

Use **Side Workspace** in the toolbar to see a run’s terminal output or changes alongside the current page. With a tab focused, use the arrow keys to switch tabs, or press Home or End to jump to the first or last tab. When you close and reopen the panel in the same window, your open tabs and selected tool are still there.

![A run's timeline](images/run-timeline.jpg)

[عرض هذه الشاشة بالعربية](images/run-timeline-arabic.jpg)

![A run's terminal](images/run-terminal.jpg)

[عرض هذه الشاشة بالعربية](images/run-terminal-arabic.jpg)

You can pause or stop a run while the machine is asking for local approval. If the machine cannot confirm an early stop, keep following the same run and check its status before starting another attempt.

Resume requests fresh approval. An attempt paused before checkout starts from the original prompt. After a recorded start or checkpoint, the successor continues on the same branch. If a branch already exists and the runner never reported a start or checkpoint, inspect the branch and preserve any work before resolving the conflict. Diwan refuses to take it over automatically.

When an agent’s account reaches its limit, the run pauses and shows when the limit resets.

![A run paused at its account's limit](images/run-paused-limit.jpg)

[عرض هذه الشاشة بالعربية](images/run-paused-limit-arabic.jpg)

## Usage

**Usage** shows today's tokens and cost, by account. When you change your time zone in Settings, the open Usage page updates to use it.

Use Tab to move between the period buttons and Space to select one. If a run resumes under the same task key, hover over either bar in the cost chart to see that run’s own cost.

![Usage](images/usage.jpg)

[عرض هذه الشاشة بالعربية](images/usage-arabic.jpg)

## Drafting a project

Open **New project** from the sidebar. Choose whether to start a new project, import a repository or use a folder on this machine. Enter the details, then check them in **Review & create**. **Create project** is unavailable until project setup is connected. Choose **Keep draft** when closing the wizard to reopen it at the same step while you stay in the workspace.

## Opening the Inbox

Choose the bell in the toolbar. **Needs you** shows runs that need your attention. **Updates** groups recent updates by task. Expand a group to see earlier items, or choose **Open** to see the run. If the connection drops, the Inbox keeps the items it has already received.

In the docked **Assistant**, press Enter to send or Shift+Enter to add a line. If your input method is composing text, Enter first confirms that text.

## Workspace and app navigation

Choose **System** in the workspace sidebar to open the app-level sidebar. Use it to switch among **Workspaces**, **System**, **Members**, **Machines**, **Usage** and **Settings**. Select a workspace to return to its sidebar. In the workspace chooser, use the arrow keys to move, Enter to select, and Escape to return to the chooser button.

Open **Settings** and search for a setting by name. Selecting a result opens its section and moves focus to the matching control when one is available.

## Trying desktop workflows

Choose **Workflow examples** on a desktop page, or search for the workflow in the command palette. The walkthroughs use example data and keep their edits in the current session. **Back to the app** returns to the corresponding live area.

- On **Board**, choose **Plan a feature**, **Specifications**, **Security**, or **Operations**. From a Run, use the terminal example to try its input and takeover states.
- Open the Assistant or Inbox workspace from the expand control in its toolbar panel. In the Inbox example, Tab into the selected panel, then use J or K to move between its actions. Escape closes delivery details. **Needs you** on Home also links to an approval example.
- In **Settings**, choose **Explore these settings** to open an example for the selected section. **Workspace settings page** opens the policy layout. Choose **Why does this mode apply?** to see the effective mode for the selected scope. The **Language** section links to **Languages & text**.
- In **Usage**, open **Activity**. Press Tab to enter the heatmap, which starts on the first available date. Use the arrow keys to move between dates, or press Home or End to reach the first or last available date on the same weekday. Choose **Table** to read the same data.
- From **Review & create** in the New project wizard, choose **Preview provisioning** to try progress, failure, and ready with the draft you entered. Close it to return to Review.
- In **System**, choose **Explore system controls** to open the current Processes, Resources, Licences, or Modules example. **Menu bar controls** opens the tray design in the app.

The command palette also opens **Design references** and the original **Desktop design previews** index. [Desktop frame audit](../design/desktop-frame-audit.md)

In **Onboarding explorations**, opening the location step focuses the selected option. Press 1 or 2 to select a location, or Escape to go back.

## Signing in

When your session ends, sign in with your password (or Touch ID on a Mac where you set it up). After too many wrong passwords the account locks for a while; your recovery codes still let you in.

![Sign in](images/sign-in.jpg)

[عرض هذه الشاشة بالعربية](images/sign-in-arabic.jpg)
