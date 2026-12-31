# Update and uninstall

Beta and stable releases are listed separately. Choose the stable release when you want to move off a beta.

## Clean installation for the service rename

**This is a breaking release for earlier local installations, including beta.89.** The previous node used a different service registration, database folder and credential namespace. Installing the desktop over the old app does not transfer any of them. If you need the earlier account or projects in this build, stay on the earlier build. This release offers no import or automatic migration.

1. Finish or pause work and disconnect all clients. Use the earlier build’s service controls to stop the old runner and node. Verify they are stopped and disable automatic restart.
2. Keep the previous installer. Take an encrypted, offline backup of the stopped service folder, desktop preferences, runner home and project files. Back up the matching OS keychain or credential store separately. Verify an isolated restore with the previous build and an existing sign-in before proceeding.
3. Use the earlier build’s uninstaller to unregister its service without purging data. Keep the old data in the verified archive outside the active installation paths. The old service directory was `~/Library/Application Support/appnode` on macOS, `$XDG_DATA_HOME/appnode` (usually `~/.local/share/appnode`) on Linux and `%ProgramData%\appnode` on Windows. Uninstall the old desktop app, retire its desktop profile and use a fresh runner home. Windows uses a new desktop registration. Never point a new service at the old database or copy credentials into its namespace.
4. Install the new desktop ([macOS](install-macos.md), [Windows](install-windows.md), [Linux](install-linux.md)). Complete [first run](first-run.md) and create a new owner. Check `diwan status` on a second launch. It should report the same node ID and `diwan-node` data directory.

If `diwan status` reports `install_blocked`, stop. A missing or old configuration version also requires clean setup, even if the folder has the current name. A configuration newer than version 2 requires its matching program. Never change the version by hand. Inspect the previous service registration and retained files. The installer leaves them untouched. If setup was interrupted, verify the backup and resolve the remaining registration or file conflict before retrying. To recover the old installation, stop the new service, keep its data separate and restore the previous build with its own matching backup and credentials. Do not run both services.

## Update within the current service generation

Updates are manual. Verify the release checksum, take a backup and follow the release-specific instructions. Desktop preferences and session state use the following locations.

| System | Desktop preferences and session |
|---|---|
| macOS | `~/Library/Application Support/Diwan` |
| Windows | `%APPDATA%\Diwan` |
| Linux | `$XDG_CONFIG_HOME/Diwan` (usually `~/.config/Diwan`) |

## Uninstall

- **macOS:** quit the app, then drag it from Applications to the Bin.
- **Windows:** Settings › Apps › Installed apps, find the app, **Uninstall**.
- **Linux:** for the `.deb`, `sudo apt remove <package>`; for the AppImage, delete the file.

Removing the desktop app keeps the local node and its database. To remove the node service as well, run its `diwan uninstall` command before removing the app. Use administrator approval on Windows. The command keeps your node data for a later installation. The runner home you chose and the desktop preferences listed above are stored separately. On macOS and Linux the app's secret key is also kept in your keychain or keyring; you can delete its entry there.

On macOS, wait for `diwan uninstall` to finish before reinstalling. If macOS cannot confirm removal of the service, the command reports an error and keeps its files. Resolve the reported error before continuing. Do not delete the service definition by hand.
