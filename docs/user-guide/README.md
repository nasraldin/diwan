# User guide

How to install the app, set it up and use it, on macOS, Windows and Linux. Every step shows what you will see. The app's own screenshots come from its end-to-end tests, so they match the version they were taken from ([how the guide stays current](#keeping-this-guide-true)).

## Command line

The standalone command is **`diwan`** on all three systems. Installing the desktop does not put the CLI on PATH. Once CLI packages are published, download the archive for your processor from [Releases](https://github.com/nasraldin/diwan/releases), verify its SHA-256 checksum against the release and extract it into a folder you control.

| System | Archive for this build | Check before adding to PATH | Check for an existing command |
| --- | --- | --- | --- |
| macOS | `diwan-<version>-darwin-<arch>.tar.gz` | `./diwan version` | `type -a diwan` |
| Linux | `diwan-<version>-linux-<arch>.tar.gz` | `./diwan version` | `type -a diwan` |
| Windows (PowerShell) | `diwan-<version>-windows-<arch>.zip` | `.\diwan.exe version` | `Get-Command diwan -All` |

Choose `amd64` for x64 or `arm64` for Arm64. Put the executable in a user-owned directory on PATH and reopen the terminal. If another program owns the name, use the full path until you resolve the conflict. On Linux, `diwan-desktop` launches the GUI.

The service has its own `diwan-node` namespace for files, credentials and local connections. Earlier beta users must follow the [clean installation procedure](update-and-uninstall.md#clean-installation-for-the-service-rename) before setup. For MCP clients use `diwan` as the command and `mcp` as the argument.

```sh
diwan --help
diwan version
diwan status
diwan doctor
```

In this build, `help`, `-h` and `--help` show all commands. `version`, `-v` and `--version` print the version alone. Exit codes are 0 for success, 1 for execution failure and 2 for invalid usage. A successful status check can report `not_installed`. The [service commands](../platform/node-service.md) manage a separate installation.

To connect another computer, open **Add a machine** on the server workspace. Run the one-time `diwan runner enroll` command it supplies on that computer. Keep the token private and request a fresh code if it expires. Do not paste it into issues or shared logs.

API commands and MCP connect to the installed node through its local socket or Windows named pipe. Use `--addr` to select a network server explicitly.

To run tasks, start the runner with `diwan runner start --authorize-run <absolute-path>` using a [local authorization program](../platform/node-service.md#local-runner-authorization) you control. Enrollment alone allows a connection. Each attempt requires local approval for the selected account and project folder.

### Build the CLI from source

Use the Go version pinned in `.go-version`. From the repository root, run `go -C node build -o ../dist/cli/diwan ./cmd/appnode`. On Windows, use `go -C node build -o ../dist/cli/diwan.exe ./cmd/appnode`. Add the resulting `dist/cli` directory to PATH.

## Install

Download from the repository's **Releases** page: each release lists a file for every system, with its SHA-256 checksum in `SHA256SUMS.txt`.

| Your computer | File | Guide |
|---|---|---|
| Mac with Apple silicon, macOS 13.5 or later | `…-macos-arm64.dmg` | [Install on macOS](install-macos.md) |
| Windows 11, x64 or Arm | `…-windows-x64-setup.exe` or `…-windows-arm64-setup.exe` | [Install on Windows](install-windows.md) |
| Linux, x64 or Arm (Ubuntu 22.04 or later, or another distribution with a desktop keyring) | `…-linux-x86_64.AppImage`, `…-linux-arm64.AppImage`, `…-linux-amd64.deb` or `…-linux-arm64.deb` | [Install on Linux](install-linux.md) |

Not sure which CPU you have? On Windows: Settings › System › About › System type. On Linux: run `uname -m` (`x86_64` is x64, `aarch64` is Arm).

The x64 Windows and Linux packages are built by the same pipeline as the others but not yet tested on x64 hardware; the release notes say so until they are.

## Use

1. [First run](first-run.md): where the app runs, your owner account, recovery codes, your first workspace.
2. [Everyday use](everyday-use.md): Home, runs, usage, signing in.
3. [Update and uninstall](update-and-uninstall.md).

## Keeping this guide true

`sources.json` maps each page to the code it describes. A pull request that changes that code updates the page or its screenshots in the same pull request, or says in its description why it does not (`User guide: not affected — <reason>`); `pnpm check:governance` enforces it ([docs/16 §2](../16-conventions.md#2-git)). App screenshots are refreshed with `node scripts/user-guide/copy-screenshots.mjs` after the e2e updates them.
