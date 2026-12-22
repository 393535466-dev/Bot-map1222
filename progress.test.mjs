import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import { join } from "node:path";
import { readPlan } from "./progress.ts";
function setup(t) {
  const root = fs.mkdtempSync(join(os.tmpdir(), "island-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const dir = join(root, "docs/superpowers/plans");
  fs.mkdirSync(dir, { recursive: true });
  return { root, dir, plan: join(dir, "new.md") };
}
test("latest plan tracks the first open section and ignores example code", (t) => {
  const { root, dir, plan } = setup(t);
  const old = join(dir, "old.md");
  fs.writeFileSync(old, "- [x] 旧任务");
  fs.utimesSync(old, 1, 1);
  fs.writeFileSync(
    plan,
    [
      "# Bot Map · 实时协作",
      "## 读取",
      "- [X] 获取事件",
      "~~~md",
      "- [ ] 示例",
      "~~~",
      "### 显示",
      "  * [ ] **地图**",
      "## 测试",
      "1. [x] 测试",
    ].join("\n"),
  );
  assert.deepEqual(readPlan(root), {
    title: "Bot Map · 实时协作",
    phase: "显示",
    steps: [
      ["获取事件", true],
      ["地图", false],
      ["测试", true],
    ],
    done: 2,
    total: 3,
  });
  fs.writeFileSync(plan, "- [x] 完成");
  assert.equal(readPlan(root).phase, "计划已完成");
  fs.writeFileSync(plan, "# 空计划");
  assert.deepEqual(readPlan(root), {
    title: "空计划",
    phase: "暂无可统计任务",
    steps: [],
    done: 0,
    total: 0,
  });
});
test("empty task list remains distinct from missing plans and hides private content", (t) => {
  const { root, plan } = setup(t);
  assert.equal(readPlan(root), null);
  assert.equal(readPlan(join(root, "missing")), null);
  fs.writeFileSync(plan, "# /Users/private/test\n~~~\n- [x] private\n~~~");
  const result = readPlan(root);
  assert.equal(result.total, 0);
  assert.equal(result.phase, "暂无可统计任务");
  assert.doesNotMatch(JSON.stringify(result), /private/);
});
test("no symlink traversal or absolute path disclosure", (t) => {
  const { root, dir, plan } = setup(t);
  const target = join(root, "private.md");
  fs.writeFileSync(target, "- [ ] private");
  fs.symlinkSync(target, plan);
  assert.equal(readPlan(root), null);
  fs.unlinkSync(plan);
  fs.writeFileSync(
    plan,
    "# /Users/private/test\n## C:\\private\\test\n- [ ] 修改 /tmp/private\n- [ ] 检查 [说明](file:///private)",
  );
  const data = readPlan(root);
  assert.equal(data.total, 2);
  assert.doesNotMatch(JSON.stringify(data), /private/);
  fs.renameSync(dir, dir + "-other");
  fs.symlinkSync(dir + "-other", dir);
  assert.equal(readPlan(root), null);
});
