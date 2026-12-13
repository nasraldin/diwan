# Windows and Linux CI runners (QEMU, one VM per job)

Jobs that need a Windows machine, or a Linux desktop session, run on the owner's Mac in [QEMU](https://www.qemu.org) guests, one fresh VM per job, the way the [macOS runner](../macos/README.md) uses Tart. The guests are the `pnpm e2e` images (`scripts/e2e`, DIW-891) with the GitHub Actions runner added:

| Guest | Labels (Apple silicon) | Jobs |
|---|---|---|
| Windows 11 Pro | `self-hosted`, `Windows`, `ARM64` | `desktop build (windows)` (DIW-888) |
| Ubuntu 26.04 LTS with GNOME | `self-hosted`, `ARM64`, `linux-desktop` | `desktop e2e (linux)` (DIW-889) |

The Linux guest has no `linux` label, so the jobs meant for the repository's Linux container runners never land on it.

For each job, [`ci-runner.mjs serve`](../../../scripts/e2e/ci-runner.mjs) asks GitHub for a one-job (JIT) runner, starts a copy-on-write clone of the runner base image, starts the runner inside with that config (passed on stdin over SSH), and deletes the clone when the runner exits. No job sees another job's files, and no runner credential outlives its job. Each VM gets 6 CPUs and 12 GB, and one waits for a job at a time per guest.

## Network: weaker than the macOS runner

QEMU's user networking is NAT: the guest reaches the internet, and also this Mac's `localhost` (as `10.0.2.2`) and the local network. Tart's Softnet blocks both; nothing equivalent exists for QEMU without root. What keeps this acceptable is who can run code here (below): only this repository's own branches. Do not run services on this Mac's `localhost` that a job must not reach while a runner is installed.

## Who can run code here

The same rules as the [macOS runner](../macos/README.md#who-can-run-code-here): the repository is private and refuses workflows from fork pull requests, and each job's `if:` allows same-repository pull requests only. **If the repository goes public**, take these runners off pull requests first.

## Requirements

- The `pnpm e2e` tools: QEMU (`brew install qemu`); for Windows also `wimlib` and `mtools`, and your Windows 11 ISO in `E2E_WINDOWS_ISO` (the README's [e2e section](../../../README.md#more-commands) has the details).
- Node.js from `.nvmrc` for repository commands and a supported Node.js installation at a stable path for the host LaunchAgent. The examples use Homebrew's `bin/node` symlink. The workflows still use the repository's pinned Node version inside each job. Install `gh` and sign in as a repository admin to register runners.
- Disk: about 30 GB for the Windows images, 10 GB for Ubuntu's, under `~/.desktop-e2e`.

## Set up (Windows)

```bash
# 1. The runner base image: the e2e Windows image (built first if missing: about 10 minutes) with
#    Git for Windows and the GitHub Actions runner, both pinned by SHA-256.
E2E_WINDOWS_ISO=~/Downloads/ISO/Windows11_Client_arm64_en-us_26300_9457.iso \
  node scripts/e2e/ci-runner.mjs prepare windows

# 2. The service, in your login session. It runs its own copy of scripts/e2e, so no checkout has
#    to stay in place.
rm -rf ~/.qemu-ci-runner && mkdir -p ~/.qemu-ci-runner
git archive HEAD scripts/e2e | tar -x -C ~/.qemu-ci-runner
sed -e "s|__GUEST__|windows|g" \
    -e "s|__NODE__|$(brew --prefix)/bin/node|" \
    -e "s|__SCRIPT__|$HOME/.qemu-ci-runner/scripts/e2e/ci-runner.mjs|" \
    -e "s|__LOG__|$HOME/Library/Logs/qemu-ci-runner-windows.log|" \
    -e "s|__REPO__|$(gh repo view --json nameWithOwner --jq .nameWithOwner)|" \
    .github/runners/qemu/qemu-runner.plist > ~/Library/LaunchAgents/local.ci-runner.qemu.windows.plist
launchctl bootstrap "gui/$(id -u)" ~/Library/LaunchAgents/local.ci-runner.qemu.windows.plist
```

The runner shows in GitHub under Settings → Actions → Runners as `ci-windows-job-<time>`, idle until a job arrives. For the Linux guest (`desktop e2e (linux)`), use `linux` in place of `windows` in both steps. It needs no ISO. Preparation installs the Go version from `.go-version` after verifying the archive checksum. The Linux runner adds that installation to each job’s `PATH`. Rebuild the base when the Go pin or the guest image recipe changes.

## Operate

- Log: `~/Library/Logs/qemu-ci-runner-<guest>.log`.
- If the registration disappears or stays offline and idle for three minutes, the service checks that no Actions worker is running in the guest and confirms the GitHub status again before replacing the clone. An unavailable GitHub lookup or a failed guest probe leaves the VM alone.
- Stop: `launchctl bootout "gui/$(id -u)/local.ci-runner.qemu.<guest>"`. The service deletes its VM and the idle runner's registration.
- New script version: repeat the `git archive` line and restart the service (bootout, then bootstrap).
- New runner or Git version: change the pins in `CI_GUESTS` (`scripts/e2e/ci-runner.mjs`), stop the service, run `prepare` again, start the service.
- The service runs only while the owner is logged in; a job waits in the queue otherwise.
