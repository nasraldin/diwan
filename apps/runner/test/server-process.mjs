// Test-only: the Moca Studio server as its own process, so a test can kill it with SIGKILL like a crash.
// It starts the real server (startServer) and starts runs through its RunnerHub when the parent
// asks over IPC, the way workflows will.
import { startServer } from "@repo/server";
import { pino } from "pino";

const server = await startServer({
  databaseUrl: process.env.APP_E2E_DATABASE_URL,
  port: Number(process.env.APP_E2E_PORT),
  secretKey: Buffer.from(process.env.APP_E2E_SECRET_KEY, "base64"),
  logger: pino({ level: process.env.APP_TEST_LOG ?? "silent" }),
  runnerHub: { sweepIntervalMs: 200 },
});
process.on("message", (message) => {
  server.runners.hub.startRun(message.runnerId, message.spec).then(
    () => process.send({ id: message.id, ok: true }),
    (error) => process.send({ id: message.id, ok: false, error: String(error) }),
  );
});
process.send({ ready: server.url });
