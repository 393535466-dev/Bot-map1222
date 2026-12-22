import { createHash } from "node:crypto";
export const hash = (s: string) =>
  createHash("sha256").update(s).digest("hex").slice(0, 20);
export function filterEvent(row: any) {
  const p = row.payload,
    a = p?.item,
    at = Date.parse(row.timestamp);
  if (row.type !== "event_msg" || !p || !Number.isFinite(at)) return;
  if (["task_started", "task_complete", "turn_aborted"].includes(p.type))
    return { at, type: p.type, turn: p.turn_id };
  if (p.type !== "item_completed" || !a) return;
  if (a.type === "CommandExecution") {
    const raw = JSON.stringify(a.command || []),
      code = Number.isInteger(a.exit_code)
        ? a.exit_code
        : a.status === "failed"
          ? -1
          : null;
    const type = /npm (run )?(test|build)|pytest|node --test/.test(raw)
      ? "构建与验证"
      : /git push/.test(raw)
        ? "提交代码"
        : /cat >|apply_patch|mkdir /.test(raw)
          ? "编写代码"
          : "执行命令";
    const output = code ? String(a.aggregated_output || "") : "";
    const reason = /could not read Username|Authentication failed/i.test(output)
      ? "Git 凭据不可用，检查远端认证方式。"
      : /EADDRINUSE/.test(output)
        ? "端口已占用，检查正在运行的服务。"
        : /MODULE_NOT_FOUND/.test(output)
          ? "模块缺失，检查依赖和导入路径。"
          : /Permission denied/.test(output)
            ? "访问被拒绝，检查权限。"
            : undefined;
    const script = Array.isArray(a.command)
      ? String(a.command.at(-1))
      : String(a.command);
    const push = script.match(
      /(?:^|[;\n])\s*(git push [\w.-]+ HEAD:[\w./-]+)\s*$/,
    );
    return {
      at,
      type: push ? "提交代码" : type,
      key: hash(push?.[1] || raw),
      code,
      reason,
    };
  }
  if (a.type === "SubAgentActivity")
    return {
      at,
      type:
        a.kind === "interacted"
          ? "协作交流"
          : a.kind === "started"
            ? "分配任务"
            : "协作更新",
      peer: a.agent_thread_id,
    };
  const type = (
    {
      FileChange: "修改文件",
      McpToolCall: "调用工具",
      AgentMessage: "回复讨论",
      UserMessage: "收到需求",
      Extension: "查询资料",
    } as Record<string, string>
  )[a.type];
  if (type) return { at, type };
}
type Input = { id: string; parent?: string; events: any[] };
export function world(files: Input[]) {
  const turns = new Map(
    files.map((f) => [
      f.id,
      new Set(
        f.events.filter((e) => e.type === "task_started").map((e) => e.turn),
      ),
    ]),
  );
  return files.map(({ id, parent, events }) => {
    let own = !parent,
      n = 0,
      done = 0,
      state = "暂无记录",
      at = 0,
      messages = 0,
      peer,
      actions = 0;
    const peers = new Set<string>();
    const failures = new Map<
        string,
        { count: number; code: number; reason?: string }
      >(),
      feed: any[] = [];
    for (const e of events) {
      if (e.type === "task_started") {
        own =
          !parent ||
          !!(turns.has(parent) && e.turn && !turns.get(parent)?.has(e.turn));
        if (own) {
          n++;
          state = "进行中";
          failures.clear();
        }
      }
      if (!own) continue;
      at = e.at;
      let label = e.type;
      if (e.type === "task_complete") {
        done++;
        state = "已结束";
        label = "本轮结束";
      } else if (e.type === "turn_aborted") {
        state = "已中断";
        label = "本轮中断";
      } else if (e.type === "task_started") label = "开始新一轮";
      else actions++;
      if (e.type === "协作交流") {
        messages++;
        peer = e.peer;
        if (peer) peers.add(peer);
      }
      if (e.key && e.code !== null) {
        if (e.code === 143 || e.code === 130) label += " · 进程终止";
        else if (e.code !== 0) {
          failures.set(e.key, {
            count: (failures.get(e.key)?.count || 0) + 1,
            code: e.code,
            reason: e.reason,
          });
          label += " · 失败";
        } else if (failures.delete(e.key)) label += " · 已恢复";
      }
      feed.push({ at, label });
      if (feed.length > 12) feed.shift();
    }
    const issue = [...failures.values()].sort((a, b) => b.count - a.count)[0];
    return {
      id,
      parent,
      turns: n,
      done,
      state,
      at,
      messages,
      peer,
      actions,
      errors: issue?.count || 0,
      code: issue?.code,
      reason: issue?.reason,
      peers: [...peers],
      feed: feed.reverse(),
    };
  });
}

export function stepsFor(value: unknown) {
  return Array.isArray(value)
    ? value.filter(
        (s) =>
          Array.isArray(s) &&
          s.length === 2 &&
          typeof s[0] === "string" &&
          typeof s[1] === "boolean",
      )
    : [];
}
