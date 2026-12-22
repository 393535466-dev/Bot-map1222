import { roleName } from "./dashboard.ts";
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { hash, filterEvent, world } from "./events.ts";
const headers = new Map();
function read(fd: number, offset: number, length: number) {
  const b = Buffer.alloc(Math.min(length, 1024 * 1024));
  return b.subarray(0, fs.readSync(fd, b, 0, b.length, offset));
}
function lines(fd: number, pos: number, size: number, events: any[]) {
  let rest = Buffer.alloc(0),
    cursor = pos;
  while (cursor < size) {
    const data = read(fd, cursor, size - cursor);
    if (!data.length) break;
    cursor += data.length;
    const chunk = Buffer.concat([rest, data]);
    let start = 0,
      end;
    while ((end = chunk.indexOf(10, start)) >= 0) {
      try {
        const e = filterEvent(JSON.parse(chunk.toString("utf8", start, end)));
        if (e)
          events.push({
            ...e,
            turn: e.turn ? hash(e.turn) : undefined,
            peer: e.peer ? hash(e.peer) : undefined,
          });
      } catch {
        events.push({ at: 0, type: "记录缺口" });
      }
      start = end + 1;
    }
    rest = chunk.subarray(start);
  }
  return cursor - rest.length;
}
export function scan(dir: string, roots: string[], cache: string) {
  const db = new DatabaseSync(cache);
  const groups = roots.map(() => new Map());
  let gaps = 0;
  try {
    db.exec(
      "CREATE TABLE IF NOT EXISTS files(k TEXT PRIMARY KEY,pos INTEGER,data TEXT,tail TEXT)",
    );
    const get = db.prepare("SELECT * FROM files WHERE k=?"),
      save = db.prepare("INSERT OR REPLACE INTO files VALUES (?,?,?,?)");
    for (const name of fs.existsSync(dir)
      ? fs.readdirSync(dir, { recursive: true, encoding: "utf8" })
      : []) {
      if (!name.endsWith(".jsonl")) continue;
      const file = path.join(dir, name);
      let fd;
      try {
        if (fs.realpathSync(file) !== path.join(fs.realpathSync(dir), name))
          continue;
        fd = fs.openSync(file, "r");
        const st = fs.fstatSync(fd);
        const key = hash(file + ":" + st.ino + ":" + st.birthtimeMs);
        let h = headers.get(key);
        if (!h || st.size < h.pos || h.changed !== st.ctimeMs) {
          let first = read(fd, 0, Math.min(st.size, 8192));
          if (!first.includes(10)) first = read(fd, 0, st.size);
          const end = first.indexOf(10);
          if (end < 0) continue;
          const m = JSON.parse(first.toString("utf8", 0, end)).payload;
          if (!m?.id || !m.cwd) continue;
          h = {
            cwd: path.resolve(m.cwd),
            changed: st.ctimeMs,
            id: hash(m.id),
            role: roleName(m.source?.subagent?.thread_spawn?.agent_path),
            parent: m.source?.subagent?.thread_spawn?.parent_thread_id,
            pos: end + 1,
          };
          headers.set(key, h);
        }
        const group = groups[roots.indexOf(h.cwd)];
        if (!group) continue;
        const tail = (p: number) =>
          hash(
            read(fd, Math.max(0, p - 512), Math.min(512, p)).toString("base64"),
          );
        const k = key + h.id + hash(h.cwd),
          old: any = get.get(k);
        let pos =
          old && old.pos <= st.size && tail(old.pos) === old.tail
            ? old.pos
            : h.pos;
        const events = pos === h.pos ? [] : JSON.parse(old.data);
        if (pos < st.size) {
          pos = lines(fd, pos, st.size, events);
          save.run(k, pos, JSON.stringify(events), tail(pos));
        }
        group.set(h.id, {
          id: h.id,
          role: h.role,
          parent: h.parent ? hash(h.parent) : undefined,
          events,
        });
      } catch {
        gaps++;
      } finally {
        if (fd !== undefined) fs.closeSync(fd);
      }
    }
    return groups.map((g, i) => ({
      name: path.basename(roots[i]),
      gaps,
      nodes: world([...g.values()]).map((n) => ({
        ...n,
        role: g.get(n.id)?.role,
      })),
    }));
  } finally {
    db.close();
  }
}
