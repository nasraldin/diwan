# Install on Windows

For the [command line](README.md#command-line), use the separate `-windows-amd64.zip` or `-windows-arm64.zip` archive and extract `diwan.exe`.

Use the matching installer for your processor. For a beta from GitHub, open the prerelease on the GitHub Releases page and choose the installer for your PC. Microsoft Store builds use a separate MSIX package.

For Windows 11 on an x64 PC or an Arm PC. You need administrator approval to install Diwan for this PC.

1. **Download** `diwan-<version>-windows-x64-setup.exe` (most PCs) or `diwan-<version>-windows-arm64-setup.exe` (Arm PCs, such as Snapdragon laptops).
2. **Run the installer.** Windows SmartScreen may stop it, because the installer is not yet code-signed for Windows:
   1. Choose **More info**.
   2. Check that the file name is the one you downloaded, then choose **Run anyway**.
3. **Approve the Windows installation prompt.** The installer finishes and puts Diwan in your Start menu with its five-petal Bloom icon.
4. **Open Diwan** from the Start menu.

![The app's first window on Windows 11](images/windows-first-window.png)

Continue with [First run](first-run.md).

*Screenshots of the SmartScreen steps are added with the first release, from a fresh Windows VM.*

## Where your data lives

Desktop preferences live under `%APPDATA%`. If you choose to run on this PC, Windows prompts you again to install the node service. From a standard account, enter administrator credentials at this prompt. The desktop and runner continue to use your standard account. It stores its data under `%ProgramData%\diwan-node\data`. Your runner uses your Windows account and the home folder you select. For removal options, see [Update and uninstall](update-and-uninstall.md).
