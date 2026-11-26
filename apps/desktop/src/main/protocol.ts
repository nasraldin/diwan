import { readFile } from "node:fs/promises";
import { extname, isAbsolute, relative, resolve, sep } from "node:path";

/**
 * The window's page is served by the main process at `https://app.<rpId>/` (docs/03 §2.7b),
 * never from `file://`, so packaging turns the `grantFileProtocolExtraPrivileges` fuse off: no
 * page, ours or one that got in, gets the privileges Chromium gives `file://`. The origin is
 * https under the WebAuthn RP ID because Chromium runs passkeys only there
 * (src/main/relying-party.ts). The window has its own session partition whose `https` handler
 * answers only this origin from the renderer folder; every other request is refused, and the
 * page reaches nothing else (its API goes through the preload bridge). Only files under the
 * renderer folder are served; anything else is a 404.
 */

/** The window's session partition: the `https` handler lives only there. */
export const APP_PARTITION = "persist:studio-app";

/** The one page the window loads, and the only page the IPC bridge answers. */
export const pageUrl = (origin: string): string => `${origin}/index.html`;

/**
 * Sent with every answer. The page is static and talks to the main process only through the
 * preload bridge, so it may load only its own scripts, styles, fonts and images, and connect
 * nowhere. Styles allow `'unsafe-inline'` for the style attributes React and xterm.js set.
 */
export const CONTENT_SECURITY_POLICY = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "font-src 'self'",
  "img-src 'self' data:",
  "connect-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
  "frame-ancestors 'none'",
].join("; ");

const CONTENT_TYPES: Readonly<Record<string, string>> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".woff2": "font/woff2",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".json": "application/json",
};

/** A file the scheme may serve: inside `root`, with a known type. */
export interface AppFile {
  path: string;
  contentType: string;
}

/**
 * The file behind `url`, or null: another origin, a path that leaves `root` (`..`, encoded or
 * not), or a type the page never loads. `/` is the page.
 */
export function resolveAppFile(root: string, url: string, origin: string): AppFile | null {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  if (parsed.origin !== origin || parsed.username !== "" || parsed.password !== "") return null;
  let pathname: string;
  try {
    pathname = decodeURIComponent(parsed.pathname);
  } catch {
    return null;
  }
  if (pathname.includes("\0")) return null;
  const wanted = resolve(root, `.${pathname === "/" ? "/index.html" : pathname}`);
  const inside = relative(root, wanted);
  if (inside === "" || inside.startsWith(`..${sep}`) || inside === ".." || isAbsolute(inside)) {
    return null;
  }
  const contentType = CONTENT_TYPES[extname(wanted).toLowerCase()];
  return contentType === undefined ? null : { path: wanted, contentType };
}

/**
 * Answers one request of the window's partition from `root` (the built renderer): the app's
 * origin only. Any other URL (another site, a redirect target, a stray fetch) is a 404 and
 * never reaches the network.
 */
export async function serveAppRequest(
  root: string,
  origin: string,
  request: Request,
): Promise<Response> {
  const headers = {
    "content-security-policy": CONTENT_SECURITY_POLICY,
    "x-content-type-options": "nosniff",
    "cache-control": "no-store",
  };
  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response(null, { status: 405, headers });
  }
  const file = resolveAppFile(root, request.url, origin);
  if (file === null) return new Response(null, { status: 404, headers });
  try {
    const body = await readFile(file.path);
    return new Response(request.method === "HEAD" ? null : body, {
      status: 200,
      headers: { ...headers, "content-type": file.contentType },
    });
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === "ENOENT" || code === "EISDIR" || code === "ENOTDIR") {
      return new Response(null, { status: 404, headers });
    }
    throw error;
  }
}

/** True for the app's page (any route in its hash), never for another URL. */
export function isAppPage(url: string, origin: string): boolean {
  try {
    const parsed = new URL(url);
    return (
      parsed.username === "" &&
      parsed.password === "" &&
      `${parsed.origin}${parsed.pathname}${parsed.search}` === pageUrl(origin)
    );
  } catch {
    return false;
  }
}

/**
 * Whether the window's partition may make a request at all (`webRequest.onBeforeRequest`):
 * only its own origin, and `data:` images the CSP allows. Everything else — the API's URL,
 * any other site, WebSockets (which `protocol.handle` does not intercept), `file:` — is
 * cancelled before it leaves, as defence in depth behind the CSP (S4).
 */
export function pageRequestAllowed(url: string, origin: string): boolean {
  if (url.startsWith("data:")) return true;
  try {
    const parsed = new URL(url);
    return parsed.origin === origin && parsed.username === "" && parsed.password === "";
  } catch {
    return false;
  }
}
