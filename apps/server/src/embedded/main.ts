#!/usr/bin/env node
import { runEmbedded } from "./run.js";

/**
 * Entry of the embedded server process (`@diwan/server/embedded`). The desktop app starts it
 * with an IPC channel and sends the options; see ./protocol.ts.
 */
runEmbedded({
  // Only while the channel is open, and with a callback: a failed write then comes back here
  // instead of as an unhandled "error"; the "disconnect" that follows stops the server.
  send:
    process.send === undefined
      ? undefined
      : (message) =>
          process.connected && (process.send?.(message, undefined, {}, () => undefined) ?? false),
  on: (event: "message" | "disconnect" | "error", listener: (message: unknown) => void) =>
    process.on(event, listener),
  once: (event, listener) => process.once(event, listener),
  exit: (code) => process.exit(code),
});
