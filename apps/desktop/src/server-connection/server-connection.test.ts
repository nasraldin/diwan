import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { type IncomingMessage, type ServerResponse, createServer } from "node:http";
import { createServer as createHttpsServer } from "node:https";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";

import type { TailnetStatus } from "@diwan/runner/transport";
import { afterEach, describe, expect, it } from "vitest";

import {
  ServerConnectionError,
  type ServerConnectionErrorCode,
  checkServer,
  createOwner,
  serverUrl,
} from "./server-connection.js";

const run = promisify(execFile);
const closers: (() => Promise<void>)[] = [];
afterEach(async () => {
  await Promise.all(closers.splice(0).map((close) => close()));
});

type Handler = (request: IncomingMessage, response: ServerResponse) => void;

const json = (response: ServerResponse, status: number, body: unknown) => {
  response.writeHead(status, { "content-type": "application/json" });
  response.end(JSON.stringify(body));
};

/** A real HTTP server on 127.0.0.1 answering with `handler`. */
async function serve(handler: Handler): Promise<string> {
  const server = createServer(handler);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  closers.push(
    () =>
      new Promise((resolve) => {
        server.close(() => {
          resolve();
        });
        server.closeAllConnections();
      }),
  );
  return `http://127.0.0.1:${String((server.address() as AddressInfo).port)}`;
}

/** Answers like a Diwan server: health and auth status from the arguments. */
const diwanLike =
  (health: number, auth: { ownerExists: boolean; setupCodeRequired: boolean }): Handler =>
  (request, response) => {
    if (request.url === "/v1/health") {
      json(response, health, {
        status: health === 200 ? "ok" : "unavailable",
        database: health === 200 ? "up" : "down",
        version: "0.0.0",
      });
    } else if (request.url === "/v1/auth/status") {
      json(response, 200, auth);
    } else {
      json(response, 404, { code: "not_found", issues: [], retryAfterSeconds: null });
    }
  };

async function failure(promise: Promise<unknown>): Promise<ServerConnectionErrorCode> {
  try {
    await promise;
  } catch (error) {
    if (error instanceof ServerConnectionError) return error.code;
    throw error;
  }
  throw new Error("expected a ServerConnectionError");
}

const tailnet =
  (ips: string[], dnsName = "diwan.example-tailnet.ts.net") =>
  () =>
    Promise.resolve<TailnetStatus>({
      running: true,
      tun: true,
      self: { dnsName: "this-mac.example-tailnet.ts.net", ips: ["100.64.0.2"] },
      peers: [{ dnsName, ips }],
    });
const noTailscale = () => Promise.resolve(null);

describe("serverUrl (A2 transport rule, docs/14 §3c)", () => {
  it("accepts https anywhere and plain http to this machine", async () => {
    await expect(serverUrl("https://diwan.example-tailnet.ts.net/", noTailscale)).resolves.toBe(
      "https://diwan.example-tailnet.ts.net",
    );
    await expect(serverUrl("http://127.0.0.1:4310", noTailscale)).resolves.toBe(
      "http://127.0.0.1:4310",
    );
    await expect(serverUrl(" http://localhost:4310/ ", noTailscale)).resolves.toBe(
      "http://localhost:4310",
    );
  });

  it("accepts plain http only to a node the local tailscaled lists, by its verified address", async () => {
    await expect(
      serverUrl("http://100.101.102.103:4310", tailnet(["100.101.102.103"])),
    ).resolves.toBe("http://100.101.102.103:4310");
    await expect(
      serverUrl("http://diwan.example-tailnet.ts.net:4310", tailnet(["100.101.102.103"])),
    ).resolves.toBe("http://100.101.102.103:4310");
    expect(
      await failure(serverUrl("http://100.101.102.104:4310", tailnet(["100.101.102.103"]))),
    ).toBe("insecure_url");
    expect(await failure(serverUrl("http://100.101.102.103:4310", noTailscale))).toBe(
      "insecure_url",
    );
    expect(await failure(serverUrl("http://diwan.lan:4310", noTailscale))).toBe("insecure_url");
  });

  it("refuses what is not a server root", async () => {
    for (const input of [
      "diwan.example",
      "ftp://diwan.example",
      "https://owner:secret@diwan.example",
      "https://diwan.example/api",
      "https://diwan.example/?x=1",
      "https://diwan.example/#top",
    ]) {
      expect(await failure(serverUrl(input, noTailscale)), input).toBe("invalid_url");
    }
  });
});

