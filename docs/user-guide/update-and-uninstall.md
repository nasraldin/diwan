# Update and uninstall

## Update

The app does not update itself yet. To update, download the new release and install it over the old one, as you installed it ([macOS](install-macos.md), [Windows](install-windows.md), [Linux](install-linux.md)). Your data, account and settings stay: they live in the data folder, not in the app.

| System | Data folder |
|---|---|
| macOS | `~/Library/Application Support/Moca Studio` |
| Windows | `%APPDATA%\Moca Studio` |
| Linux | `$XDG_CONFIG_HOME/Moca Studio` (usually `~/.config/Moca Studio`) |

## Uninstall

- **macOS:** quit the app, then drag it from Applications to the Bin.
- **Windows:** Settings › Apps › Installed apps, find the app, **Uninstall**.
- **Linux:** for the `.deb`, `sudo apt remove <package>`; for the AppImage, delete the file.

Uninstalling keeps the data folder, so a later install picks up where you left off. To remove everything, delete the data folder too. On macOS and Linux the app's secret key is also kept in your keychain or keyring; you can delete its entry there.
