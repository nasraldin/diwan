/**
 * Third-party programs the desktop app ships (docs/13 §5): a fresh Mac has neither Node.js nor
 * Temporal, and nothing is downloaded at run time. Each archive is pinned by the SHA-256 the
 * project publishes next to it (Temporal's `checksums.txt` on the GitHub release, Node.js's
 * `SHASUMS256.txt`), and is verified before anything is extracted or run. The extracted program is
 * pinned too (computed from the verified archive), so a stale or altered copy in `vendor/` is
 * refused. To upgrade, change the version, URLs and both checksums together.
 */

export const VENDOR_PLATFORMS = [
  "darwin-arm64",
  "darwin-x64",
  "linux-x64",
  "linux-arm64",
  "win32-x64",
  "win32-arm64",
] as const;
export type VendorPlatform = (typeof VENDOR_PLATFORMS)[number];

export interface VendorArchive {
  url: string;
  /** SHA-256 of the archive, hex. */
  sha256: string;
  /** Path of the program inside the archive. */
  member: string;
  /**
   * SHA-256 of the extracted program, hex: an already-fetched copy in `vendor/` is checked against
   * it before it is used or packaged, so a stale or altered one is refused.
   */
  programSha256: string;
}

export interface VendorTool {
  version: string;
  /** File name of the program once extracted (`.exe` is added on Windows). */
  binary: string;
  archives: Readonly<Record<VendorPlatform, VendorArchive>>;
}

const TEMPORAL_VERSION = "1.10.0";
const temporal = (platform: string, sha256: string, programSha256: string): VendorArchive => ({
  url: `https://github.com/temporalio/cli/releases/download/v${TEMPORAL_VERSION}/temporal_cli_${TEMPORAL_VERSION}_${platform}.tar.gz`,
  sha256,
  member: platform.startsWith("windows_") ? "temporal.exe" : "temporal",
  programSha256,
});

/** Same version as `.nvmrc`, which a test checks. */
const NODE_VERSION = "26.14.0";
const node = (platform: string, sha256: string, programSha256: string): VendorArchive => ({
  url: `https://nodejs.org/dist/v${NODE_VERSION}/node-v${NODE_VERSION}-${platform}.tar.gz`,
  sha256,
  member: `node-v${NODE_VERSION}-${platform}/bin/node`,
  programSha256,
});
/** Windows builds of Node.js come as a zip only, with `node.exe` at the top of the folder. */
const nodeWindows = (platform: string, sha256: string, programSha256: string): VendorArchive => ({
  url: `https://nodejs.org/dist/v${NODE_VERSION}/node-v${NODE_VERSION}-${platform}.zip`,
  sha256,
  member: `node-v${NODE_VERSION}-${platform}/node.exe`,
  programSha256,
});

export const VENDOR = {
  /** Temporal CLI: `temporal server start-dev` is the embedded workflow engine. */
  temporal: {
    version: TEMPORAL_VERSION,
    binary: "temporal",
    archives: {
      "darwin-arm64": temporal(
        "darwin_arm64",
        "40a76ef7d525e6195b083e4cd50b184cc3bb242fea7f8dda2b9a8698ecbb7379",
        "fdc1cc73e30a65369ae562fb7e109ea616f38b2d35721fe4645dbe21a4a910f1",
      ),
      "darwin-x64": temporal(
        "darwin_amd64",
        "150603ba135dc5f40f0a8f33b1a09732469692fae9a78e3024318e83f023136a",
        "98bf40409ae067d53b4b39a8eebc8d1e85237d60caad297fe11ecb15143770ab",
      ),
      "linux-x64": temporal(
        "linux_amd64",
        "521f461f3d108902763bb71e85cd0fd382dc9357b59604ae03da6ae734d16890",
        "6968c86c97d91d4b49e19c0c9b0842bfb5eb2d356f22b989006d1e09164eab5b",
      ),
      "linux-arm64": temporal(
        "linux_arm64",
        "6e526d2f089bf5acead2129f1f63e303b848410d5d9d86b9255359dcea6eaaa8",
        "1d08e4e0ec7ce5397681aefe14a4ee9b738a56ca974974bfaf5a18ea922c0bc5",
      ),
      "win32-x64": temporal(
        "windows_amd64",
        "08dc600ed4e6ed3ecd9ffc135ac8834c679a96275a5709acfa4034e1b42ad8db",
        "4cfd15f9753eb6aa47ca2af00467c087f4afc389c650b0b50a40982656057075",
      ),
      "win32-arm64": temporal(
        "windows_arm64",
        "a37f82cdc77d8eddddd1ce94cf1d200918b2b34fc4bbe9fdda2c37572cacf431",
        "a8752e3a1624de3db16aa2fb135bc045d7aa6549492b08ad5d4fc844395bd97f",
      ),
    },
  },
  /**
   * Node.js runs the API server: Electron's own runtime (BoringSSL) has no argon2, which owner
   * passwords need (docs/03 §2.1 Modes).
   */
  node: {
    version: NODE_VERSION,
    binary: "node",
    archives: {
      "darwin-arm64": node(
        "darwin-arm64",
        "1c65aaa7d4f1a86e3448f09c536ea45f6e23e2ef472390eee080e9a8deb9a1fe",
        "dd4bddbcbdb164dad81b35c610223711f43b3ff77c6c93115eb1dfa54aed1c13",
      ),
      "darwin-x64": node(
        "darwin-x64",
        "beb83702da2b17cef03a9b714ece776ccdc4cc424c21d6403e4f5d12d9a74ce8",
        "998e1b673a9e51a4184876add9f49150afb54104b4de9466a4d3ea4ad2c565f9",
      ),
      "linux-x64": node(
        "linux-x64",
        "a7fa9204c3f21869de0e3e6658ad8fbd119ade99de373d5791c3b72a7f34341c",
        "60d8c15fd5297c82b93afb606a1031a05abff9d2b7d00dc7db1a280198a774bb",
      ),
      "linux-arm64": node(
        "linux-arm64",
        "206121672327663b8b41d73a3a72bd412f4e5d336aad55cbdb3abe4af06787c7",
        "af8a513b7d886f8d673095537b603f7c0ab5084090daeaf5c554e95a0f6c211e",
      ),
      "win32-x64": nodeWindows(
        "win-x64",
        "3a86e25cddbf8d669289f91130c59ba6b0d4a0f4726a5a1d85f26ea50806920c",
        "14c768f33959dd5678c37be4d8c31784f6821dedd3b7fe49831858d6d1345623",
      ),
      "win32-arm64": nodeWindows(
        "win-arm64",
        "0ac064b041fe012ca8f95ee97f021f1d9538bb01b891d069a26a1874d1a17c20",
        "9293a4d810886722876081fb58cbc0eef998dbc680e49dbe05d7a38af5b909b3",
      ),
    },
  },
} as const satisfies Record<string, VendorTool>;

export type VendorToolName = keyof typeof VENDOR;
