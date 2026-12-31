# Install on macOS

For the [command line](README.md#command-line), choose the separate `-darwin-arm64.tar.gz` archive on Apple silicon or `-darwin-amd64.tar.gz` on Intel.

For a beta, open the prerelease on the GitHub Releases page and choose its macOS disk image.

For a Mac with Apple silicon (M1 or later) and macOS 13.5 or later. The app is signed with its developer's Apple Developer ID and notarised by Apple, so macOS checks it once and then opens it like any other app.

1. **Download** the `diwan-<version>-macos-arm64.dmg` file from the release.
2. **Open the disk image** (double-click it in Downloads). A window shows the app.
3. **Drag Diwan to Applications.**
4. **Eject the disk image** (the eject button next to it in Finder's sidebar), then delete the `.dmg` if you like.
5. **Open the app** from Applications or Launchpad. Look for the five-petal Bloom icon. The first time, macOS says it was downloaded from the internet and asks whether to open it: choose **Open**.

The app opens on its welcome screen. Choosing **On this Mac** installs or finds the local node. Keep your Mac connected to the internet during its first startup so the node can download PostgreSQL. Continue with [First run](first-run.md).

## If macOS says it cannot check the app

A notarised app normally opens after step 5. If macOS still blocks it (for example when the Mac cannot reach Apple to check the app), you can allow it yourself:

1. Try to open the app once, and close the message that appears.
2. Open **System Settings › Privacy & Security**.
3. Scroll down to **Security**: the app is named there with **Open Anyway**. Choose it.
4. Confirm with your password or Touch ID, then choose **Open**.

macOS remembers your choice; you do this only once per version.

*Screenshots of these two macOS screens are added with the first release, from a fresh Mac VM.*
