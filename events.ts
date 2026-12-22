import { createHash } from "node:crypto";
export const hash = (s: string) =>
  createHash("sha256").update(s).digest("hex").slice(0, 20);
// Map known paths to concepts. No captured input is returned to the browser.
function subject(text: string) {
  const modules: [RegExp, string][] = [
    [/\bactivity\.test\.mjs\b/, "工作摘要测试"],
    [/\b(?:progress|plan)\.test\.mjs\b/, "计划进度测试"],
    [/\bdashboard\.test\.mjs\b/, "仪表盘测试"],
    [/\btest\.mjs\b/, "会话接入测试"],
    [/\bevents\.ts\b/, "事件解析逻辑"],
    [/\breader\.ts\b/, "会话读取逻辑"],
    [/\b(?:plans?|progress)\.ts\b/, "计划解析逻辑"],
    [/\bmap\.ts\b/, "岛屿绘制逻辑"],
    [/\bweb\.tsx\b/, "地图界面"],
    [/\bstyle\.css\b/, "地图样式"],
    [/\bserver\.ts\b/, "实时推送服务"],
    [/\bpackage\.json\b/, "项目依赖配置"],
    [/docs\/superpowers\/plans\//, "开发计划"],
    [/\bREADME\.md\b/, "使用说明"],
  ];
  return modules.find(([pattern]) => pattern.test(text))?.[1] || "项目文件";
}
function describeCommand(command: unknown) {
  const script = Array.isArray(command)
    ? command.join(" ")
    : String(command || "");
  const lines = script
    .replace(/^\S*(?:bash|zsh|sh)\s+-\w*c\s+/, "")
    .split("\n");
  let delimiter = "";
  const parts: string[] = [];
  for (const line of lines) {
    if (delimiter) {
      if (line.trim() === delimiter) delimiter = "";
      continue;
    }
    const marker = line.match(/<<-?\s*['"]?(\w+)/);
    if (marker) delimiter = marker[1];
    const head = line.split("<<")[0];
    // Avoid treating script arguments and quoted text as commands.
    parts.push(...(/['"]/.test(head) ? [head] : head.split(/;|&&|\|/)));
  }
  const labels = parts.map((part) => describePart(part.trim())).filter(Boolean);
  const first =
    labels.find((l) => l.startsWith("编写")) || labels[0] || "运行本地程序";
  const test = labels.find((l) => l.startsWith("运行") && l.endsWith("测试"));
  return test && test !== first ? first + "并" + test : first;
}
function describePart(first: string) {
  const module = subject(first);
  if (!first) return "";
  if (first.startsWith("node --test") && module.endsWith("测试"))
    return "运行" + module;
  const rules: [RegExp, string][] = [
    [
      /^(?:npm|pnpm|yarn) (?:run )?test\b|^(?:pytest|node --test)\b/,
      "运行自动化测试",
    ],
    [/^(?:npm|pnpm|yarn) (?:run )?build\b|^esbuild\b/, "构建前端资源"],
    [/^git push\b/, "推送代码到远端"],
    [/^git status\b/, "检查待提交改动"],
    [/^git diff\b/, "检查代码改动"],
    [/^git (?:log|show|rev-parse|ls-remote)\b/, "核对提交版本"],
    [/^git (?:add|commit)\b/, "整理代码提交"],
    [/^(?:npm|pnpm|yarn) (?:i|install|ci|add)\b/, "安装项目依赖"],
    [/^(?:npm start|node server\.ts)\b/, "启动本地服务"],
    [/^(?:npx )?prettier\b/, "格式化项目代码"],
    [/^(?:cat\s*>|sed -i|apply_patch|tee\b)/, "编写" + module],
    [/^(?:cat|head|tail|sed|less|wc)\b/, "查看" + module],
    [/^(?:rg|grep|find)\b/, "搜索" + module],
    [/^(?:ls|pwd)\b/, "查看项目目录"],
    [/^(?:curl|lsof)\b/, "检查服务连接"],
    [/^node\b/, "运行 JavaScript 脚本"],
    [/^python3?\b/, "运行 Python 脚本"],
    [/^(?:bash|zsh|sh)\b/, "运行终端脚本"],
  ];
  return rules.find(([pattern]) => pattern.test(first))?.[1] || "运行本地程序";
}
function describeTool(a: any) {
  const name = String(a.server) + " " + String(a.tool);
  if (/cua_repl|browser|playwright/i.test(name)) return "在浏览器中操作页面";
  if (/github/i.test(name)) return "访问 GitHub 仓库";
  if (/search|web/i.test(name)) return "查找相关资料";
  if (/node_repl/i.test(name)) return "运行 JavaScript 脚本";
  if (/read_file/i.test(name)) return "读取项目文件";
  return "使用外部服务";
}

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
      argv = Array.isArray(a.command) ? a.command.join(" ") : raw,
      code = Number.isInteger(a.exit_code)
        ? a.exit_code
        : a.status === "failed"
          ? -1
          : null;
    const type = /npm (run )?(test|build)|pytest|node --test/.test(argv)
      ? "构建与验证"
      : /git push/.test(argv)
        ? "提交代码"
        : /cat >|apply_patch|mkdir /.test(argv)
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
      summary: push ? "推送代码到远端" : describeCommand(a.command),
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
  if (type) {
    const summary =
      a.type === "McpToolCall"
        ? describeTool(a)
        : a.type === "FileChange"
          ? "修改" + subject(Object.keys(a.changes || {}).join(" "))
          : undefined;
    return { at, type, summary };
  }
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
      work = "",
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
          work = "";
          failures.clear();
        }
      }
      if (!own) continue;
      at = e.at;
      let label = e.summary || e.type;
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
      if (e.summary) work = label;
      feed.push({ at, label });
      if (feed.length > 12) feed.shift();
    }
    const issue = [...failures.values()].sort((a, b) => b.count - a.count)[0];
    return {
      id,
      parent,
      work,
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
