import { create, fromJsonString, toJsonString } from "@bufbuild/protobuf";
import { describe, expect, it } from "vitest";

import {
  DatabaseState,
  GetHealthResponseSchema,
  HealthStatus,
  runners,
  runs,
  SystemService,
} from "./index.js";

describe("the generated client of proto/", () => {
  it("reads and writes the node's health as proto3 JSON (what curl sees)", () => {
    const json = '{"status":"HEALTH_STATUS_OK","database":"DATABASE_STATE_UP","version":"1.2.3"}';
    const health = fromJsonString(GetHealthResponseSchema, json);
    expect(health.status).toBe(HealthStatus.OK);
    expect(health.database).toBe(DatabaseState.UP);
    expect(health.version).toBe("1.2.3");
    expect(JSON.parse(toJsonString(GetHealthResponseSchema, health))).toEqual(JSON.parse(json));
  });

  it("describes SystemService.GetHealth with its full procedure name", () => {
    expect(SystemService.typeName).toBe("app.system.v1.SystemService");
    expect(SystemService.method.getHealth.name).toBe("GetHealth");
    const empty = create(GetHealthResponseSchema);
    expect(empty.status).toBe(HealthStatus.UNSPECIFIED);
  });

  it("exports run and runner procedures and keeps a zero event cursor distinct from the first page", () => {
    expect(Object.keys(runs.RunService.method).sort()).toEqual([
      "getRun",
      "listRunEvents",
      "listRuns",
      "pauseRun",
      "resumeRun",
      "startRun",
      "stopRun",
    ]);
    expect(Object.keys(runners.RunnerService.method).sort()).toEqual([
      "createRunnerEnrollment",
      "enrollRunner",
      "listProviderAccounts",
      "listRunners",
      "revokeRunner",
    ]);
    const page = create(runs.ListRunEventsRequestSchema, { after: 0 });
    expect(toJsonString(runs.ListRunEventsRequestSchema, page)).toBe('{"after":0}');
    expect(create(runs.ListRunEventsRequestSchema).after).toBeUndefined();
  });
});
