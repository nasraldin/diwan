// The Electron client: the stream runs in the main process (connect-node) and each event is
// passed to a sandboxed, context-isolated page with no Node.js, which checks the order and
// sends back what it received. This is how the desktop shell reaches the node (ADR-0029).
import { createConnectTransport } from "@connectrpc/connect-node";
import { app, BrowserWindow, ipcMain } from "electron";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { follow, type Result } from "../src/follow.ts";

const arg = (name: string) =>
  process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3) ?? "";
const api = arg("api");
const target = BigInt(arg("target") || "0");
const results = arg("results");
const here = path.dirname(fileURLToPath(import.meta.url));

async function main() {
  await app.whenReady();
  const window = new BrowserWindow({
    show: false,
    webPreferences: {
      preload: path.join(here, "preload.cjs"),
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
    },
  });
  const pageResult = new Promise<Result>((resolve) => {
    ipcMain.once("result", (_event, value: Result) => resolve(value));
  });
  await window.loadFile(path.join(here, "page.html"));
  let error: string | undefined;
  // Cleartext: HTTP/1.1. HTTPS: HTTP/2 with connection pings, which a stalled HTTP/2
  // connection needs to be noticed (it is otherwise reused for the next stream).
  const ca = arg("ca");
  const transport =
    ca && arg("http1") !== "1"
      ? createConnectTransport({
          baseUrl: api,
          httpVersion: "2",
          nodeOptions: { ca: readFileSync(ca) },
          pingIntervalMs: Number(arg("watchdog") || "3000") / 2,
          pingTimeoutMs: Number(arg("watchdog") || "3000") / 2,
          pingIdleConnection: true,
        })
      : createConnectTransport({
          baseUrl: api,
          httpVersion: "1.1",
          nodeOptions: ca ? { ca: readFileSync(ca) } : {},
        });
  const stats = await follow(transport, {
    after: 0n,
    watchdogMs: Number(arg("watchdog") || "3000"),
    backoffMs: 100,
    onEvent: (event) => {
      window.webContents.send("event", Number(event.sequence));
      return event.sequence < target;
    },
  }).catch((e: unknown) => {
    error = String(e);
    return undefined;
  });
  window.webContents.send("done");
  const result = await pageResult;
  if (stats) result.stats = stats;
  if (error) result.error = error;
  try {
    await fetch(results, { method: "POST", body: JSON.stringify(result) });
  } finally {
    app.quit();
  }
}

// Electron finishes loading the entry point before emitting its ready event.
// Let the module finish while main waits for that event.
void main().catch((error: unknown) => {
  console.error(error);
  app.exit(1);
});
