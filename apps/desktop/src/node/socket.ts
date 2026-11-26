import { randomBytes } from "node:crypto";
import { request } from "node:http";
import type { IncomingMessage } from "node:http";
import { connect } from "node:net";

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
  const url = new URL(typeof input === "object" && "url" in input ? input.url : input);
  const headers = new Headers(init?.headers);
  headers.set("host", "localhost");
  headers.delete("origin");
  const body = await bodyBytes(init?.body);
  return await new Promise((resolve, reject) => {
    const req = request(
      {
        socketPath,
        path: `${url.pathname}${url.search}`,
        method: init?.method ?? "GET",
        headers: Object.fromEntries(headers),
      },
      (res) => {
        collect(res)
          .then((raw) => {
            resolve(
              new Response(raw, {
                status: res.statusCode ?? 500,
                headers: flatHeaders(res),
              }),
            );
          })
          .catch(reject);
      },
    );
    const onAbort = () => {
      req.destroy();
      const reason: unknown = init?.signal?.reason;
      reject(
        reason instanceof Error
          ? reason
          : new DOMException("The operation was aborted", "AbortError"),
      );
    };
    if (init?.signal?.aborted) {
      onAbort();
      return;
    }
    init?.signal?.addEventListener("abort", onAbort, { once: true });
    req.on("error", (error) => {
      init?.signal?.removeEventListener("abort", onAbort);
      reject(error);
    });
    req.end(body);
  });
}

function flatHeaders(res: IncomingMessage): Headers {
  const headers = new Headers();
  for (const [name, value] of Object.entries(res.headers)) {
    if (value === undefined) continue;
    headers.set(name, Array.isArray(value) ? value.join(", ") : value);
  }
  return headers;
}

function collect(res: IncomingMessage): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    res.on("data", (chunk: Buffer) => chunks.push(chunk));
    res.on("end", () => {
      resolve(Buffer.concat(chunks));
    });
    res.on("error", reject);
  });
}

async function bodyBytes(body: unknown): Promise<Buffer | undefined> {
  if (body === undefined || body === null) return undefined;
  if (typeof body === "string") return Buffer.from(body);
  if (body instanceof Uint8Array) return Buffer.from(body);
  if (typeof Blob !== "undefined" && body instanceof Blob) {
    return Buffer.from(await body.arrayBuffer());
  }
  return undefined;
}

/**
 * A WebSocket over the node's Unix socket. Node's global `WebSocket` cannot set `socketPath`.
 * The server's subprotocol answer is `diwan`; the token rides in the offered list and is not
 * required back.
 */
export function localWebSocket(socketPath: string): typeof WebSocket {
  return class BoundSocket extends EventTarget {
    close: (code?: number, reason?: string) => void;

    constructor(url: string | URL, protocols?: string | string[]) {
      super();
      const offered = typeof protocols === "string" ? [protocols] : (protocols ?? []);
      const client = new SocketClient(socketPath, String(url), offered, this);
      this.close = (code?: number) => {
        client.close(code ?? 1000);
      };
    }
  } as unknown as typeof WebSocket;
}

class SocketClient {
  private socket: ReturnType<typeof connect> | null = null;
  private buffer = Buffer.alloc(0);
  private closed = false;
  private readonly target: EventTarget;

  constructor(socketPath: string, url: string, protocols: readonly string[], target: EventTarget) {
    this.target = target;
    const parsed = new URL(url);
    const key = randomBytes(16).toString("base64");
    const lines = [
      `GET ${parsed.pathname}${parsed.search} HTTP/1.1`,
      "Host: localhost",
      "Upgrade: websocket",
      "Connection: Upgrade",
      `Sec-WebSocket-Key: ${key}`,
      "Sec-WebSocket-Version: 13",
      ...(protocols.length === 0 ? [] : [`Sec-WebSocket-Protocol: ${protocols.join(", ")}`]),
      "",
      "",
    ];
    const socket = connect(socketPath);
    this.socket = socket;
    socket.on("connect", () => socket.write(lines.join("\r\n")));
    socket.on("data", (chunk: Buffer) => {
      this.onData(chunk);
    });
    socket.on("error", () => {
      this.finish(1006);
    });
    socket.on("end", () => {
      this.finish(1006);
    });
  }

