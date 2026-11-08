import { describe, expect, it } from "vitest";

import { testLogger } from "../test/database.js";
import { LoopbackOnlyError, REMOTE_ACCESS_NEEDS_AUTH } from "./config.js";
import { startServer } from "./server.js";

// Nothing listens here: a refusal must come before any connection attempt.
const UNREACHABLE = "postgres://diwan@127.0.0.1:1/diwan";

describe("startServer loopback-only rule (until owner auth, DIW-106)", () => {
  it.each(["0.0.0.0", "::", "100.64.0.7", "diwan.tail.ts.net"])(
    "refuses host %s before touching the database",
    async (host) => {
      const started = Date.now();
      const attempt = startServer({ databaseUrl: UNREACHABLE, host, port: 0, logger: testLogger });
      await expect(attempt).rejects.toBeInstanceOf(LoopbackOnlyError);
      await expect(attempt).rejects.toThrow(REMOTE_ACCESS_NEEDS_AUTH);
      // A connection attempt would take the 5 s connect timeout or fail with ECONNREFUSED instead.
      expect(Date.now() - started).toBeLessThan(500);
    },
  );
});
