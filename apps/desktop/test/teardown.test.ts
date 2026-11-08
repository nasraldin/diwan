import { describe, expect, it } from "vitest";

import { selectLeftovers } from "./teardown.js";

/** Review finding R5: teardown matched `command.includes(root)` and could signal strangers. */
describe("selectLeftovers (R5 regression)", () => {
  const root = "/private/var/folders/T/diwan-desktop-test-AbC123";
  const postgres = "/repo/node_modules/@embedded-postgres/darwin-arm64/native/bin/postgres";
  const node = "/usr/local/bin/node";
  const lines = [
    { pid: 700001, command: `${postgres} -D ${root}/cp-abc/control-plane/postgres -p 5432` },
    { pid: 700002, command: `${postgres} -D ${root}-outside/control-plane/postgres -p 5432` },
    { pid: 700003, command: `/usr/bin/tail -f ${root}/cp-abc/logs/control-plane.log` },
    { pid: 700004, command: `${node} /repo/guard.ts SIGINT 20000 ${postgres} -D ${root}/cp-abc/x` },
    { pid: 700005, command: `/bin/sh ${root}/cp-abc/slow-initdb.sh --pgdata=${root}/cp-abc/pg` },
    { pid: 700006, command: `${node} /elsewhere/app.js --data ${root}x/other` },
  ];

  it("selects only our programs with a path argument inside the root", () => {
    const pids = selectLeftovers(lines, root, [postgres, node, "/bin/sh"]).map((each) => each.pid);
    expect(pids).toEqual([700001, 700004, 700005]);
  });

  it("returns identities whose marker is the exact path argument", () => {
    const [first] = selectLeftovers(lines, root, [postgres]);
    expect(first).toEqual({
      pid: 700001,
      program: postgres,
      marker: `${root}/cp-abc/control-plane/postgres`,
      startedAt: null,
    });
  });
});
