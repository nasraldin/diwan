// The browser client: the page is served by the harness on one origin and calls the API
// through the fault-injecting proxy on another (CORS), then posts what it received.
import { createConnectTransport } from "@connectrpc/connect-web";

import { follow, type Result } from "../src/follow.ts";

const params = new URLSearchParams(location.search);
const api = params.get("api") ?? "";
const target = BigInt(params.get("target") ?? "0");
const client = params.get("client") ?? "browser";
const status = document.getElementById("status");
const sequences: number[] = [];
const result: Result = {
  client,
  sequences,
  stats: { connections: 0, caughtUps: 0, heartbeats: 0, silences: 0, maxGapMs: 0 },
  userAgent: navigator.userAgent,
};
try {
  result.stats = await follow(createConnectTransport({ baseUrl: api }), {
    after: 0n,
    watchdogMs: Number(params.get("watchdog") ?? "3000"),
    backoffMs: 100,
    onEvent: (event) => {
      sequences.push(Number(event.sequence));
      if (status && sequences.length % 100 === 0) status.textContent = String(sequences.length);
      return event.sequence < target;
    },
  });
} catch (error) {
  result.error = String(error);
}
await fetch("/results", { method: "POST", body: JSON.stringify(result) });
if (status) status.textContent = `done: ${String(sequences.length)} events`;
