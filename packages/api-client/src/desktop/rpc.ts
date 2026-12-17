import { type DescMethodUnary, type JsonValue, fromJson } from "@bufbuild/protobuf";
import type { Transport } from "@connectrpc/connect";
import {
  Device,
  SignInResult,
  RecoveryCodeSet,
  ApiIssue,
  type RouteDefinition,
  type getHealth,
  type getAuthStatus,
} from "@diwan/contracts";
import { z } from "zod";
import { toContractJson } from "../contract-json.js";
import { AuthService } from "../gen/app/auth/v1/auth_pb.js";
import { pageMethods } from "./routes.js";
import type { ApiAnswer } from "./api-shapes.js";
import type { RouteInput } from "./session.js";
import { failure, rpcFailure, nodeTransport } from "./transport.js";

export const SignedIn = SignInResult.pick({ tokens: true, deviceKey: true }).extend({
  device: Device.pick({ id: true }),
});
export type SignedIn = z.infer<typeof SignedIn>;
export const Created = SignedIn.extend({ recoveryCodes: RecoveryCodeSet });
export type Created = z.infer<typeof Created>;

const authMethods = new Map<string, DescMethodUnary>(
  Object.values(AuthService.method).map((method) => [method.localName, method]),
);
authMethods.set("createOwner", AuthService.method.createFirstAccount);
authMethods.set("refreshSession", AuthService.method.refresh);

const device = (raw: unknown) => {
  const d = z.object({ confirmedAt: z.string(), revokedAt: z.string() }).loose().parse(raw);
  return Device.parse({ ...d, confirmedAt: d.confirmedAt || null, revokedAt: d.revokedAt || null });
};

const healthStatuses = new Map([
  ["HEALTH_STATUS_OK", "ok"],
  ["HEALTH_STATUS_UNAVAILABLE", "unavailable"],
]);
const databaseStates = new Map([
  ["DATABASE_STATE_UP", "up"],
  ["DATABASE_STATE_DOWN", "down"],
]);

function responseBody(operation: string, value: Record<string, unknown>): unknown {
  switch (operation) {
    case "getHealth":
      return {
        status: healthStatuses.get(String(value["status"])),
        database: databaseStates.get(String(value["database"])),
        version: value["version"],
      };
    case "getAuthStatus":
      return { ownerExists: value["hasOwner"], setupCodeRequired: value["setupCodeRequired"] };
    case "listDevices":
      return { devices: z.array(z.unknown()).parse(value["devices"]).map(device) };
    case "revokeDevice":
    case "confirmDevice":
      return device(value["device"]);
    case "getOwner":
    case "updateOwner":
      return value["owner"];
    case "createWorkspace":
      return value["workspace"];
    case "getUsage":
      return value["summary"];
    case "getRun":
    case "startRun":
    case "stopRun":
    case "pauseRun":
    case "resumeRun":
      return value["run"];
    case "revokeRunner":
      return value["runner"];
    case "getPasskeyRegistrationOptions":
    case "getPasskeySignInOptions":
      return value["challenge"];
    case "addPasskey":
      return value["passkey"];
    case "refreshSession":
      return value["tokens"];
    default:
      return value;
  }
}

function requestBody(
  route: RouteDefinition,
  input: RouteInput,
): { body: JsonValue } | { error: ApiAnswer } {
  const fields: Record<string, unknown> = {};
  for (const part of ["body", "query", "params"] as const) {
    const parsed = route[part]?.safeParse(part === "body" ? input.body : (input[part] ?? {}));
    if (!parsed) continue;
    if (!parsed.success) {
      const issues = parsed.error.issues.map((issue) => ({
        path: [part, ...issue.path.map(String)],
        message:
          ApiIssue.shape.message.safeParse(issue.message).data ?? `validation.issue.${issue.code}`,
      }));
      return {
        error: { status: 400, body: { code: "bad_request", issues, retryAfterSeconds: null } },
      };
    }
    Object.assign(fields, parsed.data);
  }
  // First-account creation always registers a new device.
  if (route.operationId === "createOwner") delete fields["credential"];
  return { body: fields as JsonValue };
}

async function invoke(
  transport: Transport,
  method: DescMethodUnary,
  body: JsonValue,
  signal: AbortSignal,
  token?: string,
) {
  const request = fromJson(method.input, body);
  const result = await transport.unary(
    method,
    signal,
    undefined,
    token ? { authorization: "Bearer " + token } : {},
    request,
  );
  return toContractJson(method.output, result.message) as Record<string, unknown>;
}

const signIn = z.object({
  deviceId: z.uuid(),
  deviceKey: z.string(),
  tokens: SignedIn.shape.tokens,
  recoveryCodes: z.array(z.string()),
});

function signedAnswer(raw: unknown, created: boolean): ApiAnswer {
  const signed = signIn.parse(raw);
  const result = {
    device: { id: signed.deviceId },
    deviceKey: signed.deviceKey || null,
    tokens: signed.tokens,
  };
  return created
    ? {
        status: 201,
        body: Created.parse({ ...result, recoveryCodes: { codes: signed.recoveryCodes } }),
      }
    : { status: 200, body: SignedIn.parse(result) };
}

function responseStatus(route: RouteDefinition, value: Record<string, unknown>) {
  if (route.operationId === "getHealth" && value["status"] === "HEALTH_STATUS_UNAVAILABLE")
    return 503;
  return route.responses[201] ? 201 : 200;
}

export async function callRpc(
  transport: Transport,
  route: RouteDefinition,
  input: RouteInput,
  signal: AbortSignal,
  token?: string,
): Promise<ApiAnswer> {
  const operation = route.operationId;
  const method = pageMethods.get(operation) ?? authMethods.get(operation);
  if (!method) return failure(403, "forbidden");
  const request = requestBody(route, input);
  if ("error" in request) return request.error;
  try {
    const value = await invoke(transport, method, request.body, signal, token);
    if (method.output.fields.some((field) => field.localName === "signIn"))
      return signedAnswer(value["signIn"], operation === "createOwner");
    if (operation === "signOut") return { status: 200, body: null };
    const result = responseBody(operation, value);
    const status = responseStatus(route, value);
    const parsed = route.responses[status]?.schema.safeParse(result);
    return parsed?.success ? { status, body: parsed.data } : failure(500, "internal");
  } catch (error) {
    return rpcFailure(error);
  }
}

/** Public, credential-free calls for desktop connection discovery. */
export function probeNode(
  url: string,
  route: typeof getHealth | typeof getAuthStatus,
  send: typeof fetch,
  signal: AbortSignal,
): Promise<ApiAnswer> {
  return callRpc(nodeTransport(url, send), route, {}, signal);
}
