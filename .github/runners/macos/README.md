# macOS CI runner (Tart, one VM per job)

Two jobs need macOS: `tokens swift (macos)` ([`swift-tokens.yml`](../../workflows/swift-tokens.yml); the DesignTokens package uses SwiftUI) and `desktop e2e (macos)` ([`ci.yml`](../../workflows/ci.yml); the Electron app's end-to-end tests need a window server). They run on the owner's Mac, each job in a fresh [Tart](https://tart.run) VM:

1. [`job-runner.sh`](job-runner.sh) asks GitHub for a one-job (JIT) runner with the labels `self-hosted`, `macOS`, `ARM64`.
2. It clones the base VM, boots it headless, and starts the runner inside with that config (passed on stdin).
3. The runner takes one job and exits; the script deletes the clone and starts the next one.

No job sees another job's files, and no runner credential outlives its job. The VM runs on [Softnet](https://github.com/cirruslabs/softnet): it reaches the internet but not this Mac or the local network. The workflow refuses pull requests from forks, so only this repository's code runs here. One VM (6 CPUs, 12 GB, a 1920 × 1200 display in the owner's logged-in session) waits for a job at a time, so macOS jobs run one after another.

## Requirements

- Apple silicon Mac with [Tart](https://tart.run) 2.41 or later, `gh` and `jq` (Homebrew).
- `gh auth login` as a repository admin: registering a runner needs admin rights.
- Disk for the base image (about 80 GB).
- Softnet runs as root. Install a root-owned, setuid copy where only root can change it (never a sudo rule for Homebrew's copy: your user can replace that file). Repeat after each `brew upgrade softnet`:

  ```bash
  sudo install -o root -g wheel -m 4755 "$(readlink -f /opt/homebrew/bin/softnet)" /usr/local/bin/softnet
  ```

## Who can run code here

The repository is private, and its Actions setting refuses workflows from fork pull requests (`run_workflows_from_fork_pull_requests: false`). That setting, not the workflow file, keeps outside code off this Mac: a pull request can edit its own workflow. The job's `if:` (same-repository pull requests only) is a second layer. **If the repository goes public**, take this runner off pull requests first (or move to an organisation runner group limited to `main`'s workflow).

## Set up

```bash
# 1. The base VM: macOS + Xcode 27.1 (image pinned by digest) + the pinned GitHub Actions runner
#    (SHA-256 checked).
.github/runners/macos/prepare-base.sh

# 2. The service, in your login session (it starts now and at every login). It runs its own copy
#    of the script, so no checkout of the repository has to stay in place.
mkdir -p ~/.macos-ci-runner
cp .github/runners/macos/job-runner.sh ~/.macos-ci-runner/
sed -e "s|__SCRIPT__|$HOME/.macos-ci-runner/job-runner.sh|" \
    -e "s|__LOG__|$HOME/Library/Logs/macos-ci-runner.log|" \
    -e "s|__REPO__|$(gh repo view --json nameWithOwner --jq .nameWithOwner)|" \
    .github/runners/macos/macos-runner.plist > ~/Library/LaunchAgents/local.ci-runner.macos.plist
launchctl bootstrap "gui/$(id -u)" ~/Library/LaunchAgents/local.ci-runner.macos.plist
```

The runner shows in GitHub under Settings → Actions → Runners as `ci-macos-job-<time>`, idle until a job arrives.

## Operate

- Log: `~/Library/Logs/macos-ci-runner.log`.
- Stop: `launchctl bootout "gui/$(id -u)/local.ci-runner.macos"`. The script deletes its VM and the idle runner's registration.
- New script version: copy it to `~/.macos-ci-runner/` again and restart the service (bootout, then bootstrap).
- New Xcode image or runner version: change `IMAGE` (by digest), `RUNNER_VERSION` and `RUNNER_SHA256` in `prepare-base.sh` (the checksum is in the runner's release notes), stop the service, `tart delete macos-runner-base`, run `prepare-base.sh`, start the service.
- The service runs only while the owner is logged in; a job waits in the queue otherwise.
