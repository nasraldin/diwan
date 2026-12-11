# macOS CI runners on Tart

Platform CI uses the persistent `ci-macos` [Tart](https://tart.run) guest for the SwiftUI token check, Electron end-to-end tests and macOS builds. The workflows require the custom `ci-macos-arm64` label. Follow the [warm runner setup](../../../docs/engineering/warm-ci-runners.md#macos-arm64-on-the-mac) to operate this guest.

After Verify passes, GitHub queues the macOS jobs until an online runner has that label. Compare the queued job's labels with the runner inventory. If the matching registration is offline while the VM is running, check HTTPS from inside the guest with `tart exec ci-macos /usr/bin/curl --head --connect-timeout 6 --max-time 10 https://github.com`. A working host connection does not establish that the Softnet guest can reach GitHub.

If HTTPS still times out, check the guest's default route and compare its subnet with the rules in `sudo /sbin/pfctl -a com.apple.internet-sharing/shared_v4 -s nat` on the Mac. Check `/usr/sbin/sysctl -n net.inet.ip.forwarding` while the guest is running. A matching NAT rule still needs IPv4 forwarding to move packets from the VM bridge to the Mac's uplink. If forwarding is disabled and macOS prevents restarting its Network Sharing service, schedule a host restart with the operator. After login, verify guest HTTPS, the exact GitHub runner registration and a completed macOS job.

## Disposable JIT runner

The one-job launcher registers runners with GitHub's built-in labels and serves workflows that select those labels.

1. [`job-runner.sh`](job-runner.sh) asks GitHub for a one-job (JIT) runner with the labels `self-hosted`, `macOS`, `ARM64`.
2. It clones the base VM, boots it headless, and starts the runner inside with that config (passed on stdin).
3. The runner takes one job and exits; the script deletes the clone and starts the next one.

Each job has its own files and short-lived runner credentials. [Softnet](https://github.com/cirruslabs/softnet) provides internet access and isolates the guest from the Mac and the local network. One VM (6 CPUs, 12 GB, a 1920 × 1200 display in the owner's logged-in session) waits for a job at a time.

## Requirements

- Apple silicon Mac with [Tart](https://tart.run) 2.41 or later, `gh` and `jq` (Homebrew).
- `gh auth login` as a repository admin: registering a runner needs admin rights.
- Disk for the base image (about 80 GB).
- Softnet runs as root. Install a root-owned, setuid copy where only root can change it (never a sudo rule for Homebrew's copy: your user can replace that file). Repeat after each `brew upgrade softnet`:

  ```bash
  sudo install -o root -g wheel -m 4755 "$(readlink -f /opt/homebrew/bin/softnet)" /usr/local/bin/softnet
  ```

## Who can run code here

On a private repository, configure Actions to refuse workflows from fork pull requests (`run_workflows_from_fork_pull_requests: false`). A pull request can edit its own workflow, so enforce repository-level restrictions on what may reach the runner. For a public repository, use a runner group restricted to trusted workflows or take the disposable runner off pull requests.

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
