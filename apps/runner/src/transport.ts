import { isIPv4, isIPv6 } from "node:net";

/** The server URL would send the runner channel over an open network in plain text. */
export class InsecureServerUrlError extends Error {
  constructor(url: string) {
    super(
      `${url} is plain http on a network Diwan cannot vouch for. Use https, or the server's Tailscale address or MagicDNS name (….ts.net), whose traffic WireGuard encrypts.`,
    );
    this.name = "InsecureServerUrlError";
  }
}

const ipv4 = (address: string): number[] => address.split(".").map(Number);

/** 100.64.0.0/10: the addresses Tailscale gives machines on a tailnet. */
function isTailscaleIPv4(address: string): boolean {
  const [a, b] = ipv4(address);
  return a === 100 && b !== undefined && b >= 64 && b <= 127;
}

function isLoopback(host: string): boolean {
  if (host === "localhost" || host.endsWith(".localhost")) return true;
  if (isIPv4(host)) return ipv4(host)[0] === 127;
  return host === "::1";
}

/**
 * Where the runner may reach its server (docs/14 §3c). The channel carries run events and
 * commands, and a challenge signature could be relayed by anyone in the middle, so it needs an
 * encrypted path: https/wss anywhere; plain http only to this machine (loopback, the embedded
 * control plane) or over Tailscale (100.64.0.0/10, fd7a:115c:a1e0::/48, `*.ts.net`), which
 * WireGuard encrypts end to end. Returns the URL without a trailing slash.
 */
export function checkServerUrl(raw: string): string {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new InsecureServerUrlError(raw);
  }
  const trimmed = url.toString().replace(/\/$/, "");
  if (url.protocol === "https:") return trimmed;
  if (url.protocol !== "http:") throw new InsecureServerUrlError(raw);
  const host = url.hostname.replace(/^\[|\]$/g, "").toLowerCase();
  if (isLoopback(host)) return trimmed;
  if (isIPv4(host) && isTailscaleIPv4(host)) return trimmed;
  if (isIPv6(host) && host.startsWith("fd7a:115c:a1e0:")) return trimmed;
  if (host.endsWith(".ts.net")) return trimmed;
  throw new InsecureServerUrlError(raw);
}
