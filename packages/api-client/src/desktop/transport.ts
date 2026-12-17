import { buffer } from "node:stream/consumers";
import { ConnectError, type Transport } from "@connectrpc/connect";
import { universalClientResponseFromFetch } from "@connectrpc/connect/protocol";
import { createTransport, codeToHttpStatus } from "@connectrpc/connect/protocol-connect";
import { ApiError } from "@diwan/contracts";
import { ApiErrorSchema } from "../gen/app/domain/v1/api_errors_pb.js";
import { toContractJson } from "../contract-json.js";
import type { ApiAnswer } from "./api-shapes.js";

// Only unary and server-streaming methods are used. Both send one finite request.
// Leave the response streaming, including on the local socket and named pipe.
export function nodeTransport(baseUrl: string, send: typeof fetch): Transport {
  return createTransport({
    baseUrl,
    useBinaryFormat: false,
    interceptors: [],
    acceptCompression: [],
    sendCompression: null,
    compressMinBytes: 1024,
    readMaxBytes: 16 * 1024 * 1024,
    writeMaxBytes: 1024 * 1024,
    httpClient: async ({ url, method, header, body, signal }) => {
      // Fetch would otherwise decompress the response and leave Connect a stale encoding header.
      header.set("accept-encoding", "identity");
      const bytes = body === undefined ? undefined : await buffer(body);
      const response = await send(url, {
        method,
        headers: header,
        redirect: "manual",
        signal: signal ?? null,
        ...(bytes === undefined
          ? {}
          : {
              body: header.get("content-type")?.startsWith("application/json")
                ? bytes.toString()
                : new Uint8Array(bytes),
            }),
      });
      return universalClientResponseFromFetch(response);
    },
  });
}

export function failure(status: number, code: ApiError["code"]): ApiAnswer {
  return { status, body: { code, issues: [], retryAfterSeconds: null } };
}

// Never forward a transport's raw message. Only the node's validated details are safe.
export function rpcFailure(error: unknown): ApiAnswer {
  if (error instanceof ConnectError) {
    const detail = error.findDetails(ApiErrorSchema)[0];
    if (detail) {
      const parsed = ApiError.safeParse(toContractJson(ApiErrorSchema, detail));
      if (parsed.success)
        return {
          status: parsed.data.code === "runner_unavailable" ? 502 : codeToHttpStatus(error.code),
          body: parsed.data,
        };
    }
  }
  return failure(503, "unavailable");
}
