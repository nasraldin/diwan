import { type DescMethodUnary, getOption } from "@bufbuild/protobuf";
import { apiRoutes, type RouteDefinition } from "@diwan/contracts";
import { access, AccessKind } from "../gen/app/options/v1/access_pb.js";
import { DeviceService } from "../gen/app/devices/v1/devices_pb.js";
import { OwnerService } from "../gen/app/owner/v1/owner_service_pb.js";
import { RunnerService } from "../gen/app/runners/v1/runners_pb.js";
import { RunService } from "../gen/app/runs/v1/runs_pb.js";
import { SystemService } from "../gen/app/system/v1/system_pb.js";
import { UsageService } from "../gen/app/usage/v1/usage_pb.js";
import { WorkspaceService } from "../gen/app/workspaces/v1/workspaces_pb.js";

// Expose only owner methods of desktop services that also have a page contract.
// Auth, people and streaming are private. Health is the sole public exception.
const services = [
  DeviceService,
  OwnerService,
  RunnerService,
  RunService,
  SystemService,
  UsageService,
  WorkspaceService,
] as const;
type MethodNames<S> = S extends { method: infer M } ? keyof M : never;
export type PageOperation = Extract<
  MethodNames<(typeof services)[number]>,
  Extract<(typeof apiRoutes)[number], { auth: "owner" }>["operationId"] | "getHealth"
>;
export const pageMethods = new Map<string, DescMethodUnary>();
for (const service of services) {
  for (const method of service.methods) {
    if (method.methodKind !== "unary") continue;
    if (
      method === SystemService.method.getHealth ||
      getOption(method, access).kind === AccessKind.OWNER
    )
      pageMethods.set(method.localName, method as DescMethodUnary);
  }
}
export const PAGE_ROUTES = Object.freeze(
  Object.fromEntries(
    apiRoutes
      .filter(
        (route) =>
          (route.auth === "owner" || route.operationId === "getHealth") &&
          pageMethods.has(route.operationId),
      )
      .map((route) => [route.operationId, route]),
  ),
) as unknown as Readonly<Record<PageOperation, RouteDefinition>>;
export const isPageOperation = (value: unknown): value is PageOperation =>
  typeof value === "string" && Object.hasOwn(PAGE_ROUTES, value);
