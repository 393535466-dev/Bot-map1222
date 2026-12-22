import { readPlan } from "./progress.ts";
import { stepsFor } from "./events.ts";
import http from "node:http";
import { randomBytes } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { WebSocketServer } from "ws";
import { scan } from "./reader.ts";
const local = ".local";
fs.mkdirSync(local, { recursive: true, mode: 0o700 });
const token = process.env.BOTMAP_TOKEN || randomBytes(24).toString("hex"),
  port = Number(process.env.PORT || 4317);
let host = "";
const roots = [
  ...new Set(
    (process.argv.length > 2 ? process.argv.slice(2) : ["."]).map((p) =>
      fs.realpathSync(p),
    ),
  ),
];
const dir = path.join(
  process.env.CODEX_HOME || path.join(os.homedir(), ".codex"),
  "sessions",
);
const server = http.createServer((req, res) => {
  const files = {
    "/": ["index.html", "text/html; charset=utf-8"],
    "/app.js": ["dist/app.js", "application/javascript"],
    "/style.css": ["style.css", "text/css"],
  };
  if (req.headers.host !== host || !Object.hasOwn(files, req.url!))
    return res.writeHead(404).end();
  const [file, mime] = files[req.url as keyof typeof files];
  res.writeHead(200, {
    "Content-Type": mime,
    "Cache-Control": "no-store",
    "Content-Security-Policy":
      "default-src 'self'; connect-src ws://" +
      host +
      "; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'",
  });
  res.end(fs.readFileSync(file));
});
const wss = new WebSocketServer({ noServer: true });
let snapshot = "";
server.on("upgrade", (req, socket, head) => {
  if (
    req.headers.host !== host ||
    req.headers.origin !== "http://" + host ||
    req.headers["sec-websocket-protocol"] !== token ||
    req.url != "/live"
  )
    return socket.destroy();
  wss.handleUpgrade(req, socket, head, (ws) => {
    ws.on("error", () => ws.terminate());
    ws.send(snapshot);
  });
});
function poll() {
  const data = scan(dir, roots, local + "/cache-v4").map((project, i) => {
    let plan = null;
    try {
      plan = readPlan(roots[i]);
    } catch {
      return { ...project, plan, planError: true };
    }
    return { ...project, plan };
  });
  let steps = [];
  try {
    steps = stepsFor(
      JSON.parse(fs.readFileSync(local + "/steps.json", "utf8")),
    );
  } catch {}
  const next = JSON.stringify({ data, steps, available: fs.existsSync(dir) });
  if (next !== snapshot) {
    snapshot = next;
    for (const ws of wss.clients) if (ws.readyState === 1) ws.send(next);
  }
}
poll();
server.listen(port, "127.0.0.1", () => {
  const address = server.address();
  if (!address || typeof address === "string")
    throw Error("Missing local port");
  host = "127.0.0.1:" + address.port;
  const url = "http://" + host + "/#" + token;
  fs.writeFileSync(local + "/url", url, { mode: 0o600 });
  console.log(url);
  setInterval(poll, 900);
});
