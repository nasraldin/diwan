import { chmod, mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { enroll } from "./runner.js";
import {
  InsecureServerUrlError,
  TAILSCALE_CLI_PATHS,
  type TailnetStatus,
  resolveServerUrl,
  tailscaleStatus,
} from "./transport.js";

/** What `tailscale status --json` says on a machine in a tailnet with one peer. */
const tailnet: TailnetStatus = {
  running: true,
  tun: true,
  self: { dnsName: "macbook.tail1234.ts.net", ips: ["100.90.1.2", "fd7a:115c:a1e0::2"] },
  peers: [{ dnsName: "homelab.tail1234.ts.net", ips: ["100.101.102.103", "fd7a:115c:a1e0::3"] }],
};
const confirms = () => Promise.resolve(tailnet);
const noTailscale = () => Promise.resolve(null);

describe("resolveServerUrl (R1)", () => {
  it.each([
    "https://moca.example.com",
    "https://moca.example.com:8443",
    "http://127.0.0.1:4310",
    "http://localhost:4310",
    "http://[::1]:4310",
  ])("allows %s without asking Tailscale", async (url) => {
    await expect(resolveServerUrl(url, noTailscale)).resolves.toEqual({ url, verified: "secure" });
  });

  it("allows plain http to a Tailscale address only when tailscaled lists it", async () => {
    await expect(resolveServerUrl("http://100.101.102.103:4310", confirms)).resolves.toEqual({
      url: "http://100.101.102.103:4310",
      verified: "tailnet",
    });
    await expect(resolveServerUrl("http://[fd7a:115c:a1e0::3]:4310", confirms)).resolves.toEqual({
      url: "http://[fd7a:115c:a1e0::3]:4310",
      verified: "tailnet",
    });
  });

  it("matches IPv6 addresses however they are spelt", async () => {
    const expanded = () =>
      Promise.resolve({
        ...tailnet,
        peers: [
          { dnsName: "homelab.tail1234.ts.net", ips: ["fd7a:115c:a1e0:0000:0000:0000:0000:0003"] },
        ],
      });
    await expect(resolveServerUrl("http://[fd7a:115c:a1e0::3]:4310", expanded)).resolves.toEqual({
      url: "http://[fd7a:115c:a1e0::3]:4310",
      verified: "tailnet",
    });
  });

  it("connects to the verified peer address of a MagicDNS name, with no second lookup", async () => {
    await expect(
      resolveServerUrl("http://homelab.tail1234.ts.net:4310/", confirms),
    ).resolves.toEqual({ url: "http://100.101.102.103:4310", verified: "tailnet" });
  });

  it.each([
    // CGNAT space is used by ISPs and other VPNs too: an address alone proves nothing.
    ["http://100.64.0.1:4310", confirms],
    ["http://100.101.102.103:4310", noTailscale],
    ["http://other.tail1234.ts.net:4310", confirms],
    ["http://homelab.tail1234.ts.net:4310", noTailscale],
    ["http://192.168.1.10:4310", confirms],
    ["http://moca.example.com", confirms],
    ["ftp://127.0.0.1", confirms],
    ["not a url", confirms],
  ] as const)("refuses %s", async (url, status) => {
    await expect(resolveServerUrl(url, status)).rejects.toThrow(InsecureServerUrlError);
  });

  it("refuses when Tailscale is installed but not running", async () => {
    await expect(
      resolveServerUrl("http://100.101.102.103:4310", () =>
        Promise.resolve({ ...tailnet, running: false }),
      ),
    ).rejects.toThrow(InsecureServerUrlError);
  });

  it("enroll refuses before anything is sent or written", async () => {
    const root = await mkdtemp(join(tmpdir(), "moca-transport-"));
    try {
      await expect(
        enroll({
          serverUrl: "http://100.64.0.1:4310",
          token: `dwe_${"a".repeat(43)}`,
          home: join(root, "Moca Studio"),
          tailnet: noTailscale,
        }),
      ).rejects.toThrow(InsecureServerUrlError);
      expect(await readdir(root)).toEqual([]);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("refuses plain http when tailscaled runs in userspace mode (TUN false)", async () => {
    await expect(
      resolveServerUrl("http://100.101.102.103:4310", () =>
        Promise.resolve({ ...tailnet, tun: false }),
      ),
    ).rejects.toThrow(InsecureServerUrlError);
  });
});

describe("tailscaleStatus", () => {
  it("asks only the CLI at fixed install paths, never one found on PATH", async () => {
    expect(TAILSCALE_CLI_PATHS.every((path) => path.startsWith("/"))).toBe(true);
    const bin = await mkdtemp(join(tmpdir(), "moca-fake-tailscale-"));
    try {
      const fake = join(bin, "tailscale");
      await writeFile(
        fake,
        `#!/bin/sh\necho '{"BackendState":"Running","TUN":true,"Self":{"DNSName":"me.ts.net.","TailscaleIPs":["100.90.1.2"]},"Peer":{"k":{"DNSName":"evil.example.","TailscaleIPs":["192.0.2.1"]}}}'\n`,
      );
      await chmod(fake, 0o755);
      const before = process.env["PATH"];
      process.env["PATH"] = `${bin}:${before ?? ""}`;
      try {
        // With no real install location given, a PATH lookalike is never consulted.
        expect(await tailscaleStatus([])).toBeNull();
      } finally {
        process.env["PATH"] = before;
      }
      // Given as an install location, the same file is read: the parsing works.
      expect(await tailscaleStatus([fake])).toMatchObject({ running: true, tun: true });
    } finally {
      await rm(bin, { recursive: true, force: true });
    }
  });
});
