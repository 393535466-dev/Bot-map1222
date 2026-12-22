import { overview } from "./dashboard";
import React, { useState, useEffect, useRef, useLayoutEffect } from "react";
import { createRoot } from "react-dom/client";
import { layout, paint } from "./map";
const token = location.hash.slice(1) || sessionStorage.botmap;
if (token) {
  sessionStorage.botmap = token;
  history.replaceState(null, "", "/");
}
const clock = (t) =>
  t ? new Date(t).toLocaleTimeString("zh-CN", { hour12: false }) : "—";
const title = (p, i) =>
  p.role
    ? p.role
    : p.parent
      ? "协作员 " + String(i + 1).padStart(2, "0")
      : "指挥部 " + String(i + 1).padStart(2, "0");
const status = (p) =>
  p.state === "进行中" && Date.now() - p.at > 120000 ? "暂无新事件" : p.state;
function App() {
  const [snap, set] = useState(null),
    [live, connect] = useState(false),
    [idx, change] = useState(0),
    [pick, select] = useState(""),
    [paused, pause] = useState(false),
    [zoom, scale] = useState(1),
    [pan, move] = useState({ x: 0, y: 0 }),
    [positions, place] = useState([]),
    [tick, refresh] = useState(0),
    [history, replay] = useState(false);
  const canvas = useRef(null),
    drag = useRef(null);
  useEffect(() => {
    function open() {
      if (!token) return;
      const ws = new WebSocket("ws://" + location.host + "/live", token);
      ws.onmessage = (e) => {
        set(JSON.parse(e.data));
        connect(true);
      };
      ws.onclose = () => {
        connect(false);
        setTimeout(open, 2000);
      };
    }
    open();
    window.addEventListener("resize", () => refresh(Date.now()));
    setInterval(() => refresh(Date.now()), 15000);
  }, []);
  const project = snap?.data[idx],
    nodes = project?.nodes || [],
    plots = layout(nodes);
  const current =
    plots.find((p) => p.id === pick) ||
    plots.find((p) => p.state === "进行中") ||
    plots[0];
  const { steps, done, phase, percent, next } = overview(
    project?.plan,
    idx === 0 && !project?.planError ? snap?.steps || [] : [],
  );
  const [expanded, expand] = useState(false);
  const issues = plots.filter((p) => p.errors && p.state === "进行中");
  useLayoutEffect(() => {
    if (!canvas.current) return;
    const map = paint(
      canvas.current,
      plots,
      select,
      current?.id,
      paused,
      pan,
      zoom,
      history,
    );
    place(map.positions);
    return map.stop;
  }, [snap, idx, pick, paused, pan, zoom, tick, history]);
  const reset = () => {
    move({ x: 0, y: 0 });
    scale(1);
  };
  const choose = (p) => {
    select(p.id);
    const pt = positions[plots.indexOf(p)];
    if (pt)
      move({
        x: pan.x + canvas.current.clientWidth / 2 - pt[0],
        y: pan.y + canvas.current.clientHeight / 2 - pt[1] - 60,
      });
  };
  if (!snap)
    return (
      <h3>
        {token ? "连接本机 Codex 记录中…" : "请使用 npm start 输出的完整链接"}
      </h3>
    );
  const action = current?.feed[0]?.label || "暂无活动";
  return (
    <>
      <header>
        <strong>
          <span>◆</span> BOT MAP
        </strong>
        <select
          aria-label="项目岛屿"
          value={idx}
          onChange={(e) => {
            change(+e.target.value);
            expand(false);
            select("");
            reset();
          }}
        >
          {snap.data.map((v, i) => (
            <option key={i} value={i}>
              {v.name} 岛 · {v.nodes.length} 位
            </option>
          ))}
        </select>
        <small className={live && snap.available ? "ok" : "warn"}>
          ●{" "}
          {live
            ? snap.available
              ? "Codex 已连接"
              : "未找到会话目录"
            : "连接中断 · 重连中"}
        </small>
      </header>
      <main>
        <section>
          <div className="summary">
            <div className="row">
              <small>
                {project.plan?.title ||
                  (project.planError
                    ? "计划读取失败"
                    : steps.length
                      ? "本机手动清单"
                      : "当前项目")}
              </small>
              {steps.length > 0 && (
                <button
                  className="toggle"
                  aria-expanded={expanded}
                  onClick={() => expand(!expanded)}
                >
                  {expanded ? "收起任务 ▴" : "查看任务 ▾"}
                </button>
              )}
            </div>
            <div className="row">
              <b>{phase}</b>
              <span className="percent">
                {percent === null ? "完成度未知" : percent + "%"}
              </span>
            </div>
            {steps.length > 0 && (
              <>
                <div className="meter">
                  <div style={{ width: percent + "%" }} />
                </div>
                <div className="row">
                  <small>
                    {done} / {steps.length} 项已完成
                  </small>
                  <small>
                    {project.plan ? "自动同步计划勾选" : "手动确认"}
                  </small>
                </div>
                {expanded && (
                  <div className="checklist">
                    {steps.map(([name, checked], i) => (
                      <div
                        key={i}
                        className={
                          checked ? "checked" : i === next ? "next" : ""
                        }
                      >
                        {checked ? "✓ " : i === next ? "▶ " : "○ "}
                        {name}
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>
          <div
            className="world"
            onPointerDown={(e) => {
              if (e.target === canvas.current) {
                drag.current = [e.clientX - pan.x, e.clientY - pan.y];
                e.currentTarget.setPointerCapture(e.pointerId);
              }
            }}
            onPointerMove={(e) => {
              if (drag.current)
                move({
                  x: e.clientX - drag.current[0],
                  y: e.clientY - drag.current[1],
                });
            }}
            onLostPointerCapture={() => (drag.current = null)}
          >
            <canvas ref={canvas} />
            {plots.map((p, i) => (
              <button
                key={p.id}
                style={{ left: positions[i]?.[0], top: positions[i]?.[1] }}
                className={
                  "tag " +
                  (p === current ? "selected " : "") +
                  (issues.includes(p) ? "alert" : "")
                }
                onClick={() => select(p.id)}
              >
                {title(p, i)}
                <small>{issues.includes(p) ? "! 有失败记录" : status(p)}</small>
              </button>
            ))}
            {!plots.length && (
              <div className="empty">等待此目录的 Codex 会话</div>
            )}
            <div className="tools">
              <button onClick={() => scale(Math.max(0.3, zoom - 0.2))}>
                −
              </button>
              <button onClick={reset}>复位</button>
              <button onClick={() => scale(Math.min(3, zoom + 0.2))}>＋</button>
              <button onClick={() => pause(!paused)}>
                {paused ? "继续" : "暂停动画"}
              </button>
              {plots.some((p) => p.messages > 0) && (
                <button onClick={() => replay(!history)}>
                  {history ? "结束回放" : "回放交流"}
                </button>
              )}
            </div>
          </div>
          <footer>
            <i>●</i> {plots.length} 座建筑　
            {plots.filter((p) => p.road >= 0).length} 条道路　
            {plots.reduce((a, p) => a + p.messages, 0)} 次互动{" "}
            {project.gaps > 0 && " · 读取有缺口"}
          </footer>
        </section>
        <aside>
          <div className="row">
            <b>岛上成员</b>
            <small>{plots.length} AGENTS</small>
          </div>
          <nav>
            {[...plots]
              .sort(
                (a, b) =>
                  Number(b.state === "进行中") - Number(a.state === "进行中"),
              )
              .map((p) => (
                <button
                  className={current === p ? "active" : ""}
                  key={p.id}
                  onClick={() => choose(p)}
                >
                  <span>
                    {title(p, plots.indexOf(p))}
                    <small className="work">
                      {p.work || p.feed[0]?.label || "暂无活动"}
                    </small>
                  </span>
                  <small>{status(p)}</small>
                </button>
              ))}
          </nav>
          {current && (
            <>
              <div className="row">
                <b>{current.work || action}</b>
                <small>{status(current)}</small>
              </div>
              <p>
                最近记录 {clock(current.at)}　·　已结束 {current.done} /{" "}
                {current.turns} 轮　 ·　
                {current.actions} 次活动
              </p>
              {current.parent && (
                <p>
                  上级　
                  {current.road < 0
                    ? "未关联"
                    : title(plots[current.road], current.road)}
                  　 ·　 {current.messages} 次互动
                </p>
              )}
              <article className={current.errors ? "problem" : ""}>
                <b>
                  {current.errors
                    ? current.state !== "进行中"
                      ? "历史失败"
                      : current.errors >= 3
                        ? "疑似卡点"
                        : "命令曾失败"
                    : issues.length
                      ? "其他成员有失败记录"
                      : "未发现明确卡点"}
                </b>
                {current.errors ? (
                  <p>
                    {current.reason} 同一命令失败 {current.errors} 次，退出码{" "}
                    {current.code}
                    。请回到 Codex
                    核对命令输出，确认是否为预期测试失败。未确认下游影响。
                  </p>
                ) : (
                  <p>
                    {issues.length ? (
                      <button onClick={() => choose(issues[0])}>
                        定位失败记录 →
                      </button>
                    ) : (
                      "只依据已落盘事件判断。静默不代表卡住。"
                    )}
                  </p>
                )}
              </article>
              <b>最近动态</b>
              {current.feed.map((e, i) => (
                <div className="event" key={i}>
                  <small>{clock(e.at)}</small>
                  {e.label}
                </div>
              ))}
            </>
          )}
        </aside>
      </main>
    </>
  );
}
createRoot(document.getElementById("root")).render(<App />);
