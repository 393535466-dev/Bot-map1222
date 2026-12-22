// @ts-nocheck
import { OrthographicCamera, Vector3 } from "three";
export function layout(nodes) {
  const plots = [
    [-2, 2],
    [2, -2],
    [3, 4],
    [-4, -3],
    [6, 0],
    [0, 7],
    [-7, 0],
    [0, -7],
  ];
  for (let r = 2; plots.length < nodes.length; r++)
    for (let i = -r; i <= r; i++)
      for (let j = -r; j <= r; j++)
        if (Math.max(Math.abs(i), Math.abs(j)) === r)
          plots.push([i * 5, j * 5]);
  return nodes.map((n, i) => ({
    ...n,
    x: plots[i][0],
    y: plots[i][1],
    road: nodes.findIndex((a) => a.id === n.parent),
  }));
}
export function paint(
  canvas,
  plots,
  onSelect,
  selected,
  paused,
  pan,
  zoom,
  history,
) {
  const ctx = canvas.getContext("2d");
  const w = canvas.clientWidth,
    h = canvas.clientHeight;
  canvas.width = w * 2;
  canvas.height = h * 2;
  const scale =
    Math.min(
      w / (plots.length < 3 ? 800 : 1050),
      h / (plots.length < 3 ? 490 : 605),
    ) * zoom;
  const camera = new OrthographicCamera(-1, 1, 1, -1, 0.1, 500);
  camera.position.set(100, 81.65, 100);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld();
  const v = new Vector3();
  const proj = (x, y, z = 0) => {
    v.set(x, z / 41.65, y).project(camera);
    return [v.x * 48, -v.y * 48];
  };
  const colors = [
    "#719545",
    "#f3a244",
    "#3294b4",
    "#896ac6",
    "#32a28c",
    "#e78546",
    "#d0698c",
    "#5274ac",
    "#b49249",
    "#8a9367",
  ];
  let t = 0,
    fixed = true;
  function poly(a, col) {
    ctx.beginPath();
    a.forEach(([x, y]) => ctx.lineTo(x, y));
    ctx.closePath();
    ctx.fillStyle = col;
    ctx.fill();
  }
  function shade(col, f) {
    return (
      "#" +
      col
        .slice(1)
        .match(/../g)
        .map((s) =>
          Math.min(255, Math.round(parseInt(s, 16) * f))
            .toString(16)
            .padStart(2, "0"),
        )
        .join("")
    );
  }
  function box(x, y, w, d, z, h, col) {
    let a = x - w / 2,
      b = x + w / 2,
      l = y - d / 2,
      m = y + d / 2,
      H = z + h,
      A = proj(a, m, H),
      B = proj(b, m, H),
      C = proj(b, l, H);
    poly([A, B, proj(b, m, z), proj(a, m, z)], shade(col, 0.82));
    poly([B, C, proj(b, l, z), proj(b, m, z)], shade(col, 0.65));
    poly([A, B, C, proj(a, l, H)], col);
  }
  function stroke(a, b, w, col) {
    ctx.beginPath();
    ctx.moveTo(...a);
    ctx.lineTo(...b);
    ctx.lineWidth = w;
    ctx.strokeStyle = col;
    ctx.stroke();
  }
  function dot(x, y, r, col) {
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, 7);
    ctx.fill();
  }
  function shadow(x, y, s) {
    let [u, v] = proj(x, y);
    ctx.fillStyle = "#25331430";
    ctx.beginPath();
    ctx.ellipse(u - s * 0.38, v, s, s * 0.42, 0, 0, 7);
    ctx.fill();
  }
  function tree(x, y, s) {
    shadow(x, y, 18 * s);
    box(x, y, 0.15, 0.15, 0, 17 * s, "#996239");
    for (let k = 0; k < 3; k++) {
      let w = (0.58 - k * 0.14) * s;
      box(
        x,
        y,
        w,
        w,
        (11 + k * 11) * s,
        13 * s,
        ["#46863c", "#6ca52e", "#97c741"][k],
      );
    }
  }
  function house(x, y, i) {
    let col = colors[i % 10],
      h = [46, 32, 55, 36, 45, 34][i] || 32;
    shadow(x, y, 61);
    box(x, y, 1.95, 1.85, 0, 5, "#ebe6d5");
    box(x, y, 1.55, 1.35, 5, h, "#fff9e7");
    for (let k of [-0.52, 0, 0.52]) {
      box(x + k, y + 0.68, 0.31, 0.04, 12, 15, "#4e7884");
      box(x + k, y + 0.71, 0.34, 0.05, 11, 2, "#faf2cb");
      box(x + 0.79, y + k * 0.75, 0.04, 0.28, 12, 18, "#486878");
    }
    box(x, y + 0.72, 0.36, 0.07, 5, 22, col);
    box(x, y + 0.84, 0.56, 0.34, 26, 4, col);
    box(x, y, 1.72, 1.52, h + 5, 6, col);
    if (i % 3 === 1) {
      let p = (a, b, z) => proj(x + a, y + b, h + 11 + z);
      poly(
        [p(-0.86, 0.76, 0), p(0.86, 0.76, 0), p(0.86, 0, 23), p(-0.86, 0, 23)],
        col,
      );
      poly([p(0.86, 0.76, 0), p(0.86, 0, 23), p(0.86, -0.76, 0)], "#fff1cf");
    } else {
      box(x, y, 0.96, 0.86, h + 11, 9, "#f7f8ed");
      if (i === 2) {
        for (let j = 0; j < 3; j++)
          box(x, y, 0.75, 0.68, h + 20 + j * 6, 4, "#547783");
      } else {
        box(x, y, 0.06, 0.06, h + 20, 29, "#58645f");
        box(x + 0.24, y, 0.48, 0.04, h + 35, 13, col);
      }
    }
    if (i % 3 === 1)
      for (let j = -2; j <= 2; j++)
        box(x + j * 0.27, y + 0.81, 0.27, 0.37, 30, 5, j % 2 ? col : "#fffbe8");
    if (plots[i].errors && plots[i].state === "进行中") {
      let [u, v] = proj(x, y, h + 54);
      dot(u, v, 15 + 5 * Math.sin(t * 5), "#ff4e3233");
      dot(u, v, 11, "#ea4926");
      ctx.fillStyle = "white";
      ctx.font = "bold 17px system-ui";
      ctx.fillText("!", u - 3, v + 6);
    }
  }
  function walk(path, f) {
    let n = path.length - 1,
      q = Math.min(n - 0.00001, f * n),
      k = Math.floor(q);
    return path[k].map((v, i) => v + (path[k + 1][i] - v) * (q - k));
  }
  function bot(x, y, i, moving) {
    let col = colors[i % 10],
      s = Math.sin(t * 12 + i) * 3;
    shadow(x, y, 13);
    for (let k of [-1, 1])
      box(
        x + 0.09 * k,
        y,
        0.12,
        0.14,
        moving ? Math.max(0, k * s) : 0,
        7,
        "#33434a",
      );
    let z = moving ? Math.abs(s) : Math.sin(t * 3) * 0.8;
    box(x, y, 0.29, 0.24, 6 + z, 11, col);
    box(x, y, 0.34, 0.31, 15 + z, 13, "#ffe2b4");
    box(x, y, 0.39, 0.36, 26 + z, 5, col);
    for (let k of [-1, 1]) {
      box(x + k * 0.08, y + 0.16, 0.04, 0.02, 20 + z, 3, "#343932");
      box(x + k * 0.19, y, 0.09, 0.13, 8 + s * k, 7, col);
    }
    if (moving) box(x + 0.11, y + 0.24, 0.23, 0.19, 9 + z, 8, "#fff4cb");
  }
  const layer = document.createElement("canvas");
  layer.width = w * 2;
  layer.height = h * 2;
  function transform() {
    ctx.setTransform(
      2 * scale,
      0,
      0,
      2 * scale,
      w + pan.x * 2,
      h + pan.y * 2 + 32 * scale,
    );
  }
  transform();
  let seed = 23;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const size =
    plots.length < 3
      ? 6
      : plots.length <= 8
        ? 9
        : Math.ceil(Math.sqrt(plots.length) / 2) * 5 + 4;
  for (let s = -2 * size; s <= 2 * size; s++)
    for (let x = -size; x <= size; x++) {
      const y = s - x;
      if (Math.abs(y) > size) continue;
      const near = plots.some((p) => Math.hypot(p.x - x, p.y - y) < 2);
      if (
        !near &&
        Math.abs(x / size) ** 3 + Math.abs(y / size) ** 3 > 1 + random() * 0.24
      )
        continue;
      const water =
        !near &&
        ((x - 3) ** 2 + (y - 3) ** 2 < 4.1 ||
          (x + 3) ** 2 + (y + 4) ** 2 < 2.6);
      box(x, y, 1.005, 1.005, -32, 22, "#b5864a");
      box(
        x,
        y,
        1,
        1,
        -10,
        water ? 4 : 10,
        water
          ? "#78d5db"
          : ["#add158", "#b7d954", "#accc48", "#a6ce50", "#b4d455"][
              Math.floor(random() * 5)
            ],
      );
      if (water) box(x, y, 0.4, 0.05, -6, 1, "#bcf2ee");
      else if (!near && random() < 0.24)
        for (let j = 0; j < 3; j++)
          box(
            x + random() * 0.5,
            y + random() * 0.4,
            0.09,
            0.08,
            0,
            4,
            j ? "#fffcd6" : "#ff9936",
          );
    }
  const routes = plots.map((p) => {
    const b = plots[p.road];
    return b
      ? [
          [p.x, p.y],
          [p.x, b.y],
          [b.x, b.y],
        ]
      : [
          [p.x, p.y],
          [p.x, p.y + 1.6],
        ];
  });
  function pathLine(path, width, color) {
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    ctx.beginPath();
    path.forEach((a) => ctx.lineTo(...proj(...a)));
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
  }
  for (const [width, col] of [
    [28, "#b59662"],
    [25, "#ead8ad"],
    [2, "#fff8dc"],
  ]) {
    if (width === 2) ctx.setLineDash([7, 8]);
    routes.forEach((path) => pathLine(path, width, col));
    ctx.setLineDash([]);
  }
  for (let j = 0; j < 55; j++) {
    const x = random() * 11 - 5.5,
      y = random() * 11 - 5.5;
    if (
      Math.abs(x) ** 3 + Math.abs(y) ** 3 > 200 ||
      Math.hypot(x - 3, y - 3) < 2.5 ||
      Math.hypot(x + 3, y + 4) < 2 ||
      plots.some((p) => Math.hypot(x - p.x, y - p.y) < 2) ||
      routes.some((path) =>
        path.some(
          ([a, b], i) => (i && Math.abs(x - a) < 0.6) || Math.abs(y - b) < 0.55,
        ),
      )
    )
      continue;
    tree(x, y, 0.52 + random() * 0.72);
  }
  for (const [x, y] of [
    [-1, 4],
    [3, 0],
    [-2, -3],
    [5, -1],
  ]) {
    box(x, y, 0.07, 0.07, 0, 26, "#45564c");
    box(x, y, 0.17, 0.17, 26, 6, "#fff4bd");
    box(x, y, 0.22, 0.22, 32, 2, "#516552");
  }
  // Island workshop and wind turbine
  box(-4, 0, 0.42, 0.46, 0, 66, "#fffbe8");
  layer.getContext("2d").drawImage(canvas, 0, 0);
  let raf,
    last = -100;
  function draw(now) {
    raf = requestAnimationFrame(draw);
    if (now - last < 40 || (paused && last >= 0)) return;
    last = now;
    t = paused ? 0 : now / 1000;
    ctx.resetTransform();
    ctx.clearRect(0, 0, 2 * w, 2 * h);
    ctx.drawImage(layer, 0, 0);
    transform();
    const [cx, cy] = proj(-4, 0.15, 65);
    for (let k = 0; k < 4; k++) {
      const a = t * 0.65 + (k * Math.PI) / 2;
      stroke(
        [cx, cy],
        [cx + Math.cos(a) * 31, cy + Math.sin(a) * 31],
        6,
        "#fffdf5",
      );
    }
    dot(cx, cy, 5, "#df9438");
    const jobs = [];
    plots.forEach((p, i) => {
      const active = p.state === "进行中" && Date.now() - p.at < 120000;
      const route = routes[i];
      if (p.road >= 0 && (p.id === selected || plots[p.road].id === selected)) {
        ctx.setLineDash([4, 9]);
        ctx.lineDashOffset = -t * 15;
        pathLine(route, 4, p.errors ? "#ef5a35" : "#518963");
        ctx.setLineDash([]);
      }
      jobs.push([p.x + p.y, () => house(p.x, p.y, i)]);
      let x = p.x + 0.35,
        y = p.y + 1.3;
      if (active) {
        const [a, b] = route;
        const d = Math.sin(t * 0.93) * 0.5 + 0.5;
        y = a[1] + (b[1] - a[1]) * (0.32 + d * 0.48);
        if (!p.parent) y = a[1] + 1.3 + d * 0.52;
        x = p.x + 0.38;
      }
      jobs.push([x + y, () => bot(x, y, i, active)]);
      if (p.errors && p.state === "进行中") {
        box(p.x + 0.88, p.y + 1, 0.08, 0.08, 0, 19, "#694834");
        box(p.x + 0.88, p.y + 1, 0.5, 0.08, 12, 9, "#f5643f");
      }
    });
    jobs.sort((a, b) => a[0] - b[0]).forEach((j) => j[1]());
    plots.forEach((p, i) => {
      if (!history) return;
      for (const peer of p.peers) {
        const j = plots.findIndex((q) => q.id === peer);
        if (j < 0) continue;
        const route =
          p.road === j
            ? routes[i]
            : plots[j].road === i
              ? [...routes[j]].reverse()
              : [
                  [p.x, p.y],
                  [plots[j].x, plots[j].y],
                ];
        const [x, y] = walk(route, Math.min(0.999, (t / 6) % 1));
        const [a, b] = proj(x, y, 24);
        ctx.fillStyle = "#fff";
        ctx.fillRect(a - 10, b - 6, 20, 13);
        stroke([a - 10, b - 6], [a, b + 1], 2, "#de9438");
        stroke([a, b + 1], [a + 10, b - 6], 2, "#de9438");
      }
    });
  }
  draw(performance.now());
  return {
    positions: plots.map((p, i) => {
      const [x, y] = proj(p.x, p.y, 108);
      return [w / 2 + pan.x + x * scale, h / 2 + pan.y + (y + 32) * scale];
    }),
    stop: () => cancelAnimationFrame(raf),
  };
}
