import test from "node:test";
import assert from "node:assert/strict";
import { overview, roleName } from "./dashboard.ts";
test("earliest open task wins even for parallel completion", () => {
  const model = overview(
    {
      steps: [
        ["接入", true],
        ["工作", false],
        ["计划", true],
      ],
      phase: "开发",
    },
    [["旧", true]],
  );
  assert.equal(model.percent, 66);
  assert.equal(model.next, 1);
  assert.equal(model.phase, "开发");
  assert.equal(overview(null, []).percent, null);
});
test("never show 100% until the last task is checked", () => {
  assert.equal(
    overview(
      { steps: Array.from({ length: 500 }, (_, i) => ["任务", i !== 0]) },
      [],
    ).percent,
    99,
  );
});
test("unknown agent path is not exposed", () => {
  assert.equal(roleName("/root/activity"), "工作摘要");
  assert.equal(roleName("/root/private-secret"), undefined);
});
test("new empty plan never borrows a stale manual checklist", () => {
  const result = overview({ steps: [], phase: "暂无可统计任务" }, [
    ["旧版本", true],
  ]);
  assert.equal(result.percent, null);
  assert.equal(result.steps.length, 0);
});
