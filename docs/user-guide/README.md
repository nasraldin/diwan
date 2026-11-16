# User guide

How to install the app, set it up and use it, on macOS, Windows and Linux. Every step shows what you will see. The app's own screenshots come from its end-to-end tests, so they match the version they were taken from ([how the guide stays current](#keeping-this-guide-true)).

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
