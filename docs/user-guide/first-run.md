# First run

The first time the app opens, it sets itself up with you in four steps, about two minutes in all. You can do it as a conversation or as a form (**Conversation** or **Step by step**, at the top), and in English or Arabic (**EN** or **عربي**); you can switch at any time and lose nothing. The pictures below show **Step by step**.

![Welcome](images/welcome.jpg)

The same screen in Arabic, right to left:

![Welcome, in Arabic](images/welcome-arabic.jpg)

## 1. Where it runs

![Where it runs](images/where-it-runs.jpg)

[عرض هذه الشاشة بالعربية](images/where-it-runs-arabic.jpg)

- **On this Mac** (recommended to start; the app says "Mac" on every system for now): everything runs on this computer, with no server and no Docker. You can move to a server later without losing anything. On Windows, approve the prompt to set up the local node service. See [Install on Windows](install-windows.md).
- **On my server**: the app connects to a server you run, reached over Tailscale, so agents keep working while this computer is closed. Enter the server's address; the app checks it and tells you whether an owner already exists there.

If you edit the server address while a check is running, check the new address before continuing.
In Conversation, a failed check leaves any new address you have started typing in the message field.

Choose one and **Continue**. In the Conversation layout, **I already have a server** takes you directly to the server address.

## 2. Your owner account

![Owner account](images/owner-account.jpg)

[عرض هذه الشاشة بالعربية](images/owner-account-arabic.jpg)

This is the only account, and it protects your approvals, settings and agents. Enter your name, what the app should call you, your email (for notifications and account recovery) and a password. The bar under the password shows its strength; a weak password, or one known from data breaches, is refused with the reason.

On a Mac you are then offered **Touch ID** for daily sign-in; your password still works as a backup. Choose **Set up Touch ID** or **Skip for now**. Other systems sign in with the password.

On the sign-in screen, press Escape to close the language menu and return to its button. Your selected sign-in method stays open.

![Touch ID offer (Mac)](images/passkey-offer.jpg)

[عرض هذه الشاشة بالعربية](images/passkey-offer-arabic.jpg)

Then **save your recovery codes**. If you lose this computer and forget your password, they are the only way back in, and each works once. Diwan asks you to confirm that you saved the codes before it creates your workspace. **Download .txt** or **Copy** them, keep them somewhere safe, tick the box and **Continue**.

![Recovery codes](images/recovery-codes.jpg)

[عرض هذه الشاشة بالعربية](images/recovery-codes-arabic.jpg)

## 3. About you

![About you](images/about-you.jpg)

[عرض هذه الشاشة بالعربية](images/about-you-arabic.jpg)

Your timezone (detected for you), your working days and hours (outside them only critical alerts reach you), and how much you want to hear: **Only what needs me**, **Balanced** or **Everything**. You can change these later.

To change the timezone, search by city, region or UTC offset. Search for UTC if you want to use UTC itself. Use the arrow keys to move through the suggestions, Enter to choose one, or Escape to close the list.

## 4. Your first workspace

![First workspace](images/first-workspace.jpg)

[عرض هذه الشاشة بالعربية](images/first-workspace-arabic.jpg)

Workspaces keep parts of your life apart, like Work and Home, each with its own projects, machines and rules. Name it, pick a colour and an icon, and choose how much freedom agents have:

- **Supervised**: agents ask before almost everything.
- **Balanced** (recommended): agents work and open change requests on their own, and ask before merging.
- **Autopilot**: the most freedom; merging to main and secrets stay locked.

**Create workspace**, and you are on Home.

![Home](images/home.jpg)

[عرض هذه الشاشة بالعربية](images/home-arabic.jpg)

Continue with [Everyday use](everyday-use.md).
