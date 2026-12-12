import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { GENERIC_PRO_KEY, WINDOWS_USER, autounattend } from "./autounattend.mjs";
import { inDesktopSession, recipe } from "./guests.mjs";
import { powershellEncoded } from "./qemu.mjs";
import { OPENSSH, VC_REDIST, VIRTIO_WIN, WINDOWS_ISO, windowsImage } from "./windows.mjs";

describe("Windows image pins", () => {
  it("records each ISO and virtio-win by SHA-256, and names the image after its ISO", () => {
    for (const iso of Object.values(WINDOWS_ISO)) {
      assert.match(iso.sha256, /^[0-9a-f]{64}$/);
      assert.match(iso.name, /\.iso$/);
    }
    assert.match(VIRTIO_WIN.sha256, /^[0-9a-f]{64}$/);
    for (const { url, sha256 } of Object.values(VC_REDIST)) {
      // Microsoft's versioned URL carries the file's own SHA-256.
      assert.ok(url.includes(`/${sha256.toUpperCase()}/`));
    }
    for (const msi of Object.values(OPENSSH)) {
      assert.match(msi.sha256, /^[0-9a-f]{64}$/);
      assert.match(
        msi.url,
        /^https:\/\/github\.com\/PowerShell\/Win32-OpenSSH\/releases\/download\//,
      );
    }
    assert.match(VIRTIO_WIN.url, /^https:\/\/fedorapeople\.org\/.*virtio-win-0\.1\.302\.iso$/);
    assert.match(
      windowsImage("aarch64"),
      new RegExp(`^windows-11-aarch64-${WINDOWS_ISO.aarch64.sha256.slice(0, 8)}-r\\d+$`),
    );
  });
});

describe("autounattend", () => {
  const answers = autounattend({
    publicKey: "ssh-ed25519 AAAAkey e2e-guest\n",
    password: "p<w>&d",
  });

  it("installs Windows 11 Pro with the generic key, without TPM, Secure Boot or network checks", () => {
    assert.match(answers, /<Key>\/IMAGE\/NAME<\/Key><Value>Windows 11 Pro<\/Value>/);
    assert.ok(answers.includes(`<Key>${GENERIC_PRO_KEY}</Key>`));
    for (const check of [
      "BypassTPMCheck",
      "BypassSecureBootCheck",
      "BypassRAMCheck",
      "BypassNRO",
    ]) {
      assert.ok(answers.includes(check), check);
    }
    assert.ok(answers.includes('processorArchitecture="arm64"'));
    assert.ok(answers.includes("\\NetKVM\\w11\\ARM64"));
  });

  it("makes the local account log on by itself, with the password escaped for XML", () => {
    assert.ok(answers.includes(`<Name>${WINDOWS_USER}</Name><Group>Administrators</Group>`));
    assert.ok(answers.includes("<Value>p&lt;w&gt;&amp;d</Value>"));
    assert.ok(!answers.includes("p<w>&d"));
    assert.match(answers, /<AutoLogon><Enabled>true<\/Enabled>/);
  });

  it("enables OpenSSH Server with the image's key for administrators only, then shuts down", () => {
    assert.ok(answers.includes("OpenSSH.msi"));
    assert.ok(answers.includes("vc_redist.exe"));
    assert.ok(answers.indexOf("vc_redist.exe") < answers.indexOf("OpenSSH.msi"));
    assert.ok(
      answers.includes("msiexec.exe -Wait -ArgumentList &apos;/i&apos;") ||
        answers.includes("msiexec.exe -Wait -ArgumentList '/i'"),
    );
    assert.ok(answers.includes("ssh-ed25519 AAAAkey e2e-guest"));
    assert.ok(answers.includes("administrators_authorized_keys"));
    assert.ok(answers.includes("/inheritance:r"));
    assert.match(
      answers,
      /shutdown \/s \/t 10<\/CommandLine><\/SynchronousCommand><\/FirstLogonCommands>/,
    );
  });

  it("uses amd64 components and drivers for an x64 guest", () => {
    const x64 = autounattend({ publicKey: "k", password: "p", arch: "amd64" });
    assert.ok(x64.includes('processorArchitecture="amd64"'));
    assert.ok(!x64.includes('processorArchitecture="arm64"'));
    assert.ok(x64.includes("\\NetKVM\\w11\\amd64"));
  });

  it("takes the owner's key instead of the generic one when given", () => {
    const own = autounattend({
      publicKey: "k",
      password: "p",
      productKey: "AAAAA-BBBBB-CCCCC-DDDDD-EEEEE",
    });
    assert.ok(own.includes("<Key>AAAAA-BBBBB-CCCCC-DDDDD-EEEEE</Key>"));
    assert.ok(!own.includes(GENERIC_PRO_KEY));
  });
});

describe("Windows guest", () => {
  it("copies through cmd.exe's tar, and installs Node.js checked against SHASUMS256", () => {
    const windows = recipe("windows", "aarch64");
    assert.equal(windows.raw, true);
    assert.match(windows.unpack, /^cmd \/c ".*tar -x -f - -C %USERPROFILE%\\workspace"$/);
    const install = windows.installTools({ node: "26.13.0", pnpm: "12.18.0" });
    assert.ok(install.includes("node-v26.13.0-win-arm64.zip"));
    assert.ok(install.includes("Get-FileHash"));
    assert.ok(
      install.includes('Run npm install --global --prefix "$HOME\\.e2e-node" "pnpm@12.18.0"'),
    );
    assert.match(
      recipe("windows", "x86_64").installTools({ node: "1.2.3", pnpm: "4.5.6" }),
      /win-x64\.zip/,
    );
  });

  it("encodes PowerShell as UTF-16LE base64, stopping on errors", () => {
    const decoded = Buffer.from(powershellEncoded("whoami"), "base64").toString("utf16le");
    assert.equal(
      decoded,
      "$ErrorActionPreference = 'Stop'\n$ProgressPreference = 'SilentlyContinue'\nwhoami",
    );
  });
});

describe("Windows desktop session", () => {
  it("runs the tests in the logged-on session, not SSH's session 0, and returns their exit code", () => {
    const wrapped = inDesktopSession("Write-Output 'it ran'");
    // The script itself, kept literal (single-quoted here-string), runs from a scheduled task
    // in the interactive session of the account that logged on.
    assert.match(wrapped, /@'\r?\nWrite-Output 'it ran'/);
    assert.match(
      wrapped,
      /schtasks \/create \/tn [\w-]+ \/tr .* \/sc once \/st 00:00 \/it \/rl highest \/f/,
    );
    assert.match(wrapped, /schtasks \/run \/tn/);
    assert.match(wrapped, /exit \[int\]/);
    // The task's own variables are escaped (`$) so the outer script does not expand them.
    assert.ok(wrapped.includes("`$code = 1"));
    assert.ok(wrapped.includes("-Value `$code"));
    // The tests' run uses the wrapper.
    assert.ok(recipe("windows", "aarch64").runTests.includes("schtasks /run"));
  });
});
