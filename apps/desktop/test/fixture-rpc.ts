import { callRpc, nodeTransport, type ApiAnswer, type RouteInput } from "@diwan/api-client/desktop";
import { apiRoutes } from "@diwan/contracts";

/** Exercise the same generated methods and request validation as the desktop. */
export async function fixtureRpc(
  serverUrl: string,
  operation: (typeof apiRoutes)[number]["operationId"],
  input: RouteInput = {},
  accessToken?: string,
): Promise<ApiAnswer> {
  const route = apiRoutes.find((entry) => entry.operationId === operation);
  if (!route) throw new Error(`Unknown RPC operation ${operation}`);
  return callRpc(
    nodeTransport(serverUrl, fetch),
    route,
    input,
    AbortSignal.timeout(30_000),
    accessToken,
  );
}
