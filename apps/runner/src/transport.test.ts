import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { enroll } from "./runner.js";
import { InsecureServerUrlError, type TailnetStatus, resolveServerUrl } from "./transport.js";

/** What `tailscale status --json` says on a machine in a tailnet with one peer. */
const tailnet: TailnetStatus = {
  running: true,
  self: { dnsName: "macbook.tail1234.ts.net", ips: ["100.90.1.2", "fd7a:115c:a1e0::2"] },
  peers: [{ dnsName: "homelab.tail1234.ts.net", ips: ["100.101.102.103", "fd7a:115c:a1e0::3"] }],
};
const confirms = () => Promise.resolve(tailnet);
const noTailscale = () => Promise.resolve(null);

describe("resolveServerUrl (R1)", () => {
  it.each([
    "https://diwan.example.com",
    "https://diwan.example.com:8443",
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
    ["http://diwan.example.com", confirms],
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
    const root = await mkdtemp(join(tmpdir(), "diwan-transport-"));
    try {
      await expect(
        enroll({
          serverUrl: "http://100.64.0.1:4310",
          token: `dwe_${"a".repeat(43)}`,
          home: join(root, "Diwan"),
          tailnet: noTailscale,
        }),
      ).rejects.toThrow(InsecureServerUrlError);
      expect(await readdir(root)).toEqual([]);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});
