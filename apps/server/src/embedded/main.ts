#!/usr/bin/env node
import { runEmbedded } from "./run.js";

/**
 * Entry of the embedded server process (`@diwan/server/embedded`). The desktop app starts it
 * with an IPC channel and sends the options; see ./protocol.ts.
 */
runEmbedded({
  send: process.send === undefined ? undefined : (message) => process.send?.(message) ?? false,
  on: (event: "message" | "disconnect", listener: (message: unknown) => void) =>
    process.on(event, listener),
  once: (event, listener) => process.once(event, listener),
  exit: (code) => process.exit(code),
});
