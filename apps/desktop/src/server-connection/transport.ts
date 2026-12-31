import { isIPv4, isIPv6 } from "node:net";

import { execFile } from "node:child_process";
import { promisify } from "node:util";

const runTailscale = promisify(execFile);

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
  /**
   * `TUN`: tailscaled routes the tailnet through the system (kernel or NetworkExtension). In
   * userspace mode (false) ordinary connections do not go through WireGuard, so it proves nothing.
   */
  tun: boolean;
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

/**
 * Where Tailscale installs its CLI (macOS app; Homebrew on Apple silicon and Intel; Linux
 * packages). Only these absolute paths are asked, never whatever `tailscale` is on PATH.
 */
export const TAILSCALE_CLI_PATHS: readonly string[] = [
  "/Applications/Tailscale.app/Contents/MacOS/Tailscale",
  "/opt/homebrew/bin/tailscale",
  "/usr/local/bin/tailscale",
  "/usr/bin/tailscale",
];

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
 * Asks the local tailscaled for the tailnet (`tailscale status --json`, through the CLI at one
 * of {@link TAILSCALE_CLI_PATHS}). Null when Tailscale is not installed or does not answer. Field names follow
 * `ipnstate.Status` / `PeerStatus` in Tailscale's source.
 */
export async function tailscaleStatus(
  paths: readonly string[] = TAILSCALE_CLI_PATHS,
): Promise<TailnetStatus | null> {
  for (const command of paths) {
    try {
      const { stdout } = await runTailscale(command, ["status", "--json"], {
        timeout: 5000,
        windowsHide: true,
        killSignal: "SIGKILL",
      });
      const status = JSON.parse(stdout) as {
        BackendState?: unknown;
        TUN?: unknown;
        Self?: unknown;
        Peer?: Record<string, unknown> | null;
      };
      return {
        running: status.BackendState === "Running",
        tun: status.TUN === true,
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

/** One spelling per address: IPv6 in its canonical compressed form (URL parsing gives it). */
const normalise = (ip: string): string => {
  const bare = ip.replace(/^\[|\]$/g, "");
  if (!isIPv6(bare)) return bare;
  try {
    return new URL(`http://[${bare}]/`).hostname.replace(/^\[|\]$/g, "").toLowerCase();
  } catch {
    return bare.toLowerCase();
  }
};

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
  if (!status.tun) {
    // Userspace networking: our connection would not go through WireGuard.
    throw new InsecureServerUrlError(
      raw,
      "it is plain http and Tailscale runs in userspace mode here, so the connection would not be encrypted.",
    );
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
