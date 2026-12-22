import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { fileURLToPath } from "node:url";
import WebSocket from "ws";

test(
  "live snapshots isolate plans per workspace and update without reconnecting",
  { timeout: 8000 },
  async (t) => {
    const dir = mkdtempSync(join(tmpdir(), "map-live-"));
    const roots = ["one", "two"].map((s) => join(dir, s));
    const files = roots.map((root) => {
      const d = join(root, "docs/superpowers/plans");
      mkdirSync(d, { recursive: true });
      return join(d, "launch.md");
    });
    writeFileSync(files[0], "## 搭建地图\n- [ ] 功能");
    writeFileSync(files[1], "## 验证\n- [x] 测试");
    const server = spawn(
      process.execPath,
      [fileURLToPath(new URL("./server.ts", import.meta.url)), ...roots],
      {
        cwd: dir,
        env: {
          ...process.env,
          CODEX_HOME: dir,
          PORT: "0",
          BOTMAP_TOKEN: "test-example",
        },
      },
    );
    t.after(() => {
      server.kill();
      rmSync(dir, { recursive: true, force: true });
    });
    const url = new URL(String((await once(server.stdout, "data"))[0]).trim());
    assert.ok(+url.port > 0);
    const ws = new WebSocket("ws://" + url.host + "/live", "test-example", {
      origin: url.origin,
    });
    t.after(() => ws.terminate());
    const receive = async () =>
      JSON.parse(String((await once(ws, "message"))[0])).data;
    const initial = await receive();
    assert.equal(initial[0].plan.phase, "搭建地图");
    assert.equal(initial[1].plan.done, 1);
    writeFileSync(files[0], "## 搭建地图\n- [x] 功能\n## 联调\n- [ ] 确认");
    const changed = await receive();
    assert.equal(changed[0].plan.phase, "联调");
    assert.equal(changed[0].plan.done, 1);
    assert.deepEqual(initial[1], changed[1]);
  },
);
