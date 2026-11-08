import { isIP } from "node:net";

/** Lower-cased host name of a `Host` header or URL host, brackets removed (`[::1]:4310` → `::1`). */
export function hostName(header: string): string {
  const value = header.trim().toLowerCase();
  if (value.startsWith("[")) return value.slice(1, value.indexOf("]"));
  // A bare IPv6 address (no port) has several colons.
  if (isIP(value) === 6) return value;
  return value.split(":")[0] ?? "";
}

/** `localhost`, any 127.0.0.0/8 address, `::1`, or an IPv4-mapped loopback (`::ffff:127.0.0.1`). */
export function isLoopback(name: string): boolean {
  if (name === "localhost" || name === "::1") return true;
  const v4 = name.startsWith("::ffff:") ? name.slice("::ffff:".length) : name;
  return isIP(v4) === 4 && v4.startsWith("127.");
}
