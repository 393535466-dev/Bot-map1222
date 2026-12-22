import test from "node:test";
import assert from "node:assert/strict";
import { filterEvent, world } from "./events.ts";
const item = (a) =>
  filterEvent({
    timestamp: new Date().toISOString(),
    type: "event_msg",
    payload: { type: "item_completed", item: a },
  });
const command = (command, exit_code = 0) =>
  item({ type: "CommandExecution", command, exit_code });
const snapshot = (events) => world([{ id: "x", events }])[0];
test("explain command goals with approved module labels only", () => {
  const testRun = command(["npm", "test"], 1);
  assert.equal(testRun.type, "构建与验证");
  const row = snapshot([
    testRun,
    item({ type: "AgentMessage" }),
    { type: "task_complete" },
  ]);
  assert.match(row.work, /自动化测试 · 失败/);
  assert.equal(row.feed[2].label, row.work);
  assert.equal(snapshot([testRun, { type: "task_started" }]).work, "");
  assert.match(
    command(["zsh", "-lc", "cat events.ts; git status"]).summary,
    /事件解析/,
  );
  assert.match(command(["git", "push", "origin", "main"]).summary, /推送/);
  assert.match(
    command(["sh", "-c", "cat > web.tsx <<'EOF'\ngit push\nEOF"]).summary,
    /编写地图界面/,
  );
});
test("tools and patches use fixed phrases, never payload values", () => {
  const events = [
    item({
      type: "McpToolCall",
      tool: "js",
      server: "cua_repl",
      arguments: "private",
    }),
    item({
      type: "FileChange",
      changes: { "/private/map.ts": {}, "/private/token.key": {} },
    }),
    command(["private-bin", "token.key"]),
  ];
  assert.match(events[0].summary, /浏览器/);
  assert.match(events[1].summary, /岛屿绘制/);
  assert.doesNotMatch(JSON.stringify(events), /private|token.key/);
});
test("summarize compound test commands without interpreting payloads", () => {
  const sh = (script) => command(["zsh", "-lc", script]).summary;
  assert.equal(sh("git status --short"), "检查待提交改动");
  assert.equal(
    sh(
      "cat events.ts; cat >>activity.test.mjs <<'EOF'\ngit push\nEOF\nnpm test",
    ),
    "编写工作摘要测试并运行自动化测试",
  );
  assert.equal(sh("node --test progress.test.mjs"), "运行计划进度测试");
  assert.equal(
    sh("cat dashboard.test.mjs && npm test"),
    "查看仪表盘测试并运行自动化测试",
  );
  assert.equal(sh("python3 -c 'secret; npm test'"), "运行 Python 脚本");
  assert.equal(sh("node /private/foo.js"), "运行 JavaScript 脚本");
});
