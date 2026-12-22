type Step = [string, boolean];
export function overview(
  plan: { steps: Step[]; phase?: string } | null,
  manual: Step[],
) {
  const steps = plan?.steps ?? manual;
  const next = steps.findIndex(([, ok]) => !ok);
  const done = steps.filter(([, ok]) => ok).length;
  return {
    steps,
    next,
    done,
    phase:
      plan?.phase ||
      steps[next]?.[0] ||
      (steps.length ? "计划已完成" : "暂无开发计划"),
    percent: steps.length ? Math.floor((100 * done) / steps.length) : null,
  };
}
const roles = new Map(
  Object.entries({
    activity: "工作摘要",
    progress: "计划进度",
    review: "代码审阅",
    builder_check: "设计审阅",
    frontend: "前端开发",
    backend: "后端开发",
    tests: "测试验证",
    qa: "质量检查",
    integration: "集成验证",
    docs: "文档整理",
  }),
);
export function roleName(agentPath?: string) {
  return typeof agentPath === "string"
    ? roles.get(agentPath.split("/").at(-1) || "")
    : undefined;
}
