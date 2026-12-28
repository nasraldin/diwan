# Install on Linux

The desktop launcher is `diwan-desktop`. For terminal use, download the separate [CLI](README.md#command-line) archive ending in `-linux-amd64.tar.gz` or `-linux-arm64.tar.gz`.

For a beta, open the prerelease on the GitHub Releases page and choose the package for your architecture.

For x64 or Arm computers with a graphical desktop. The app keeps its secret key in your desktop's keyring (GNOME Keyring or KWallet), and will not run without one: it never stores the key in plain text.

There are two packages. Use the `.deb` on Ubuntu, Debian and their relatives; use the AppImage anywhere else.

## The .deb (Ubuntu, Debian)

1. **Download** `diwan-<version>-linux-amd64.deb` (x64) or `diwan-<version>-linux-arm64.deb` (Arm).
2. **Install it** in a terminal, from the folder you downloaded it to:

   ```bash
   sudo apt install ./<file>.deb
   ```

3. **Open Diwan** from your applications list. Look for the five-petal Bloom icon.

![The app's first window on Ubuntu 24.04](images/linux-first-window.png)

## The AppImage (any distribution)

1. **Download** `diwan-<version>-linux-x86_64.AppImage` (x64) or `diwan-<version>-linux-arm64.AppImage` (Arm).
2. **Make it executable and run it.**

   ```bash
   chmod +x <file>.AppImage
   ./<file>.AppImage
   ```

## The keyring

The first time, your desktop may ask you to create a keyring or unlock it: choose a password (or use your login password) and continue. If you cancel, the app stops and tells you to unlock your login keyring in **Passwords and Keys**; do that, then choose **Try again**.

To run agents on this computer, keep the keyring unlocked and install your distribution's `secret-tool` utility. On Ubuntu and Debian it comes from `libsecret-tools`.

If you choose to run Diwan on this computer, the app starts the node as a systemd service for your user. Keep an internet connection available for the first PostgreSQL download. You can quit the desktop app while the node continues working.

Continue with [First run](first-run.md).
