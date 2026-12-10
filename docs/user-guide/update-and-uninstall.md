# Update and uninstall

Beta and stable releases are listed separately. Choose the stable release when you want to move off a beta.

## Update

The app does not update itself yet. To update, download the new release and install it over the old one, as you installed it ([macOS](install-macos.md), [Windows](install-windows.md), [Linux](install-linux.md)). Your data, account and settings stay: they live in the data folder, not in the app.

If you created your owner account with **Quick Start** in an earlier development preview, open that preview and sign in. Choose **Settings › Security › Generate new codes** and save the codes before you update. Use one of those codes to sign in after updating.

After updating, look for Diwan’s five-petal Bloom icon in Applications on macOS, the Start menu on Windows, or the applications list on Linux with the Debian package.

On Windows, use the new installer over the existing Diwan install to keep its Installed apps entry. If you use Touch ID on a Mac, the replacement needs a [Developer ID signature from the same team and access to the existing Keychain group](../14-security-and-privacy.md#5-desktop-app-signing). You can also sign in with your password or a recovery code.

| System | Desktop preferences and session |
|---|---|
| macOS | `~/Library/Application Support/Diwan` |
| Windows | `%APPDATA%\Diwan` |
| Linux | `$XDG_CONFIG_HOME/Diwan` (usually `~/.config/Diwan`) |

## Uninstall

- **macOS:** quit the app, then drag it from Applications to the Bin.
- **Windows:** Settings › Apps › Installed apps, find the app, **Uninstall**.
- **Linux:** for the `.deb`, `sudo apt remove <package>`; for the AppImage, delete the file.

Removing the desktop app keeps the local node and its database. To remove the node service as well, run its `appnode uninstall` command before removing the app. Use administrator approval on Windows. The command keeps your node data for a later installation. The runner home you chose and the desktop preferences listed above are stored separately. On macOS and Linux the app's secret key is also kept in your keychain or keyring; you can delete its entry there.
