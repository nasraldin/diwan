import { describe, expect, it } from "vitest";

import { startTestServer } from "../test/server.js";

describe("startServer", () => {
  it("starts on 0.0.0.0", async () => {
    const server = await startTestServer({ host: "0.0.0.0" });
    try {
      const port = new URL(server.url).port;
      const response = await fetch(`http://127.0.0.1:${port}/v1/health`);
      expect(response.status).toBe(200);
    } finally {
      await server.stop();
    }
  });
});
