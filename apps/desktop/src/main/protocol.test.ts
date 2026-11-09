import { mkdtemp, mkdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import {
  CONTENT_SECURITY_POLICY,
  PAGE_URL,
  isAppPage,
  resolveAppFile,
  serveAppRequest,
} from "./protocol.js";

const ROOT = "/App/dist/renderer";

describe("resolveAppFile", () => {
  it("serves the page and its assets from the renderer folder", () => {
    expect(resolveAppFile(ROOT, PAGE_URL)).toEqual({
      path: `${ROOT}/index.html`,
      contentType: "text/html; charset=utf-8",
    });
    expect(resolveAppFile(ROOT, "diwan://app/")?.path).toBe(`${ROOT}/index.html`);
    expect(resolveAppFile(ROOT, "diwan://app/assets/index-1a2b.js")).toEqual({
      path: `${ROOT}/assets/index-1a2b.js`,
      contentType: "text/javascript; charset=utf-8",
    });
    expect(resolveAppFile(ROOT, "diwan://app/assets/geist.woff2")?.contentType).toBe("font/woff2");
  });

  it("keeps dot segments inside the folder (the URL parser removes them first)", () => {
    expect(resolveAppFile(ROOT, "diwan://app/%2e%2e/%2e%2e/etc/passwd.html")?.path).toBe(
      `${ROOT}/etc/passwd.html`,
    );
  });

  it.each([
    ["a path that leaves the folder", "diwan://app/../../secret"],
    ["an encoded separator escape", "diwan://app/assets%2f..%2f..%2fx.js"],
    ["another host", "diwan://other/index.html"],
    ["another scheme", "file:///App/dist/renderer/index.html"],
    ["a type the page never loads", "diwan://app/main.ts"],
    ["a NUL byte", "diwan://app/index.html%00.js"],
    ["broken percent-encoding", "diwan://app/%E0%A4%A"],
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
    const missing = await serveAppRequest(root, new Request("diwan://app/assets/nope.js"));
    expect(missing.status).toBe(404);
    expect(missing.headers.get("content-security-policy")).toBe(CONTENT_SECURITY_POLICY);
    expect((await serveAppRequest(root, new Request("diwan://app/assets.js"))).status).toBe(404);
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
    expect(isAppPage(PAGE_URL)).toBe(true);
    expect(isAppPage(`${PAGE_URL}#/runs/42`)).toBe(true);
    expect(isAppPage("diwan://app/index.html?x=1")).toBe(false);
    expect(isAppPage("diwan://app/assets/index.html")).toBe(false);
    expect(isAppPage("not a url")).toBe(false);
  });
});
