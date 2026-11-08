import { isIPv4, isIPv6 } from "node:net";

import { runProgram } from "./program.js";

/** The server URL would send the runner channel (or the enrollment token) over an open network. */
export class InsecureServerUrlError extends Error {
  constructor(url: string, reason: string) {
    super(
      `${url} can’t be used: ${reason} Use https, or the server's Tailscale address or MagicDNS name while Tailscale is running on this machine.`,
    );
    this.name = "InsecureServerUrlError";
  }
}

/** What the local tailscaled says about the tailnet (from `tailscale status --json`). */
export interface TailnetStatus {
  /** BackendState is "Running". */
  running: boolean;
  self: { dnsName: string; ips: string[] };
  peers: { dnsName: string; ips: string[] }[];
}

/** How a server URL was accepted. */
export interface ResolvedServerUrl {
  /** The URL to connect to: for a MagicDNS name, the verified peer address instead. */
  url: string;
  /** `secure`: https or this machine. `tailnet`: plain http to a node tailscaled confirmed. */
  verified: "secure" | "tailnet";
}

const MAC_APP_CLI = "/Applications/Tailscale.app/Contents/MacOS/Tailscale";

const node = (value: unknown): { dnsName: string; ips: string[] } => {
  const entry = (value ?? {}) as { DNSName?: unknown; TailscaleIPs?: unknown };
  return {
    // DNSName is the FQDN with a trailing dot ("host.tailnet.ts.net.").
    dnsName:
      typeof entry.DNSName === "string" ? entry.DNSName.replace(/\.$/, "").toLowerCase() : "",
    ips: Array.isArray(entry.TailscaleIPs)
      ? entry.TailscaleIPs.filter((ip): ip is string => typeof ip === "string")
      : [],
  };
};

/**
 * Asks the local tailscaled for the tailnet (`tailscale status --json`, the CLI on PATH or the
 * macOS app's). Null when Tailscale is not installed or does not answer. Field names follow
 * `ipnstate.Status` / `PeerStatus` in Tailscale's source.
 */
export async function tailscaleStatus(): Promise<TailnetStatus | null> {
  for (const command of ["tailscale", MAC_APP_CLI]) {
    const result = await runProgram(command, ["status", "--json"], { timeoutMs: 5_000 });
    if (result.missing || result.code !== 0) continue;
    try {
      const status = JSON.parse(result.stdout) as {
        BackendState?: unknown;
        Self?: unknown;
        Peer?: Record<string, unknown> | null;
      };
      return {
        running: status.BackendState === "Running",
        self: node(status.Self),
        peers: Object.values(status.Peer ?? {}).map(node),
      };
    } catch {
      return null;
    }
  }
  return null;
}

function isLoopback(host: string): boolean {
  if (host === "localhost" || host.endsWith(".localhost")) return true;
  if (isIPv4(host)) return host.split(".")[0] === "127";
  return host === "::1";
}

const normalise = (ip: string): string => ip.toLowerCase();

/**
 * Where the runner may reach its server (docs/14 §3c, ADR-0015). The channel carries run events
 * and commands, and enrollment carries a one-time token, so the path must be encrypted:
 * - https anywhere;
 * - plain http to this machine (loopback: the embedded control plane);
 * - plain http to a Tailscale address or MagicDNS name **only when the local tailscaled is
 *   running and lists it as this node or a peer**: WireGuard then encrypts it end to end. An
 *   address in 100.64.0.0/10 or a `*.ts.net` spelling alone proves nothing (ISPs and other VPNs
 *   use that range too). A MagicDNS name is replaced by the peer's verified address, so the
 *   connection goes exactly where tailscaled said, with no second DNS lookup.
 * Everything else is refused. Returns the URL without a trailing slash.
 */
export async function resolveServerUrl(
  raw: string,
  tailnet: () => Promise<TailnetStatus | null> = tailscaleStatus,
): Promise<ResolvedServerUrl> {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new InsecureServerUrlError(raw, "it is not a URL.");
  }
  const trimmed = (value: URL) => value.toString().replace(/\/$/, "");
  if (url.protocol === "https:") return { url: trimmed(url), verified: "secure" };
  if (url.protocol !== "http:") {
    throw new InsecureServerUrlError(raw, "only https, or http over Tailscale, is allowed.");
  }
  const host = url.hostname.replace(/^\[|\]$/g, "").toLowerCase();
  if (isLoopback(host)) return { url: trimmed(url), verified: "secure" };

  const status = await tailnet();
  if (status?.running !== true) {
    throw new InsecureServerUrlError(raw, "it is plain http and Tailscale is not running here.");
  }
  const nodes = [status.self, ...status.peers];
  if (isIPv4(host) || isIPv6(host)) {
    if (nodes.some((entry) => entry.ips.map(normalise).includes(normalise(host)))) {
      return { url: trimmed(url), verified: "tailnet" };
    }
    throw new InsecureServerUrlError(
      raw,
      "it is plain http and that address is not in your tailnet.",
    );
  }
  const peer = nodes.find((entry) => entry.dnsName !== "" && entry.dnsName === host);
  const address = peer?.ips.find((ip) => isIPv4(ip)) ?? peer?.ips[0];
  if (address === undefined) {
    throw new InsecureServerUrlError(raw, "it is plain http and that name is not in your tailnet.");
  }
  url.hostname = isIPv6(address) ? `[${address}]` : address;
  return { url: trimmed(url), verified: "tailnet" };
}
