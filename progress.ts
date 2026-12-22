import fs from "node:fs";
import { join } from "node:path";

function label(text: string, fallback: string) {
  const clean = text
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\*\*|__|`/g, "")
    .trim();
  if (!clean || /[\\/]/.test(clean.replace(/\s+\/\s+/g, " "))) return fallback;
  return clean.slice(0, 120);
}
function parse(source: string) {
  let title = "开发计划",
    section = "",
    phase = "",
    fence = "",
    done = 0,
    hasTitle = false;
  const steps: [string, boolean][] = [];
  for (const line of source.replace(/^\uFEFF/, "").split(/\r?\n/)) {
    const trim = line.trim();
    if (fence) {
      if (trim.startsWith(fence) && !trim.split(fence[0]).join("")) fence = "";
      continue;
    }
    const opening = trim.match(/^(`{3,}|~{3,})/);
    if (opening) {
      fence = opening[1];
      continue;
    }
    const heading = line.match(/^ {0,3}(#{1,6})\s+(.+)/);
    if (heading) {
      const text = label(heading[2], "");
      if (heading[1] === "#" && !hasTitle) {
        title = text || title;
        hasTitle = true;
        section = "";
      } else section = text;
      continue;
    }
    const item = trim.match(/^(?:[-+*]|\d+[.)])\s+\[([ xX])\]\s+(.+)/);
    if (!item) continue;
    const checked = item[1] !== " ",
      task = label(item[2], "任务 " + (steps.length + 1));
    steps.push([task, checked]);
    if (checked) done++;
    else if (!phase) phase = section || task;
  }
  return {
    title,
    steps,
    phase: steps.length ? phase || "计划已完成" : "暂无可统计任务",
    done,
    total: steps.length,
  };
}
export function readPlan(root: string) {
  try {
    let dir = root;
    if (fs.lstatSync(root).isSymbolicLink()) return null;
    for (const part of ["docs", "superpowers", "plans"]) {
      dir = join(dir, part);
      if (!fs.lstatSync(dir).isDirectory()) return null;
    }
    const latest = fs
      .readdirSync(dir, { withFileTypes: true })
      .filter((entry) => entry.isFile() && /\.md$/i.test(entry.name))
      .map((entry) => {
        const path = join(dir, entry.name);
        return { path, time: fs.lstatSync(path).mtimeMs };
      })
      .sort((a, b) => b.time - a.time || b.path.localeCompare(a.path))[0];
    if (!latest) return null;
    const fd = fs.openSync(
      latest.path,
      fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW,
    );
    try {
      const stat = fs.fstatSync(fd);
      if (!stat.isFile() || stat.size > 1024 * 1024) return null;
      return parse(fs.readFileSync(fd, "utf8"));
    } finally {
      fs.closeSync(fd);
    }
  } catch {
    return null;
  }
}
