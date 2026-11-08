import { describe, expect, it } from "vitest";

import { InsecureServerUrlError, checkServerUrl } from "./transport.js";

describe("checkServerUrl", () => {
  it.each([
    "https://diwan.example.com",
    "https://diwan.example.com:8443/",
    "http://127.0.0.1:4310",
    "http://localhost:4310",
    "http://[::1]:4310",
    "http://100.101.102.103:4310",
    "http://100.64.0.1:4310",
    "http://[fd7a:115c:a1e0::1]:4310",
    "http://homelab.tail1234.ts.net:4310",
  ])("allows %s", (url) => {
    expect(checkServerUrl(url)).toBe(url.replace(/\/$/, ""));
  });

  it.each([
    "http://diwan.example.com",
    "http://192.168.1.10:4310",
    "http://100.128.0.1:4310",
    "http://homelab:4310",
    "http://ts.net.evil.example",
    "ftp://127.0.0.1",
    "not a url",
  ])("refuses %s", (url) => {
    expect(() => checkServerUrl(url)).toThrow(InsecureServerUrlError);
  });
});
