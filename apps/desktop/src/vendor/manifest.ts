/**
 * Third-party programs the desktop app ships (docs/13 §5): a fresh Mac has neither Node.js nor
 * Temporal, and nothing is downloaded at run time. Each archive is pinned by the SHA-256 the
 * project publishes next to it (Temporal's `checksums.txt` on the GitHub release, Node.js's
 * `SHASUMS256.txt`), and is verified before anything is extracted or run. The extracted program is
 * pinned too (computed from the verified archive), so a stale or altered copy in `vendor/` is
 * refused. To upgrade, change the version, URLs and both checksums together.
 */

export const VENDOR_PLATFORMS = ["darwin-arm64", "darwin-x64", "linux-x64", "linux-arm64"] as const;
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
  /** File name of the program once extracted. */
  binary: string;
  archives: Readonly<Record<VendorPlatform, VendorArchive>>;
}

const TEMPORAL_VERSION = "1.10.0";
const temporal = (platform: string, sha256: string, programSha256: string): VendorArchive => ({
  url: `https://github.com/temporalio/cli/releases/download/v${TEMPORAL_VERSION}/temporal_cli_${TEMPORAL_VERSION}_${platform}.tar.gz`,
  sha256,
  member: "temporal",
  programSha256,
});

/** Same version as `.nvmrc`, which a test checks. */
const NODE_VERSION = "26.13.0";
const node = (platform: string, sha256: string, programSha256: string): VendorArchive => ({
  url: `https://nodejs.org/dist/v${NODE_VERSION}/node-v${NODE_VERSION}-${platform}.tar.gz`,
  sha256,
  member: `node-v${NODE_VERSION}-${platform}/bin/node`,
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
        "d38bd5e5a2ddce6bbb5ce45e46e208337da4d51fffe611e567fd32073d6439f6",
        "533bd644c5ae0e0ea3a80e433aad16b817447ccba1e1eea701875eac80cb75d4",
      ),
      "darwin-x64": node(
        "darwin-x64",
        "525c9b29bb0263d687de60a4cec0e2a6db876a8eb032369e5795eca71e7c358e",
        "d5891b4336441138426c7cb3920d3b140f4dde1c3dfb3d7152873941e65a3b05",
      ),
      "linux-x64": node(
        "linux-x64",
        "5848553868b402d3fabb5b09270649977780a390f832155721025a08b5104455",
        "0adde40d1b7dfa57c8bc83cbc319758c3ec6ebba21363bb2fa752ea6b267ad1b",
      ),
      "linux-arm64": node(
        "linux-arm64",
        "439e9c438acdf6a6ffe47418da709153d66c4bed812e30a473faacb107dd2791",
        "66f4a883c880ef336276e7730c01cbae2b92fb8e6a51f7371f920599cac824b7",
      ),
    },
  },
} as const satisfies Record<string, VendorTool>;

export type VendorToolName = keyof typeof VENDOR;