  close(code: number): void {
    if (this.closed || this.socket === null) return;
    this.socket.write(frame(0x8, Buffer.from([(code >> 8) & 0xff, code & 0xff]), true));
    this.socket.end();
    this.finish(code);
  }

  private onData(chunk: Buffer): void {
    this.buffer = Buffer.concat([this.buffer, chunk]);
    if (!this.upgraded) {
      const end = this.buffer.indexOf("\r\n\r\n");
      if (end < 0) return;
      const head = this.buffer.subarray(0, end).toString("latin1");
      this.buffer = this.buffer.subarray(end + 4);
      this.upgraded = true;
      if (!head.startsWith("HTTP/1.1 101")) {
        this.finish(1006);
        return;
      }
    }
    this.frames();
  }

  private upgraded = false;

  private frames(): void {
    for (;;) {
      const parsed = this.nextFrame();
      if (!parsed) return;
      const { opcode, payload } = parsed;
      if (opcode === 0x1) {
        this.target.dispatchEvent(new MessageEvent("message", { data: payload.toString("utf8") }));
      } else if (opcode === 0x8) {
        const code = payload.length >= 2 ? payload.readUInt16BE(0) : 1005;
        this.socket?.end();
        this.finish(code);
        return;
      } else if (opcode === 0x9) {
        this.socket?.write(frame(0xa, payload, true));
      }
    }
  }

  private nextFrame(): { opcode: number; payload: Buffer } | undefined {
    if (this.buffer.length < 2) return;
    const opcode = this.buffer.readUInt8(0) & 0x0f;
    const second = this.buffer.readUInt8(1);
    const masked = (second & 0x80) !== 0;
    let length = second & 0x7f;
    let offset = 2;
    if (length === 126) {
      if (this.buffer.length < 4) return;
      length = this.buffer.readUInt16BE(2);
      offset = 4;
    } else if (length === 127) {
      if (this.buffer.length < 10) return;
      length = Number(this.buffer.readBigUInt64BE(2));
      offset = 10;
    }
    const maskLength = masked ? 4 : 0;
    if (this.buffer.length < offset + maskLength + length) return;
    let payload = this.buffer.subarray(offset + maskLength, offset + maskLength + length);
    if (masked) {
      const mask = this.buffer.subarray(offset, offset + 4);
      payload = Buffer.from(payload);
      for (let i = 0; i < payload.length; i += 1) {
        payload[i] = payload.readUInt8(i) ^ mask.readUInt8(i % 4);
      }
    }
    this.buffer = this.buffer.subarray(offset + maskLength + length);
    return { opcode, payload };
  }

  private finish(code: number): void {
    if (this.closed) return;
    this.closed = true;
    this.socket?.destroy();
    this.socket = null;
    this.target.dispatchEvent(new CloseEvent("close", { code }));
  }
}

function frame(opcode: number, payload: Buffer, mask: boolean): Buffer {
  const head = Buffer.alloc(2 + (payload.length > 125 ? 2 : 0) + (mask ? 4 : 0));
  head[0] = 0x80 | opcode;
  let offset = 2;
  if (payload.length > 125) {
    head[1] = 126;
    head.writeUInt16BE(payload.length, 2);
    offset = 4;
  } else {
    head[1] = payload.length;
  }
  let body = payload;
  if (mask) {
    head[1] |= 0x80;
    const key = randomBytes(4);
    key.copy(head, offset);
    body = Buffer.from(payload);
    for (let i = 0; i < body.length; i += 1) {
      body[i] = body.readUInt8(i) ^ key.readUInt8(i % 4);
    }
  }
  return Buffer.concat([head, body]);
}
