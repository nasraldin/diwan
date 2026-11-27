# Install on Windows

For Windows 11 on an x64 PC or an Arm PC. The installer is per-user: it needs no administrator rights and installs only for you.

> **Windows, for now:** the app runs on Windows, but it cannot yet run everything on this PC by itself. When first run asks where it runs, choose **On my server** and point it at a server you run. Running on the PC itself comes with a later version.

1. **Download** `moca-<version>-windows-x64-setup.exe` (most PCs) or `moca-<version>-windows-arm64-setup.exe` (Arm PCs, such as Snapdragon laptops).
2. **Run the installer.** Windows SmartScreen may stop it, because the installer is not yet code-signed for Windows:
   1. Choose **More info**.
   2. Check that the file name is the one you downloaded, then choose **Run anyway**.
3. **The installer finishes by itself** and puts the app in your Start menu.
4. **Open Moca Studio** from the Start menu.

![The app's first window on Windows 11](images/windows-first-window.png)

Continue with [First run](first-run.md).

*Screenshots of the SmartScreen steps are added with the first release, from a fresh Windows VM.*

## Where your data lives

In your user profile, under `%APPDATA%`. Uninstalling the app keeps it; see [Update and uninstall](update-and-uninstall.md).
