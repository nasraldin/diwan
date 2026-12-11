#!/usr/bin/env node
import { parseArgs } from "node:util";

import { ClaudeCodeAdapter } from "@diwan/adapters";
import { pino } from "pino";

import { DEFAULT_HOME } from "./home.js";
import { RunnerDaemon, enroll } from "./runner.js";
import { scanTools } from "./scan.js";

const USAGE = `Usage:
  diwan-runner enroll --server <url> --token <dwe_…> [--home <folder>] [--name <name>] [--key-store keychain|file]
  diwan-runner start [--home <folder>] [--max-concurrency <n>]
  diwan-runner scan [--json]

The Diwan folder is ${DEFAULT_HOME} unless --home or APP_HOME says otherwise.
--key-store file keeps the machine key in a private file instead of the OS keychain; use it only
on a headless server only you can sign in to.`;

interface CliValues {
  server?: string;
  token?: string;
  home?: string;
  name?: string;
  "key-store"?: string;
  "max-concurrency"?: string;
  json?: boolean;
  help?: boolean;
}

async function enrollCommand(values: CliValues, home: string): Promise<number> {
  if (values.server === undefined || values.token === undefined) {
    process.stderr.write(`${USAGE}\n`);
    return 1;
  }
  const keyStore = values["key-store"] ?? "keychain";
  if (keyStore !== "keychain" && keyStore !== "file") {
    process.stderr.write("--key-store must be keychain or file\n");
    return 1;
  }
  const { runner, home: folder } = await enroll({
    serverUrl: values.server,
    token: values.token,
    home,
    keyStore,
    ...(values.name === undefined ? {} : { name: values.name }),
  });
  process.stdout.write(`Enrolled ${runner.name} (${runner.id}). Diwan folder: ${folder.root}\n`);
  return 0;
}

async function startCommand(values: CliValues, home: string): Promise<number> {
  const maxConcurrency =
    values["max-concurrency"] === undefined ? undefined : Number(values["max-concurrency"]);
  if (maxConcurrency !== undefined && (!Number.isInteger(maxConcurrency) || maxConcurrency < 1)) {
    process.stderr.write("--max-concurrency must be a whole number of at least 1\n");
    return 1;
  }
  const daemon = await RunnerDaemon.start({
    home,
    logger: pino({ level: process.env["APP_LOG_LEVEL"] ?? "info" }),
    adapters: [new ClaudeCodeAdapter()],
    ...(maxConcurrency === undefined ? {} : { maxConcurrency }),
  });
  await new Promise<void>((resolve) => {
    const stop = () => {
      process.off("SIGINT", stop);
      process.off("SIGTERM", stop);
      void daemon.stop().then(resolve);
    };
    process.on("SIGINT", stop);
    process.on("SIGTERM", stop);
  });
  return 0;
}

async function scanCommand(values: CliValues): Promise<number> {
  const tools = await scanTools();
  if (values.json === true) {
    process.stdout.write(`${JSON.stringify(tools, null, 2)}\n`);
  } else {
    for (const tool of tools) {
      process.stdout.write(
        `${tool.name.padEnd(12)} ${(tool.version ?? "—").padEnd(12)} ${tool.status}\n`,
      );
    }
  }
  return 0;
}

/** The `diwan-runner` command (launchd/systemd run `diwan-runner start`). */
export async function main(argv: string[]): Promise<number> {
  const [command, ...rest] = argv;
  const { values } = parseArgs({
    args: rest,
    options: {
      server: { type: "string" },
      token: { type: "string" },
      home: { type: "string" },
      name: { type: "string" },
      "key-store": { type: "string" },
      "max-concurrency": { type: "string" },
      json: { type: "boolean" },
      help: { type: "boolean" },
    },
  });
  const home = values.home ?? process.env["APP_HOME"] ?? DEFAULT_HOME;
  if (values.help === true || command === "--help" || command === undefined) {
    process.stdout.write(`${USAGE}\n`);
    return command === undefined ? 1 : 0;
  }
  switch (command) {
    case "enroll":
      return enrollCommand(values, home);
    case "start":
      return startCommand(values, home);
    case "scan":
      return scanCommand(values);
    default:
      process.stderr.write(`${USAGE}\n`);
      return 1;
  }
}

if (import.meta.main) {
  try {
    process.exitCode = await main(process.argv.slice(2));
  } catch (error: unknown) {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    process.exitCode = 1;
  }
}
