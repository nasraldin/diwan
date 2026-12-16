# Warm CI runners and desktop releases

This guide covers private GitHub repositories with trusted contributors and dedicated runner VMs. Use a separate desktop test account in each guest. CI and signing credentials belong to the project, while the VM names and bootstrap scripts can serve other repositories.

## Capacity and runner labels

| Guest | Host | Initial size | GitHub label |
| --- | --- | --- | --- |
| Debian 13.8 | Proxmox | 8 vCPU, 10 GiB RAM, 100 GiB disk | `ci-proxmox-linux` on four containers |
| Ubuntu 26.04.1 LTS x64 | Proxmox | 4 vCPU, 4 GiB RAM, 64 GiB disk | `ci-ubuntu-x64` |
| Fedora 45 x64 | Proxmox | 4 vCPU, 4 GiB RAM, 64 GiB disk | `ci-fedora-x64` |
| Ubuntu 26.04.1 LTS ARM64 | Apple silicon Mac, QEMU HVF | 3 vCPU, 5 GiB RAM | `linux-desktop` and `ARM64` |
| Windows 11 26H2 x64 | Proxmox | 6 vCPU, 6 GiB RAM, 100 GiB disk | `ci-proxmox-windows-x64` |
| Windows 11 26H2 ARM64 | Apple silicon Mac, QEMU HVF | 6 vCPU, 12 GiB RAM | `ci-windows-arm64` |
| macOS 27.2.1 ARM64 | Apple silicon Mac, Tart | 6 vCPU, 12 GiB RAM | `ci-macos-arm64` |

The OSV Scanner steps use a 5 GiB Go memory target to leave room for the runner and the Go toolchain during reachability analysis. A scan with the same source and configuration reported the same advisories and used about 1.8 GiB less peak resident memory with that target. Both vulnerability and licence checks retain their full repository scope.

Open repository **Settings → Actions → Runners** and keep fork workflows off any persistent runner. Point provisioning commands at the repository or an organisation runner group dedicated to repositories with the same trust level. Keep signing on a runner trusted for the release workflow.

Use the versions declared in `.nvmrc`, `.go-version`, and `packageManager` in `package.json`. Advance those pins with the matching vendor checksums and run the platform checks before installing the new toolchain on all guests.

## Debian workers

1. Create a minimal Debian 13 Proxmox guest called `ci-linux`. Enable QEMU Guest Agent, cloud-init, a serial console, DHCP or a reserved address, and autostart. Use the user's SSH public key and update the guest from Debian stable and security repositories.
2. Install Docker Engine and the `qemu-guest-agent` package. On the Proxmox host, confirm `qm guest cmd VMID ping` succeeds.
3. Copy [the runner Dockerfile and scripts](../../.github/runners/proxmox) to `/opt/ci-runner`. From that directory, build the image with `sudo docker build --pull -t ci-runner:amd64 .`.
4. Register from a workstation with GitHub administrator access. Set `CI_REPOSITORY` to `owner/repository` and `CI_LINUX_SSH` to the guest's SSH destination.

   ```bash
   gh api -X POST "repos/$CI_REPOSITORY/actions/runners/registration-token" --jq .token |
     ssh "$CI_LINUX_SSH" /opt/ci-runner/start.sh "https://github.com/$CI_REPOSITORY" ci-proxmox-linux
   ```

5. Extract an archive of the trusted repository revision into `/opt/ci-runner/seed-source`, then run `/opt/ci-runner/warm.sh`. It fills the shared Go and pnpm stores. Each runner keeps its own registration and checkout volume. Its Sonar cache stays under the runner's home, and the scanner remains in the tool cache. Warm each runner with a real scan, or copy the versioned scanner and analyzer cache into the runner's home with the runner user as owner and verify a scan.
6. Check the four registrations in GitHub and trigger a CI run. Rebuild the image after maintenance. Drain and replace containers one at a time with the same state and cache volumes. Check the old runner is offline before starting its replacement.

## Ubuntu and Fedora desktops

