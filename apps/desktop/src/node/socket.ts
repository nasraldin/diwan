import { Readable } from "node:stream";
import { request } from "node:http";
import type { IncomingMessage } from "node:http";

/**
 * `fetch` over the node's Unix socket. The published URL stays `http://127.0.0.1:<port>` so the
 * transport rule and the page's checks keep working; the main process dials the socket, which a
 * page cannot. The Host is `localhost`, which the node's guard accepts, and no Origin is sent.
 */
export function socketFetch(socketPath: string): typeof fetch {
  return (input, init) => dial(socketPath, input, init);
}

async function dial(
  socketPath: string,
  input: Parameters<typeof fetch>[0],
  init: Parameters<typeof fetch>[1],
): Promise<Response> {
  const outgoing = new Request(input, init);
  const url = new URL(outgoing.url);
  const headers = outgoing.headers;
  headers.set("host", "localhost");
  headers.delete("origin");
  const body = outgoing.body === null ? undefined : Buffer.from(await outgoing.arrayBuffer());
  outgoing.signal.throwIfAborted();
  return await new Promise((resolve, reject) => {
    const req = request(
      {
        socketPath,
        path: `${url.pathname}${url.search}`,
        method: outgoing.method,
        headers: Object.fromEntries(headers),
      },
      (res) => {
        const status = res.statusCode ?? 500;
        const empty = outgoing.method === "HEAD" || [204, 205, 304].includes(status);
        if (empty) res.resume();
        resolve(
          new Response(empty ? null : (Readable.toWeb(res) as ReadableStream<Uint8Array>), {
            status,
            headers: flatHeaders(res),
          }),
        );
      },
    );
    const onAbort = () => {
      req.destroy();
      const reason: unknown = outgoing.signal.reason;
      reject(
        reason instanceof Error
          ? reason
          : new DOMException("The operation was aborted", "AbortError"),
      );
    };
    outgoing.signal.addEventListener("abort", onAbort, { once: true });
    req.once("close", () => {
      outgoing.signal.removeEventListener("abort", onAbort);
    });
    req.on("error", reject);
    req.end(body);
  });
}

function flatHeaders(res: IncomingMessage): Headers {
  const headers = new Headers();
  for (const [name, value] of Object.entries(res.headers)) {
    if (value === undefined) continue;
    for (const item of Array.isArray(value) ? value : [value]) headers.append(name, item);
  }
  return headers;
}
