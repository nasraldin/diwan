import { mkdtemp, mkdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import {
  CONTENT_SECURITY_POLICY,
  isAppPage,
  pageRequestAllowed,
  pageUrl,
  resolveAppFile as resolveIn,
  serveAppRequest as serveIn,
} from "./protocol.js";

const ROOT = "/App/dist/renderer";
const ORIGIN = "https://app.diwan.localhost";
const PAGE_URL = pageUrl(ORIGIN);
const resolveAppFile = (root: string, url: string) => resolveIn(root, url, ORIGIN);
const serveAppRequest = (root: string, request: Request) => serveIn(root, ORIGIN, request);

describe("resolveAppFile", () => {
  it("serves the page and its assets from the renderer folder", () => {
    expect(resolveAppFile(ROOT, PAGE_URL)).toEqual({
      path: `${ROOT}/index.html`,
      contentType: "text/html; charset=utf-8",
    });
    expect(resolveAppFile(ROOT, "https://app.diwan.localhost/")?.path).toBe(`${ROOT}/index.html`);
    expect(resolveAppFile(ROOT, "https://app.diwan.localhost/assets/index-1a2b.js")).toEqual({
      path: `${ROOT}/assets/index-1a2b.js`,
      contentType: "text/javascript; charset=utf-8",
    });
    expect(
      resolveAppFile(ROOT, "https://app.diwan.localhost/assets/geist.woff2")?.contentType,
    ).toBe("font/woff2");
  });

  it("keeps dot segments inside the folder (the URL parser removes them first)", () => {
    expect(
      resolveAppFile(ROOT, "https://app.diwan.localhost/%2e%2e/%2e%2e/etc/passwd.html")?.path,
    ).toBe(`${ROOT}/etc/passwd.html`);
  });

  it.each([
    ["a path that leaves the folder", "https://app.diwan.localhost/../../secret"],
    ["an encoded separator escape", "https://app.diwan.localhost/assets%2f..%2f..%2fx.js"],
    ["another host", "https://other.diwan.localhost/index.html"],
    ["the RP ID itself", "https://diwan.localhost/index.html"],
    ["plain http", "http://app.diwan.localhost/index.html"],
    ["another port", "https://app.diwan.localhost:8443/index.html"],
    ["a user name", "https://me@app.diwan.localhost/index.html"],
    ["another site", "https://example.com/index.html"],
    ["another scheme", "file:///App/dist/renderer/index.html"],
    ["a type the page never loads", "https://app.diwan.localhost/main.ts"],
    ["a NUL byte", "https://app.diwan.localhost/index.html%00.js"],
    ["broken percent-encoding", "https://app.diwan.localhost/%E0%A4%A"],
  ])("refuses %s", (_name, url) => {
    expect(resolveAppFile(ROOT, url)).toBeNull();
  });
});

describe("serveAppRequest", () => {
  it("answers with the file, its type and the CSP; 404 for anything else", async () => {
    const root = await mkdtemp(join(tmpdir(), "diwan-renderer-"));
    await mkdir(join(root, "assets"));
    await writeFile(join(root, "index.html"), "<!doctype html>");
    const ok = await serveAppRequest(root, new Request(PAGE_URL));
    expect(ok.status).toBe(200);
    expect(ok.headers.get("content-type")).toBe("text/html; charset=utf-8");
    expect(ok.headers.get("content-security-policy")).toBe(CONTENT_SECURITY_POLICY);
    expect(await ok.text()).toBe("<!doctype html>");
    const missing = await serveAppRequest(
      root,
      new Request("https://app.diwan.localhost/assets/nope.js"),
    );
    expect(missing.status).toBe(404);
    expect(missing.headers.get("content-security-policy")).toBe(CONTENT_SECURITY_POLICY);
    expect(
      (await serveAppRequest(root, new Request("https://app.diwan.localhost/assets.js"))).status,
    ).toBe(404);
    const post = await serveAppRequest(root, new Request(PAGE_URL, { method: "POST", body: "x" }));
    expect(post.status).toBe(405);
  });

  it("lets the page connect nowhere and run only its own scripts", () => {
    expect(CONTENT_SECURITY_POLICY).toContain("default-src 'none'");
    expect(CONTENT_SECURITY_POLICY).toContain("script-src 'self'");
    expect(CONTENT_SECURITY_POLICY).toContain("connect-src 'none'");
    expect(CONTENT_SECURITY_POLICY).not.toMatch(/script-src[^;]*unsafe/);
  });
});

describe("isAppPage", () => {
  it("is the page with any route, and nothing else", () => {
    expect(isAppPage(PAGE_URL, ORIGIN)).toBe(true);
    expect(isAppPage(`${PAGE_URL}#/runs/42`, ORIGIN)).toBe(true);
    expect(isAppPage("https://evil.example/index.html", ORIGIN)).toBe(false);
    expect(isAppPage("https://user@app.diwan.localhost/index.html", ORIGIN)).toBe(false);
    expect(isAppPage("https://app.diwan.localhost/index.html?x=1", ORIGIN)).toBe(false);
    expect(isAppPage("https://app.diwan.localhost/assets/index.html", ORIGIN)).toBe(false);
    expect(isAppPage("not a url", ORIGIN)).toBe(false);
  });
});

describe("pageRequestAllowed (S4)", () => {
  it("lets the page load only its own origin and data: images", () => {
    expect(pageRequestAllowed(`${ORIGIN}/assets/index.js`, ORIGIN)).toBe(true);
    expect(pageRequestAllowed("data:image/svg+xml,<svg/>", ORIGIN)).toBe(true);
  });

  it.each([
    ["the embedded API", "http://127.0.0.1:4310/v1/health"],
    ["the API's event stream", "ws://127.0.0.1:4310/v1/events/stream"],
    ["a secure WebSocket on the app's host", "wss://app.diwan.localhost/socket"],
    ["another site", "https://example.com/"],
    ["the RP ID's own host", "https://diwan.localhost/"],
    ["a file", "file:///etc/hosts"],
    ["a user name on the app's origin", "https://me@app.diwan.localhost/index.html"],
    ["not a URL", "::"],
  ])("refuses %s", (_name, url) => {
    expect(pageRequestAllowed(url, ORIGIN)).toBe(false);
  });
});
