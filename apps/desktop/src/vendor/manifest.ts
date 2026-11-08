/**
 * Third-party programs the desktop app ships (docs/13 §5): a fresh Mac has neither Node.js nor
 * Temporal, and nothing is downloaded at run time. Each archive is pinned by the SHA-256 the
 * project publishes next to it (Temporal's `checksums.txt` on the GitHub release, Node.js's
 * `SHASUMS256.txt`), and is verified before anything is extracted or run. To upgrade, change the
 * version, URLs and checksums together, from the upstream checksum files.
 */

export const VENDOR_PLATFORMS = ["darwin-arm64", "darwin-x64", "linux-x64", "linux-arm64"] as const;
export type VendorPlatform = (typeof VENDOR_PLATFORMS)[number];

export interface VendorArchive {
  url: string;
  /** SHA-256 of the archive, hex. */
  sha256: string;
  /** Path of the program inside the archive. */
  member: string;
}

export interface VendorTool {
  version: string;
  /** File name of the program once extracted. */
  binary: string;
  archives: Readonly<Record<VendorPlatform, VendorArchive>>;
}

const TEMPORAL_VERSION = "1.10.0";
const temporal = (platform: string, sha256: string): VendorArchive => ({
  url: `https://github.com/temporalio/cli/releases/download/v${TEMPORAL_VERSION}/temporal_cli_${TEMPORAL_VERSION}_${platform}.tar.gz`,
  sha256,
  member: "temporal",
});

/** Same version as `.nvmrc`, which a test checks. */
const NODE_VERSION = "26.13.0";
const node = (platform: string, sha256: string): VendorArchive => ({
  url: `https://nodejs.org/dist/v${NODE_VERSION}/node-v${NODE_VERSION}-${platform}.tar.gz`,
  sha256,
  member: `node-v${NODE_VERSION}-${platform}/bin/node`,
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
      ),
      "darwin-x64": temporal(
        "darwin_amd64",
        "150603ba135dc5f40f0a8f33b1a09732469692fae9a78e3024318e83f023136a",
      ),
      "linux-x64": temporal(
        "linux_amd64",
        "521f461f3d108902763bb71e85cd0fd382dc9357b59604ae03da6ae734d16890",
      ),
      "linux-arm64": temporal(
        "linux_arm64",
        "6e526d2f089bf5acead2129f1f63e303b848410d5d9d86b9255359dcea6eaaa8",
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
      ),
      "darwin-x64": node(
        "darwin-x64",
        "525c9b29bb0263d687de60a4cec0e2a6db876a8eb032369e5795eca71e7c358e",
      ),
      "linux-x64": node(
        "linux-x64",
        "5848553868b402d3fabb5b09270649977780a390f832155721025a08b5104455",
      ),
      "linux-arm64": node(
        "linux-arm64",
        "439e9c438acdf6a6ffe47418da709153d66c4bed812e30a473faacb107dd2791",
      ),
    },
  },
} as const satisfies Record<string, VendorTool>;

export type VendorToolName = keyof typeof VENDOR;