describe("checkServer", () => {
  it("says create the owner, and whether the setup code is needed", async () => {
    const url = await serve(diwanLike(200, { ownerExists: false, setupCodeRequired: true }));
    await expect(checkServer(url, { tailnet: noTailscale })).resolves.toEqual({
      url,
      version: "0.0.0",
      next: "create_owner",
      setupCodeRequired: true,
    });
  });

  it("says sign in once an owner exists", async () => {
    const url = await serve(diwanLike(200, { ownerExists: true, setupCodeRequired: false }));
    await expect(checkServer(url, { tailnet: noTailscale })).resolves.toEqual({
      url,
      version: "0.0.0",
      next: "sign_in",
    });
  });

  it("asks the local tailscaled once per check, and sends to the verified address", async () => {
    let asked = 0;
    const counting = () => {
      asked += 1;
      return tailnet(["100.101.102.103"])();
    };
    const urls: string[] = [];
    const answering: typeof fetch = (input) => {
      const url = input instanceof Request ? input.url : input.toString();
      urls.push(url);
      const body = url.endsWith("/v1/health")
        ? { status: "ok", database: "up", version: "0.0.0" }
        : { ownerExists: true, setupCodeRequired: false };
      return Promise.resolve(Response.json(body));
    };
    await expect(
      checkServer("http://diwan.example-tailnet.ts.net:4310", {
        tailnet: counting,
        fetch: answering,
      }),
    ).resolves.toMatchObject({ url: "http://100.101.102.103:4310", next: "sign_in" });
    expect(asked).toBe(1);
    expect(urls).toEqual([
      "http://100.101.102.103:4310/v1/health",
      "http://100.101.102.103:4310/v1/auth/status",
    ]);
  });

  it("is not_ready while the server's database is down or not migrated", async () => {
    const url = await serve(diwanLike(503, { ownerExists: false, setupCodeRequired: true }));
    expect(await failure(checkServer(url, { tailnet: noTailscale }))).toBe("not_ready");
  });

  it("is forbidden when the server refuses the host name (DIWAN_ALLOWED_HOSTS)", async () => {
    const url = await serve((_request, response) => {
      json(response, 403, { code: "forbidden", issues: [], retryAfterSeconds: null });
    });
    expect(await failure(checkServer(url, { tailnet: noTailscale }))).toBe("forbidden");
  });

  it("is not_diwan for another program, a body off the contract, or a redirect", async () => {
    const html = await serve((_request, response) => {
      response.writeHead(200, { "content-type": "text/html" });
      response.end("<!doctype html><title>router</title>");
    });
    expect(await failure(checkServer(html, { tailnet: noTailscale }))).toBe("not_diwan");
    const offContract = await serve((_request, response) => {
      json(response, 200, { status: "ok" });
    });
    expect(await failure(checkServer(offContract, { tailnet: noTailscale }))).toBe("not_diwan");
    const redirect = await serve((_request, response) => {
      response.writeHead(302, { location: "http://example.com/v1/health" });
      response.end();
    });
    expect(await failure(checkServer(redirect, { tailnet: noTailscale }))).toBe("not_diwan");
  });

  it("is unreachable when nothing listens or the server does not answer in time", async () => {
    const closed = await serve(() => undefined);
    await closers.pop()?.();
    expect(await failure(checkServer(closed, { tailnet: noTailscale }))).toBe("unreachable");
    const silent = await serve(() => undefined);
    expect(await failure(checkServer(silent, { tailnet: noTailscale, timeoutMs: 300 }))).toBe(
      "unreachable",
    );
  });

  it("is unreachable when the server stalls after its headers", async () => {
    const url = await serve((_request, response) => {
      response.writeHead(200, { "content-type": "application/json" });
      response.write("{");
    });
    expect(await failure(checkServer(url, { tailnet: noTailscale, timeoutMs: 300 }))).toBe(
      "unreachable",
    );
  });

  it("is tls_failed for a certificate this machine does not trust", async () => {
    const dir = await mkdtemp(join(tmpdir(), "diwan-tls-"));
    closers.push(() => rm(dir, { recursive: true, force: true }));
    await run("openssl", [
      "req",
      "-x509",
      "-newkey",
      "ec",
      "-pkeyopt",
      "ec_paramgen_curve:prime256v1",
      "-nodes",
      "-days",
      "1",
      "-subj",
      "/CN=localhost",
      "-addext",
      "subjectAltName=DNS:localhost",
      "-keyout",
      join(dir, "key.pem"),
      "-out",
      join(dir, "cert.pem"),
    ]);
    const server = createHttpsServer(
      { key: await readFile(join(dir, "key.pem")), cert: await readFile(join(dir, "cert.pem")) },
      diwanLike(200, { ownerExists: false, setupCodeRequired: true }),
    );
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    closers.push(
      () =>
        new Promise((resolve) =>
          server.close(() => {
            resolve();
          }),
        ),
    );
    const url = `https://localhost:${String((server.address() as AddressInfo).port)}`;
    expect(await failure(checkServer(url, { tailnet: noTailscale }))).toBe("tls_failed");
  });
});

describe("createOwner", () => {
  it("never sends the password or setup code to a URL the transport rule refuses", async () => {
    const calls: string[] = [];
    const recording: typeof fetch = (input) => {
      calls.push(input instanceof Request ? input.url : input.toString());
      return Promise.reject(new Error("must not be called"));
    };
    expect(
      await failure(
        createOwner(
          "http://diwan.lan:4310",
          {
            fullName: "Layla Haddad",
            preferredName: "Layla",
            email: "layla@example.com",
            timezone: "Asia/Dubai",
            password: "correct horse battery staple",
            device: { name: "Layla’s MacBook", platform: "macos", locale: "en" },
            credential: null,
            setupCode: "ABCD-EFGH-JKMN",
          },
          { fetch: recording, tailnet: noTailscale },
        ),
      ),
    ).toBe("insecure_url");
    expect(calls).toEqual([]);
  });

  it("returns the server's ApiError for a documented refusal", async () => {
    const url = await serve((_request, response) => {
      json(response, 403, { code: "setup_code_required", issues: [], retryAfterSeconds: null });
    });
    await expect(
      createOwner(url, {
        fullName: "Layla Haddad",
        preferredName: "Layla",
        email: "layla@example.com",
        timezone: "Asia/Dubai",
        password: "correct horse battery staple",
        device: { name: "Layla’s MacBook", platform: "macos", locale: "en" },
        credential: null,
      }),
    ).resolves.toEqual({
      ok: false,
      status: 403,
      error: { code: "setup_code_required", issues: [], retryAfterSeconds: null },
    });
  });
});
