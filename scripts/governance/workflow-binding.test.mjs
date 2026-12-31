import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const example = (file, language) => {
  const source = readFileSync(new URL("../../docs/diwan/" + file + ".md", import.meta.url), "utf8");
  const block = source.split("```" + language + "\n")[1]?.split("\n```")[0];
  assert.ok(block, "Missing " + file + " example");
  return block;
};

// Compile just the versioned trigger and scalar binding published in this example.
// No template execution or implicit conversion of event fields.
function issueKey(definition) {
  const type = /^trigger:\n {2}type: (\S+)$/m.exec(definition)?.[1];
  const binding = /^ {2}concurrency_key: "\$\{event\.(\w+)\.(\w+)\}"$/m.exec(definition);
  assert.equal(type, "diwan.github.issue.opened.v1");
  assert.deepEqual(binding?.slice(1), ["data", "issue"]);
  return (event) => {
    if (type !== event.type) throw new Error("Wrong event version");
    const issue = event[binding[1]]?.[binding[2]];
    if (!Number.isSafeInteger(issue) || issue <= 0)
      throw new Error("Expected a positive issue number");
    return String(issue);
  };
}

test("published workflow consumes the documented event and rejects missing or renamed keys", () => {
  const source = example("workflow-authoring", "yaml");
  const key = issueKey(source);
  const envelope = JSON.parse(example("workflow-events", "json"));
  assert.equal(key(envelope), "127");
  assert.throws(() => key({ ...envelope, type: "github.issue.opened" }), /version/);
  for (const data of [{}, { issue: "127" }, { issue: 0 }, { issue: { id: 127 } }])
    assert.throws(() => key({ ...envelope, data }), /issue number/);
  assert.throws(() => issueKey(source.replace("event.data.issue", "event.issue.id")));
});
