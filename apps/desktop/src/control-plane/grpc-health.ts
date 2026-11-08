import { connect } from "node:http2";

/** The service Temporal's frontend reports health for (`temporal operator cluster health`). */
export const TEMPORAL_FRONTEND_SERVICE = "temporal.api.workflowservice.v1.WorkflowService";

/** `grpc.health.v1.HealthCheckRequest { service }`, protobuf-encoded (field 1, string). */
function healthRequest(service: string): Buffer {
  const name = Buffer.from(service, "utf8");
  if (name.length > 127) throw new Error("service name too long for a one-byte length");
  const message = Buffer.concat([Buffer.from([0x0a, name.length]), name]);
  // gRPC message framing: no compression, 4-byte big-endian length.
  const frame = Buffer.alloc(5 + message.length);
  frame.writeUInt8(0, 0);
  frame.writeUInt32BE(message.length, 1);
  message.copy(frame, 5);
  return frame;
}

/** `HealthCheckResponse.status == SERVING` (field 1 varint = 1) in a framed gRPC body. */
function isServing(body: Buffer): boolean {
  if (body.length < 5) return false;
  const length = body.readUInt32BE(1);
  const message = body.subarray(5, 5 + length);
  for (let index = 0; index < message.length - 1; index += 1) {
    if (message[index] === 0x08) return message[index + 1] === 0x01;
  }
  return false;
}

/**
 * One `grpc.health.v1.Health/Check` call over plain HTTP/2, without a gRPC library. True only
 * when the server answers SERVING for `service`.
 */
export function grpcHealthCheck(
  address: string,
  service = TEMPORAL_FRONTEND_SERVICE,
  timeoutMs = 2_000,
): Promise<boolean> {
  return new Promise((resolve) => {
    const session = connect(`http://${address}`);
    let settled = false;
    const finish = (healthy: boolean) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      session.close();
      session.destroy();
      resolve(healthy);
    };
    const timer = setTimeout(() => {
      finish(false);
    }, timeoutMs);
    session.on("error", () => {
      finish(false);
    });
    const request = session.request({
      ":method": "POST",
      ":path": "/grpc.health.v1.Health/Check",
      "content-type": "application/grpc",
      te: "trailers",
    });
    const chunks: Buffer[] = [];
    let grpcStatus: string | undefined;
    request.on("response", (headers) => {
      const status = headers["grpc-status"];
      if (typeof status === "string") grpcStatus = status;
    });
    request.on("trailers", (trailers) => {
      const status = trailers["grpc-status"];
      if (typeof status === "string") grpcStatus = status;
    });
    request.on("data", (chunk: Buffer) => chunks.push(chunk));
    request.on("error", () => {
      finish(false);
    });
    request.on("end", () => {
      finish(grpcStatus === "0" && isServing(Buffer.concat(chunks)));
    });
    request.end(healthRequest(service));
  });
}