1. Download the [Ubuntu 26.04 cloud image](https://cloud-images.ubuntu.com/releases/26.04/release/) and the [Fedora 45 Cloud Base image](https://fedoraproject.org/cloud/download/). Verify each signed checksum list and the exact image SHA-256. Retain the versioned image filename and checksum.
2. Upload the matching [cloud-init desktop configuration](../../.github/runners/proxmox) to a Proxmox storage that supports snippets. Upload a dedicated SSH public key. The snippet installs a minimal GNOME session, QEMU Guest Agent, and a separate `ci` desktop account. Fedora installs its maintained OpenSSL 3 compatibility package for the GitHub runner.
3. Create a VM with the appropriate name and import the image. Substitute the VM ID and the Proxmox storage, bridge, image, and snippet names for your host.

   ```bash
   qm create "$VMID" --name "$VM_NAME" --ostype l26 --cpu host --cores 4 \
     --memory 4096 --balloon 0 --scsihw virtio-scsi-single \
     --net0 "virtio,bridge=$CI_BRIDGE,firewall=1" --serial0 socket --agent enabled=1 --onboot 1
   qm set "$VMID" --scsi0 "$DISK_STORE:0,import-from=$CLOUD_IMAGE,discard=on,iothread=1"
   qm disk resize "$VMID" scsi0 64G
   qm set "$VMID" --ide2 "$DISK_STORE:cloudinit" --boot order=scsi0 \
     --ciuser ci-admin --ipconfig0 ip=dhcp --sshkeys "$SSH_PUBLIC_KEY" --cicustom "vendor=$VENDOR_SNIPPET"
   qm start "$VMID"
   ```

4. Wait for `sudo cloud-init status --wait` and `qm guest cmd "$VMID" ping`. Run [the toolchain installer](../../.github/runners/proxmox/install-linux-desktop-tools.sh) and [desktop configuration](../../.github/runners/proxmox/configure-linux-desktop.sh) as root. The desktop configuration creates the test keyring before enabling automatic login. Reboot and use `loginctl list-sessions` to verify that `ci` has a seat0 graphical login.
5. Put [the registration script](../../.github/runners/proxmox/register-linux-desktop.sh) in `/home/ci` and [the user service](../../.github/runners/proxmox/ci-runner.service) in `/home/ci/.config/systemd/user`, owned by `ci`. From the workstation, pipe a fresh registration token to the script.

   ```bash
   gh api -X POST "repos/$CI_REPOSITORY/actions/runners/registration-token" --jq .token |
     ssh "$CI_DESKTOP_SSH" sudo -H -u ci /home/ci/register-linux-desktop.sh \
       "$CI_REPOSITORY" "$VM_NAME" "$RUNNER_LABEL"
   ```

6. Enable and start the service in the signed-in user's manager. Use the same runner account for package seeding, with `pnpm fetch --frozen-lockfile` and `go mod download` on a trusted checkout. Reboot once, confirm the graphical session and runner return, then run AppImage packaging and the Electron E2E suite.

   ```bash
   ci_uid=$(id -u ci)
   sudo -H -u ci env XDG_RUNTIME_DIR="/run/user/$ci_uid" \
     DBUS_SESSION_BUS_ADDRESS="unix:path=/run/user/$ci_uid/bus" \
     systemctl --user enable --now ci-runner.service
   ```

Run the built AppImage directly in the guest's graphical session. Packaging uses electron-builder's pinned static AppImage runtime on both x64 and ARM64. The desktop account needs access to `/dev/fuse` for the mount.

Fedora 45 starts oo7 by default. The desktop configuration selects GNOME Keyring for the dedicated `ci` account because it owns the provisioned test collection. After a fresh login, check that `busctl --user status org.freedesktop.secrets` identifies GNOME Keyring and that the default alias resolves to the test collection. Other users keep their desktop defaults.

The Linux desktop job checks its signed-in user's Secret Service before launching Electron. GNOME initially reports a collection as locked even when it can open with no password. The job asks Secret Service to open the provisioned collection and fails if the service requires an interactive prompt. It then uses the runner's real keyring adapter to write, read, replace and remove a disposable item. Run the same round trip with `APP_TEST_SECRET_SERVICE=1 go -C node test -count=1 -timeout 45s -run '^TestLinuxKeyringRoundTripInTheDesktopSession$' ./internal/runner/keystore` from the runner's graphical session after opening its keyring.

If Secret Service reports that its default collection object is missing, drain the runner and rerun the desktop configuration as root. It restores a missing test collection when the alias still names `Default_keyring`. Reboot the guest so GNOME loads the repaired collection, then rerun the desktop job.

For the Ubuntu ARM64 desktop on the Mac, follow the [QEMU runner setup](../../.github/runners/qemu/README.md) and use the prepared `ci-linux-desktop-base`. Its saved disk starts with fresh firmware settings so QEMU uses the cloud image's boot path. Verify that its next job reports Ubuntu 26.04.1 LTS.

## Windows guests

On both guests, configure Automatic Updates to download and schedule installation. Enable the policy that defers automatic restart while the console account is signed in. The registry equivalent for these dedicated local VMs is below. Drain the runner and reboot when Windows reports a pending restart, then confirm it returns online. [Windows Update restart policies](https://learn.microsoft.com/en-us/windows/deployment/update/waas-restart)

```powershell
$policy = 'HKLM:\SOFTWARE\Policies\Microsoft\Windows\WindowsUpdate\AU'
New-Item -Path $policy -Force | Out-Null
New-ItemProperty -Path $policy -Name AUOptions -PropertyType DWord -Value 4 -Force | Out-Null
New-ItemProperty -Path $policy -Name NoAutoRebootWithLoggedOnUsers -PropertyType DWord -Value 1 -Force | Out-Null
```

### Proxmox x64

1. Get [Microsoft's Windows 11 x64 ISO](https://www.microsoft.com/en-us/software-download/windows11) and the stable [VirtIO driver ISO](https://virtio-win.github.io/). Verify both downloads. Create `ci-windows-x64` with OVMF/EFI, TPM 2.0, a VirtIO NIC, and QEMU Guest Agent enabled. Install Windows 11 Pro and keep the firmware clock in UTC when the guest uses UTC.
2. Install the VirtIO serial driver from `vioserial/w11/amd64` and `guest-agent/qemu-ga-x86_64.msi`. Confirm QEMU-GA is automatic and `qm guest cmd "$VMID" ping` works. Complete Windows Update before running CI. A 25H2 install needs the latest cumulative update before Microsoft offers the [26H2 enablement update](https://support.microsoft.com/en-us/servicing/os/windows-11/2026/09/kb5121794-feature-update-to-windows-11-version-26h2).
3. Set up a dedicated console auto-login account. Install Git for Windows, the selected Node and Go versions, pnpm, and the x64 GitHub runner. Put the Node and Go binaries into the GitHub tool cache with their architecture-specific `.complete` markers. Register `ci-windows-x64` with the label `ci-proxmox-windows-x64`.
4. Start the GitHub runner in a Task Scheduler task at login using the interactive session of that account. Add Git for Windows, Node, Go, and the provisioned pnpm to the runner task's PATH. For example, install pnpm with the same Node version the task uses and put `C:\ci-tools\pnpm\node_modules\.bin` on that PATH.

   ```powershell
   npm.cmd install --prefix C:\ci-tools\pnpm pnpm@12.26.0 --no-audit --no-fund
   C:\ci-tools\pnpm\node_modules\.bin\pnpm.cmd --version
   ```

   Use the exact pnpm version in `package.json`. The CI and release workflows check this version before invoking the pnpm installer. They reuse the Windows store at `_work/.ci-pnpm-store` across jobs. Give the desktop fixture its test folder under `runner.temp` so the isolated PostgreSQL Windows service can inspect the ancestors of the data directory.
5. Drain the runner before applying updates or running [the optional consumer app cleanup](../../.github/runners/proxmox/trim-windows-desktop.ps1). Run cleanup with `-WhatIf` to review the allowlist. Keep the desktop, update service, antivirus, network drivers, and test runtimes installed.
6. After a feature update, wait for the console to finish first sign-in. The guest agent can respond while Windows is still applying updates and Task Scheduler is unavailable. In the guest, confirm that the runner task and `Runner.Listener` are running in the signed-in desktop session.

   ```powershell
   Get-Service Schedule
   Get-ScheduledTask -TaskName 'CI GitHub Actions Runner'
   Get-Process explorer,Runner.Listener | Select-Object ProcessName,SessionId
   ```

   Restore the runner's custom label and confirm GitHub shows it online before starting a validation job.

### QEMU ARM64 on the Mac

1. Use the [QEMU base image instructions](../../.github/runners/qemu/README.md) and a Microsoft 26H2 ARM64 ISO. Keep the VM on the Apple silicon Mac with HVF acceleration.
2. Run `RUNNER_REPO=owner/repository node .github/runners/qemu/warm-windows.mjs prepare`. It prepares the standalone guest, verifies tool downloads, and registers the interactive runner.
3. Install a user LaunchAgent that runs `node .github/runners/qemu/warm-windows.mjs serve` at login and keeps it alive. Put the runner scripts and their modules in a fixed operator directory. Use `launchctl print gui/$(id -u)/local.ci-runner.windows-arm64` to check the service.
4. Use SSH for guest management on this QEMU setup. The VirtIO stable media used here supplies the x86 and x64 Windows Guest Agent installers. Recheck the vendor's ARM64 support before enabling a Guest Agent channel.

## macOS ARM64 on the Mac

1. Use Apple silicon and the [Tart and Softnet setup](../../.github/runners/macos/README.md). Prepare a `ci-macos` guest from a verified macOS Golden Gate and Xcode image pinned by OCI digest. Keep the guest on Apple's current macOS security update and current Xcode release. If an existing OCI image cannot personalise a macOS upgrade because its recovery volume is missing, provision a new guest with `tart create --from-ipsw=latest --disk-size=100 ci-macos-current`. Complete Setup Assistant with a dedicated local account, install Xcode and the [Tart Guest Agent](https://github.com/cirruslabs/tart-guest-agent), then switch runners after the new guest passes a job.
2. Start the guest, then run [the macOS tool installer](../../.github/runners/macos/install-warm-tools.sh) through `tart exec -i ci-macos bash -s`. Confirm the macOS and Xcode versions. Tart provides the guest agent used by `tart exec`.
3. In the guest, register its Actions runner with the `ci-macos-arm64` label. Install a user LaunchAgent that runs [the warm runner launcher](../../.github/runners/macos/warm-runner.sh) and keeps it alive while the Mac user is logged in. Use Softnet to isolate the guest from the Mac and LAN.
4. Run two macOS jobs and check the tool cache on the repeat run. Drain before OS updates. Confirm signing data and temporary keychains are removed after release tests.

The [Electron test wrapper](../../scripts/e2e/macos-keychain.sh) runs in the dedicated guest for both desktop tests and coverage. A cancelled job can leave the guest without a default keychain or with a reference to a deleted test keychain. The next job ignores missing Diwan test keychains when saving the search list and default. Other lookup errors stop the job before it changes the guest.

```mermaid
flowchart LR
  Guest["Persistent macOS guest"] --> Save["Save search list and any default"]
  Save --> Temporary["Run Electron with a temporary keychain"]
  Temporary --> Restore["Restore saved settings and remove test keychain"]
```

## Launch the Mac guests at login

Save one property list per guest under `~/Library/LaunchAgents`. Use absolute paths and keep the scripts in a checkout or operator directory that remains available. This example starts the Tart guest. For Windows, use the label `local.ci-runner.windows-arm64` and replace the program arguments with the absolute Node path, the absolute path to `warm-windows.mjs`, and `serve`.

```xml
<?xml version="1.0" encoding="UTF-8"?>
<plist version="1.0">
<dict>
  <key>Label</key><string>local.ci-runner.macos-warm</string>
  <key>ProgramArguments</key>
  <array><string>/Users/ci/.ci-runners/warm/macos.sh</string></array>
  <key>RunAtLoad</key><true/>
  <key>KeepAlive</key><true/>
  <key>ThrottleInterval</key><integer>30</integer>
  <key>StandardOutPath</key><string>/Users/ci/Library/Logs/ci-macos-warm.log</string>
  <key>StandardErrorPath</key><string>/Users/ci/Library/Logs/ci-macos-warm.log</string>
</dict>
</plist>
```

Check the file with `plutil -lint` and load it with `launchctl bootstrap "gui/$(id -u)" "$PLIST"`. Check both the log and GitHub’s runner list. Windows keeps the QEMU guest up and starts its runner through a scheduled task in the interactive Windows login. The macOS launcher starts the runner through the Tart guest agent. Drain a runner before using `launchctl bootout`, and keep the host logged in and awake while it serves jobs.

## Recover persistent runners after a connection stall

Run the [runner watchdog](../../scripts/e2e/runner-watchdog.mjs) on a management host independent of the workers. It polls the GitHub runner inventory every minute. A registered runner must stay offline and idle for three minutes before the watchdog rechecks GitHub and tries its recovery command. Attempts for the same runner are at least 15 minutes apart. Missing registrations and failed API calls never trigger recovery. A runner can reconnect while recovery is underway. Each recovery command checks for a local worker immediately before signaling the listener, but a job assigned between that check and the signal can still be interrupted.

Run the watchdog under launchd or a systemd service using an operator-owned copy of the scripts and a private JSON config. Set `repo` to the GitHub repository and `runners` to an object keyed by exact runner name. Give a runner `null` for monitoring only or a command as an argument array with an absolute executable path. Registrations omitted from the config are observed without a recovery command. The service uses the existing `gh` login with permission to list the repository's runners. Use `node runner-watchdog.mjs CONFIG.json --once` from the service account to verify the inventory lookup without restarting a runner.

GitHub can retain a busy flag when a listener stops responding after accepting a job and before starting a worker. An operator can set `recoverOfflineBusy` to `["ci-macos"]` when that runner uses the guarded recovery command below. The watchdog still waits for a full offline interval and rechecks GitHub. The command itself checks for a worker in the guest before signaling the listener. Leave the option unset for commands that cannot make that local check.

On the Mac, the [recovery command](../../.github/runners/recover-mac-runner.mjs) supports `ci-windows-arm64`, `ci-macos`, and the three local `diwan-linux-arm64-runner` containers. Configure each one with `["/opt/homebrew/bin/node", "/absolute/path/recover-mac-runner.mjs", "RUNNER_NAME"]`. Check the command's access with `--check`. The Windows command uses the VM's pinned SSH host key. After host sleep, a guest clock that is behind can make GitHub reject a short-lived runner token. If the guest clock differs from the host by more than 30 seconds, the command resyncs through Windows Time and checks the clock again before restarting the interactive listener. The local container and macOS launchers already restart when their listener exits.

On the Proxmox management Mac, use the [Proxmox recovery command](../../.github/runners/recover-proxmox-runner.mjs) for `ci-linux-01` through `04`, `ci-ubuntu`, `ci-fedora`, and `ci-windows-x64`. It uses the existing `pve01-admin` SSH alias to reach the Debian containers and Windows through the guest agents. Ubuntu and Fedora use direct SSH with the existing management key and pinned host keys. Fedora's confined guest agent cannot reliably inspect processes in the desktop session. The management addresses and VM IDs in the script identify this installation. Verify the host identity and runner name before changing those mappings.

For passwordless operation under launchd, put `UseKeychain yes` under the Proxmox aliases in the Mac's SSH config. The passphrase stays in macOS Keychain. Verify with `/usr/bin/ssh -o BatchMode=yes -o IdentityAgent=none pve01-admin hostname` and run `node recover-proxmox-runner.mjs RUNNER_NAME --check` for each runner. This command checks the target and refuses when a worker is present. Add recovery commands to the private watchdog config only after those checks. The command signals the idle listener and lets Docker, systemd, or the Windows login task relaunch it.

To update an installed watchdog, put the new scripts in its operator directory and reload the watchdog service. Leave the runner services running. Verify that the watchdog log shows a fresh inventory and that the runner count matches the repository's persistent registrations. An offline entry without a recovery command is reported for manual follow-up.

Run the command from the management account that owns the VMs and containers. Set a recovery command only after confirming management access and the idle-worker guard. Keep intentionally drained runners in monitoring mode during maintenance. Check the supervisor log for an online transition after recovery. On a dedicated Mac kept on AC, prefix the watchdog command with `/usr/bin/caffeinate -i -s` to keep the host awake while leaving display sleep enabled. A logged-out user, explicit shutdown, or lost network can still interrupt service. If a Tart guest using Softnet has no internet route while the Mac's default route is a VPN tunnel, restore a route Softnet can use and check egress from the guest before expecting the listener to reconnect.

## Beta and stable releases

A push to `main` runs the shared platform CI workflow. On Linux ARM64 and x64, a packaged smoke test opens the native AppImage and advances through the first onboarding screen. The full Electron E2E suite runs against the development build because it uses the Node inspector, which is disabled in release packages. Once the platform jobs and the Sonar quality gate on the same push revision pass, the release workflow builds the exact push revision and publishes a SemVer prerelease with every package, checksums, and SBOMs. Use the release workflow's `rehearsal` option on a branch to run the platform checks before rollout. Rehearsal produces no release.

Configure the Apple release secrets and the repository variables named in [the release workflow](../../.github/workflows/release.yml). Use an Apple Developer ID Application certificate and an App Store Connect key with the Developer role. Export the identity and private key as a password-protected PKCS#12 bundle and test that it imports into macOS Keychain. Use the certificate name without the Developer ID prefix in `CSC_NAME`. Set `APP_BUNDLE_ID` to the registered App ID. The release verifies the notarization ticket and Gatekeeper assessment on the app in the final disk image. Set the `RELEASE_REPOSITORY` variable to `owner/repository` after those are ready. To promote a stable release, run **Actions → release → Run workflow** on `main` with rehearsal off. Leave the tag empty for a new version or supply an existing stable tag to rebuild it. The current main revision must have passed its push CI before it can be promoted.

### Microsoft Store packages

Reserve the product in Partner Center as an MSIX app. Under **Product management → Product Identity**, copy **Package/Identity/Name**, **Package/Identity/Publisher** and **Package/Properties/PublisherDisplayName** into the Actions variables `WINDOWS_STORE_IDENTITY_NAME`, `WINDOWS_STORE_PUBLISHER` and `WINDOWS_STORE_PUBLISHER_DISPLAY_NAME`, respectively. The app identifier inside these packages is `com.nasraldin.diwan`. The Store supplies its own package identity.

On **Actions → release → Run workflow**, select the source revision and enter a Store package version such as `1.0.0` in **store_version**. The Store reserves the fourth field. Each new Store submission needs a higher version. Download the x64 and ARM64 packages from the `windows-store-packages` artifact. Upload both to the Partner Center submission draft and run certification. Microsoft signs the packages that pass certification for Store distribution. GitHub Releases continues to distribute the separate NSIS installers.

## Measuring and maintaining CI

Measure from job assignment to completion and record queue time separately. The warm target is 4–5 minutes per job. Compare the cache hits, setup, build, E2E and upload times. The desktop guests disable GNOME LocalSearch so it does not index the CI checkout and dependency store. The workspace, Go, and schema checks run on separate workers, and the `verify` check requires all three to pass.

Debian and Ubuntu use their unattended security updates and Fedora uses the DNF automatic security timer. Reboot during a drained maintenance window. Refresh the Ubuntu ARM64 QEMU image off to the side before switching the launcher to it. Refresh stable OS packages, reboot if required, and check that the proper guest agent, desktop session, and Actions runner return. Track changes to the images and tool pins in version control. When one tool or dependency version changes, keep the existing content-addressed stores and fetch the missing version.

The Proxmox x64 Ubuntu and Fedora validation runs both built an AppImage and passed all 32 Electron tests. The native Linux E2E portions took 169 seconds and 180 seconds respectively. The first GitHub rehearsal measured 4m51s on Ubuntu and 5m11s on Fedora for checkout, build, packaging, tests, and artifact upload. A repeat run with GNOME LocalSearch disabled passed all 32 on both guests in 155 seconds and 164 seconds respectively.

On PR #131, the fastest warm Proxmox runs reduced Verify from 9m10s on Lima to 6m52s and the SonarQube job from 4m45s to 3m11s. A later complete Verify run took 8m57s. The Go race suite dominates Verify when that lane runs. On Windows, dependency linking took 2m56s even with Node, Go and pnpm already present. Native E2E and ARM64 Windows packaging can still exceed the per-job target. [Verify run](https://github.com/nasraldin/diwan/actions/runs/45914888076/job/140231794788) · [SonarQube run](https://github.com/nasraldin/diwan/actions/runs/45914888104/job/140231619494)

Both Windows guests passed all 32 Electron tests on the same PR revision. Proxmox x64 took 14m24s end to end, including 6m49s for Electron. The Mac-hosted ARM64 job also packaged both installer architectures and took 17m44s, including 6m30s for Electron. [Windows x64 run](https://github.com/nasraldin/diwan/actions/runs/45917327052/job/140239694046) · [Windows ARM64 run](https://github.com/nasraldin/diwan/actions/runs/45917327052/job/140239694045)
