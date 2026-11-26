# Install on Linux

For a beta, open the prerelease on the GitHub Releases page and choose the package for your architecture.

For x64 or Arm computers with a graphical desktop. The app keeps its secret key in your desktop's keyring (GNOME Keyring or KWallet), and will not run without one: it never stores the key in plain text.

There are two packages. Use the `.deb` on Ubuntu, Debian and their relatives; use the AppImage anywhere else.

## The .deb (Ubuntu, Debian)

1. **Download** `…-linux-amd64.deb` (x64) or `…-linux-arm64.deb` (Arm).
2. **Install it** in a terminal, from the folder you downloaded it to:

   ```bash
   sudo apt install ./<file>.deb
   ```

3. **Open the app** from your applications list.

![The app's first window on Ubuntu 24.04](images/linux-first-window.png)

## The AppImage (any distribution)

1. **Download** `…-linux-x86_64.AppImage` (x64) or `…-linux-arm64.AppImage` (Arm).
2. **Ubuntu 22.04 and later need FUSE 2** for AppImages, once:

   ```bash
   sudo apt install libfuse2t64    # Ubuntu 24.04; on 22.04: libfuse2
   ```

3. **Make it executable and run it:**

   ```bash
   chmod +x <file>.AppImage
   ./<file>.AppImage
   ```

## The keyring

The first time, your desktop may ask you to create a keyring or unlock it: choose a password (or use your login password) and continue. If you cancel, the app stops and tells you to unlock your login keyring in **Passwords and Keys**; do that, then choose **Try again**.

If you choose to run Diwan on this computer, the app starts the node as a systemd service for your user. Keep an internet connection available for the first PostgreSQL download. You can quit the desktop app while the node continues working.

Continue with [First run](first-run.md).
