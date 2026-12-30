const $ = (id) => document.getElementById(id);
let ctx, pen, hd;
function useCanvas(error) {
  if (error) console.warn("回声大陆已切换到像素地图", error);
  const old = $("view");
  const canvas = old.cloneNode(false);
  canvas.width = 480;
  canvas.height = 260;
  canvas.dataset.renderer = "canvas";
  old.replaceWith(canvas);
  hd?.dispose();
  hd = null;
  ctx = pen = canvas.getContext("2d");
}

// Keep the map, emblems and movement independent of WebGL availability.
try {
  const { createIslandView } = await import("./island-hd.js");
  hd = createIslandView($("view"));
  $("view").dataset.renderer = "webgl";
  $("view").addEventListener("webglcontextlost", () => useCanvas(), { once: true });
} catch (error) {
  useCanvas(error);
}
const ink = "#212138",
  gold = "#ffda82",
  cream = "#fff0bd",
  red = "#e95743";
function box(x, y, w, h, c) {
  pen.fillStyle = c;
  pen.fillRect(Math.round(x), Math.round(y), w, h);
}
function line(x, y, X, Y, c) {
  const n = Math.max(Math.abs(X - x), Math.abs(Y - y), 1);
  for (let i = 0; i <= n; i++) box(x + ((X - x) * i) / n, y + ((Y - y) * i) / n, 1, 1, c);
}
function oval(x, y, w, h, c) {
  for (let i = -h; i <= h; i++) {
    let r = Math.round(w * Math.sqrt(1 - (i / h) ** 2));
    box(x - r, y + i, 2 * r + 1, 1, c);
  }
}
function glow(x, y) {
  for (let i = 3; i > 0; i--) oval(x, y, i * 5, i * 4, "#ffb54324");
  box(x - 2, y - 2, 5, 5, cream);
}
function hero(x, y, step) {
  oval(x, y, 8, 2, "#28253780");
  box(x - 5, y - 5, 4, 5 + step, ink);
  box(x + 1, y - 5, 4, 5 - step, ink);
  box(x - 6, y - 12, 12, 9, ink);
  box(x - 5, y - 11, 10, 7, "#dd8236");
  box(x - 3, y - 10, 8, 5, gold);
  box(x - 9, y - 9, 4, 3, ink);
  box(x - 10, y - 10, 6, 3, red);
  box(x - 6, y - 13, 12, 4, ink);
  box(x - 5, y - 12, 11, 3, red);
  box(x - 6, y - 21, 13, 10, ink);
  box(x - 5, y - 20, 11, 8, "#854432");
  box(x - 2, y - 18, 8, 6, "#ffc28a");
  box(x - 1, y - 17, 1, 3, ink);
  box(x + 4, y - 17, 1, 3, ink);
  box(x, y - 14, 2, 1, "#f68e69");
  box(x - 8, y - 21, 18, 3, ink);
  box(x - 6, y - 24, 13, 4, ink);
  box(x - 4, y - 26, 9, 3, ink);
  box(x - 4, y - 25, 9, 5, "#f8963f");
  box(x - 5, y - 23, 11, 3, "#ffba49");
  box(x - 7, y - 21, 16, 2, gold);
  box(x + 1, y - 24, 3, 1, cream);
}
pen = $("face").getContext("2d");
if (!hd) hero(15, 30, 0);
pen = ctx;
function tree(x, y, h) {
  oval(x, y, 10, 3, "#24384377");
  box(x - 2, y - 15, 5, 15, "#532f3e");
  for (let j = 0; j < 3; j++)
    for (let i = 0; i < h / 2; i++) {
      let w = Math.floor(i * 0.55) + 1,
        top = y - h + j * 9 + i;
      box(x - w, top, w * 2 + 1, 1, ink);
      box(x - w + 1, top, w * 2 - 1, 1, ["#1c4347", "#205551", "#287065"][j]);
      box(x - w + 1, top, Math.ceil(w * 0.7), 1, ["#337d6b", "#438d6d", "#6ba365"][j]);
      if (i % 4 === 0) box(x + w - 3, top, 3, 1, "#142f41");
    }
}
function cabin(x, y, bright) {
  oval(x + 1, y - 2, 36, 10, "#35324877");
  box(x - 24, y - 35, 49, 36, ink);
  box(x - 22, y - 34, 29, 32, "#e79b62");
  box(x + 7, y - 34, 16, 32, "#9a4d45");
  for (let i = 0; i < 6; i++) {
    box(x - 22, y - 4 - i * 5, 29, 1, "#c17151");
    box(x + 7, y - 4 - i * 5, 16, 1, "#783b42");
  }
  box(x + 11, y - 56, 9, 23, ink);
  box(x + 12, y - 55, 6, 21, "#99584b");
  box(x + 10, y - 57, 10, 3, "#ed9660");
  for (let i = 0; i < 25; i++) {
    const l = x - 9 - i * 0.78,
      w = Math.ceil(i * 1.56);
    box(l - 1, y - 50 + i, w + 23, 2, ink);
    box(l, y - 50 + i, w + 1, 1, "#ffb869");
    box(l + w, y - 50 + i, 20, 1, i % 6 === 0 ? "#833941" : "#bc4842");
    box(l + w, y - 50 + i, 3, 1, "#ff8351");
    box(l, y - 50 + i, 2, 1, "#ae4640");
  }
  box(x - 2, y - 20, 9, 19, ink);
  box(x, y - 18, 5, 16, "#693843");
  box(x + 3, y - 10, 1, 2, gold);
  box(x - 20, y - 21, 15, 14, ink);
  box(x - 18, y - 19, 11, 10, bright ? gold : "#374762");
  if (bright) glow(x - 13, y - 14);
  box(x - 13, y - 19, 1, 10, "#9b5242");
  box(x - 18, y - 15, 11, 1, "#9b5242");
  box(x - 21, y - 8, 17, 2, "#814143");
  box(x - 4, y - 1, 13, 3, "#f0b176");
}
function boat(x, y, flash) {
  oval(x, y + 1, 22, 2, "#27304e88");
  box(x - 16, y - 6, 33, 5, ink);
  box(x - 12, y - 2, 22, 3, ink);
  box(x - 15, y - 6, 30, 2, "#c05043");
  box(x - 9, y - 14, 15, 8, ink);
  box(x - 8, y - 13, 13, 6, "#eab174");
  box(x - 6, y - 12, 4, 4, "#39405a");
  box(x, y - 12, 4, 4, "#39405a");
  box(x - 11, y - 15, 19, 2, "#fdf0b8");
  box(x + 9, y - 21, 2, 15, ink);
  box(x + 11, y - 21, 8, 4, red);
  if (flash) glow(x - 12, y - 10);
}
const W = 480,
  H = 260,
  tw = 24,
  th = 16,
  cx = 240,
  cy = 142;
const palette = {
  sea: "#357f9d",
  water: "#47a8b2",
  pool: "#479cb1",
  falls: "#59bccc",
  spring: "#76d8c6",
  path: "#d3ad69",
  meadow: "#8bb65b",
  flowers: "#a5c95c",
  sand: "#e6c27b",
  shoal: "#d4b16e",
  bank: "#b6bc73",
  marsh: "#569878",
  forest: "#498361",
  snow: "#c8dfd7",
  rock: "#929590",
  cave: "#41435a",
  dry: "#be8852",
};
const atlas = new Map();
let state,
  field,
  frame,
  move,
  hit = [],
  hover;
const xOf = (p) => p % field.size,
  yOf = (p) => Math.floor(p / field.size);
function point(p, cam) {
  return [cx + Math.round((xOf(p) - cam[0]) * tw), cy + Math.round((yOf(p) - cam[1]) * th)];
}
function water(t) {
  return ["pool", "water", "sea", "spring", "falls"].includes(t) || (t === "shoal" && field.high);
}
function ground([p, icon, prop, item, growth, wet], x, y, t) {
  const k = atlas.get(p);
  const n = ((p * 137) ^ (((p + 1023) * 37321) >>> 3)) >>> 0;
  const X = x - 12,
    Y = y - 8;
  const sea = water(k);
  const c = sea && k === "shoal" ? palette.sea : palette[k] || "#3b6259";
  box(X, Y, 24, 16, c);
  if (sea) {
    for (let i = 0; i < 3; i++) {
      const u = ((n % 17) + i * 7 + Math.floor(t / (460 + i * 90))) % 18;
      box(X + u, Y + ((n + i * 7) % 15), 3 + ((n + i) % 4), 1, i === 2 ? "#b5f1cf99" : "#184d7b55");
    }
    for (const [d, dx, dy, w, h] of [
      [-field.size, 0, 0, 24, 2],
      [field.size, 0, 14, 24, 2],
      [-1, 0, 0, 2, 16],
      [1, 22, 0, 2, 16],
    ]) {
      if (atlas.has(p + d) && !water(atlas.get(p + d))) {
        box(X + dx, Y + dy, w, h, "#8ed9c5");
        box(X + dx, Y + dy, w > 2 ? 14 : 1, h > 2 ? 10 : 1, "#fff5bf");
      }
    }
  } else {
    for (let i = 0; i < 7; i++) {
      const dx = ((n >> i) + i * 57) % 20,
        dy = ((n >> i) + i * 11) % 15;
      box(X + dx, Y + dy, (i % 4) + 1, 1, i % 3 ? "#203b3221" : "#fff6ab4d");
    }
    if (k === "meadow" || k === "flowers" || k === "forest" || k === "bank") {
      for (let j = 0; j < 2; j++) {
        const u = X + 3 + ((n + 8 * j) % 17),
          v = Y + 4 + (((n >>> 6) + j * 8) % 11);
        box(u, v - 2, 1, 3, "#366f4477");
        box(u + 1, v - 1, 1, 2, "#c7d96f");
        if (k === "flowers" || n % 13 === 0) box(u - 1, v - 3, 3, 2, ["#fff2bf", "#f09674", "#ffc146"][n % 3]);
      }
    }
    if (k === "marsh")
      for (let j = 0; j < 3; j++) {
        box(X + j * 7, Y + 4 + j * 4, 9, 2, "#6fb4a1");
        box(X + j * 7 + 2, Y + j * 4, 1, 5, "#285e4d");
      }
    if (k === "path") oval(x, y, 12, 6, "#e3c181");
    if(k==="sand" && atlas.get(p-field.size)==="meadow"){
      for(let i=0;i<24;i+=3){
        const h=(n>>>i)%5;
        box(X+i,Y,3,h,palette.meadow);
        box(X+i,Y+h,3,1,"#cba261");
      }
    }
  }
  if (growth && !sea) {
    box(X, Y, 24, 16, growth === 1 ? "#5ba66188" : "#49a952bf");
    for (let i = 0; i < 5; i++) {
      const u = X + 3 + ((n + i * 11) % 18),
        v = Y + 4 + (((n >>> 5) + i * 7) % 12);
      box(u - 1, v, 3, 3, "#307e46");
      if (growth === 2) {
        const petals = ["#fff3b1", "#ff8a8b", "#ffb842", "#f1cdff"][(n + i) % 4];
        box(u - 2, v - 2, 5, 2, petals);
        box(u - 1, v - 3, 3, 4, petals);
        box(u, v - 2, 1, 2, "#fa773d");
      }
    }
  }
  if (prop === "水渠" || prop === "陶管") {
    box(x - 4, y - 8, 8, 16, prop === "陶管" ? "#e77853" : "#805c45");
    box(x - 2, y - 8, 4, 16, wet ? "#6ed9e5" : "#b6875c");
    if (growth)
      for (let i = 0; i < 4; i++) {
        const dx = x + (i % 2 ? 6 : -8),
          dy = y - 5 + i * 3;
        box(dx, dy, 3, 4, "#419246");
        if (growth > 1) box(dx, dy, 3, 2, "#ffb555");
      }
  }
  if (prop === "木桥" || prop === "栈道") {
    box(X, Y + 2, 24, 13, ink);
    for (let i = 0; i < 6; i++) box(X + 4 * i, Y + 3, 3, 10, i % 2 ? "#c58d51" : "#f2bd6a");
  }
  if (prop === "垫石")
    for (const i of [-7, 0, 7]) {
      oval(x + i, y + 1, 4, 3, ink);
      oval(x + i, y, 4, 2, "#e3c8ac");
    }
  if (p === hover) {
    ctx.strokeStyle = "#fff2bdcc";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.ellipse(x, y, 11.5, 7.5, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
}
function stone(x, y) {
  oval(x, y, 7, 3, "#23354566");
  oval(x, y - 3, 6, 4, "#5b6570");
  oval(x - 1, y - 5, 5, 3, "#a0ab9d");
  box(x - 3, y - 7, 5, 1, cream);
}
function lamp(x, y) {
  box(x - 1, y - 21, 3, 21, ink);
  box(x - 4, y - 23, 9, 10, ink);
  box(x - 3, y - 22, 7, 8, "#f89b42");
  glow(x, y - 18);
}
function butterfly(x, y, t) {
  const u = x + Math.round(5 * Math.cos(t / 600)),
    v = y - 10 + Math.round(3 * Math.sin(t / 460));
  const r = 1 + Math.round(Math.abs(Math.sin(t / 140)) * 3);
  for(const d of [-1,1]){
    for(let i=1;i<=r;i++){
      box(u+d*i,v-i,1,4,"#ae4433");
      box(u+d*i,v-i,1,3,i===r?cream:"#ff9d41");
    }
    box(u+d,v+3,1,1,"#bc5733");
    box(u+2*d,v+2,1,2,gold);
  }
  box(u,v,1,4,ink);
}
function drawAnchor(id, x, y, t, w) {
  if (id === "home") {
    cabin(x, y, w.lamp === "home" || w.flower);
    if (w.flower) glow(x + 16, y - 14);
  }
  if (id === "grove") {
    tree(x - 7, y, 39);
    tree(x + 7, y + 3, 32);
  }
  if (id === "garden") {
    box(x - 14, y - 17, 30, 17, ink);
    box(x - 13, y - 16, 28, 14, "#57918a");
    for (let i = 0; i < 12; i++) box(x - i - 3, y - 29 + i, 8 + i * 2, 1, "#aacfae");
    for (const j of [-10, -3, 4, 11]) box(x + j, y - 17, 1, 15, cream);
    if (w.crop !== "empty") box(x, y - 10, 3, 9, "#96db6e");
    if (w.crop === "bloom") glow(x, y - 9);
  }
  if (id === "pool") {
    oval(x, y, 12, 6, "#446978");
    oval(x, y - 1, 10, 4, "#63c2c6");
    if (!w.signal || w.mirror === "pool") {
      box(x - 2, y, 5, 1, cream);
      box(x, y - 2, 1, 5, cream);
    }
  }
  if (id === "nest") {
    tree(x, y, 36);
    oval(x - 3, y - 13, 9, 4, "#75422c");
    oval(x - 4, y - 17, 5, 4, gold);
    box(x - 2, y - 18, 1, w.awake ? 3 : 1, ink);
    if (w.curtain) box(x - 12, y - 15, 19, 6, "#c6a356");
  }
  if (id === "bell") {
    for (const j of [-7, 6]) box(x + j, y - 21, 3, 22, ink);
    box(x - 9, y - 23, 20, 4, "#744738");
    oval(x, y - 13, 5, 6, "#ab652f");
    box(x - 5, y - 15, 8, 7, gold);
    box(x - 6, y - 9, 13, 2, "#ffe596");
  }
  if (id === "rock") {
    stone(x, y);
    if (w.lighthouse) {
      box(x - 6, y - 35, 13, 35, ink);
      box(x - 5, y - 34, 11, 32, "#fff2ce");
      box(x - 5, y - 21, 11, 8, red);
      box(x - 8, y - 38, 17, 4, ink);
      box(x - 6, y - 48, 13, 10, "#243653");
      glow(x, y - 43);
      if (t % 3800 < 900) line(x, y - 43, x + 118, y + 34, "#ffe9baaa");
    }
    if (w.mirror === "rock") {
      box(x - 7, y - 12, 6, 8, "#ddfaff");
      line(x - 4, y - 11, x + 100, y + 25, "#fffeaf");
    }
  }
  if (id === "dock") {
    for (let i = 0; i < 10; i++) box(x - 14, y - 8 + i * 4, 30, 3, i % 2 ? "#b97742" : "#d79958");
    for (const j of [-15, 14]) box(x + j, y + 3, 4, 31, ink);
    if (w.lamp === "dock") lamp(x - 9, y);
    boat(x - 28, y + 43, w.signal || t % 2700 < 700);
  }
  if (id === "mail" && w.signal) {
    box(x, y - 14, 3, 14, ink);
    box(x - 6, y - 16, 14, 9, red);
    box(x - 4, y - 13, 10, 2, cream);
  }
}
function propAt([p, icon, prop, item, growth, wet, linked], x, y, t) {
  const k = atlas.get(p),
    w = state.world;
  const id = Object.keys(field.anchors).find((id) => field.anchors[id] === p);
  if (id === "home" || prop === "营地") {
    const wind = field.wind === "东" ? -1 : field.wind === "西" ? 1 : 0;
    for (let i = 0; i < 3; i++) {
      const age = (t / 1100 + i / 3) % 1;
      oval(
        Math.round(x + (id === "home" ? 15 : 0) + age * wind * 12),
        Math.round(y - (id === "home" ? 58 : 20) - age * 15),
        2 + i,
        2,
        "#fffadc66"
      );
    }
  }
  if (id) drawAnchor(id, x, y, t, w);
  else if (!prop && !icon && !item) {
    if (k === "forest" && p % 3 !== 0) tree(x, y, 26 + (p % 17));
    if (["rock", "snow", "cave"].includes(k) && p % 3 === 0) stone(x, y);
    if (k === "meadow" && (p * 17) % 43 === 0) tree(x, y, 28);
  }
  if (k === "falls") {
    for (let j = -2; j <= 2; j++) stone(x + 9 * j, y - 23 + Math.abs(j) * 3);
    for (let j = 0; j < 5; j++) {
      box(x - 13 + j * 5, y - 28, 5, 30, ["#29678a", "#5dc6dc", "#b0f6e8"][j % 3]);
      box(x - 12 + j * 5, y - 27 + ((Math.floor(t / 55) + j * 4) % 20), 2, 6, cream);
      oval(x - 10 + j * 5, y, 5, 2, "#b5f1ff");
    }
  }
  if (icon === "暗") box(x - 12, y - 8, 24, 16, "#191a2c");
  if (
    icon &&
    !["暗", "轮廓"].includes(icon) &&
    !["falls", "spring", "dry"].includes(k) &&
    !icon.includes("风车") &&
    !icon.includes("巨松")
  ) {
    box(x - 2, y - 17, 4, 18, ink);
    box(x - 10, y - 18, 21, 10, ink);
    box(x - 9, y - 17, 19, 8, "#e2ae64");
    line(x - 6, y - 13, x + 6, y - 13, "#7e4534");
  }
  if (icon === "轮廓" && k !== "falls") {
    oval(x, y, 7, 3, "#35524677");
    box(x - 1, y - 13, 2, 12, ink);
    box(x - 4, y - 12, 10, 5, "#dfaf64");
  }
  if (icon.includes("巨松")) tree(x, y, 55);
  if (icon.includes("风车")) {
    box(x - 6, y - 26, 12, 26, cream);
    box(x - 3, y - 11, 6, 11, ink);
    for (let i = 0; i < 4; i++) {
      const r = t / 1700 + (i * Math.PI) / 2;
      for (let d = 3; d < 20; d++)
        box(x + Math.cos(r) * d, y - 25 + Math.sin(r) * d, d > 9 ? 4 : 2, 3, d > 9 ? gold : ink);
    }
  }
  if (prop === "风铃") {
    box(x, y - 22, 2, 22, ink);
    box(x, y - 22, 11, 2, ink);
    for (let i = 0; i < 3; i++) box(x + 3 + i * 3 + Math.round(Math.sin(t / 360)), y - 19, 2, 6 + i * 2, gold);
  }
  if (prop === "路灯") {
    lamp(x, y);
    if (linked && field.phase === "夜晚") glow(x, y - 19);
  }
  if (prop === "营地") {
    for (let i = 0; i < 17; i++) box(x - i, y - 17 + i, 2 * i, 1, "#e77646");
    box(x - 3, y - 10, 7, 10, ink);
  }
  if (prop === "菌床")
    for (const dx of [-4, 2, 5]) {
      box(x + dx, y - 3, 2, 4, cream);
      oval(x + dx, y - 4, 3, 2, red);
    }
  if (prop === "叶船") {
    oval(x, y, 7, 2, "#80aa47");
    box(x, y - 7, 4, 6, cream);
  }
  if (prop === "种花")
    for (let j = -1; j < 2; j++) {
      box(x + j * 5, y - 7, 2, 7, "#428543");
      box(x + j * 5 - 1, y - 9 + j, 4, 4, "#ff9671");
    }
  if (item === "卵石" || item === "石英砂") stone(x, y);
  else if (item === "漂木") {
    line(x - 6, y, x + 5, y - 5, ink);
    line(x - 6, y - 1, x + 5, y - 6, "#a05a30");
    line(x - 5, y, x + 4, y - 4, "#f3af65");
  } else if (item === "芦苇" || item === "藤蔓") {
    for (let j = -1; j < 2; j++) {
      box(x + 3 * j, y - 11 + j, 1, 11, "#315e37");
      box(x + 3 * j - 1, y - 14 + j, 3, 6, item === "芦苇" ? gold : "#4c8932");
    }
  } else if (item) {
    oval(x, y, 4, 2, "#263b3c55");
    oval(
      x,
      y - 3,
      3,
      3,
      { 蜂蜡: gold, 树叶: "#3b8b44", 野花: "#fc8087", 黏土: "#af6042", 蘑菇: red }[item] || "#9ae5ea"
    );
    box(x - 1, y - 5, 2, 1, cream);
  }
  if (((k === "flowers" && p % 2 === 0) || (growth === 2 && p % 3 === 0)) && field.phase !== "夜晚") butterfly(x, y, t);
  if (field.guest && id === "pier") {
    box(x - 3, y - 11, 7, 11, red);
    oval(x, y - 13, 4, 4, cream);
  }
  if (id && id !== "path" && id !== "pier") hit.push({ id, x, y });
}
function paint(t) {
  frame = requestAnimationFrame(paint);
  const pos = field.pos;
  const cam = [xOf(pos), yOf(pos)];
  if (move) {
    const f = Math.min(1, (t - move.start) / move.ms);
    cam[0] += (xOf(move.next) - cam[0]) * f;
    cam[1] += (yOf(move.next) - cam[1]) * f;
    if (f === 1) move.done();
  }
  if (hd) {
    try {
      hd.draw(state, atlas, cam, t, hover, move);
      return;
    } catch (error) {
      useCanvas(error);
    }
  }
  box(0, 0, W, H, field.phase === "夜晚" ? "#1c243b" : "#324e56");
  hit = [];
  for (const tile of field.tiles) ground(tile, ...point(tile[0], cam), t);
  for (const tile of field.tiles) {
    const [x, y] = point(tile[0], cam);
    const fade = y > cy && y < cy + 42 && Math.abs(x - cx) < 19;
    if (fade) ctx.globalAlpha = 0.5;
    propAt(tile, x, y, t);
    ctx.globalAlpha = 1;
  }
  const gap = state.longWish?.guide?.cell;
  if (gap != null && field.tiles.some(([p]) => p === gap)) {
    const [x, y] = point(gap, cam);
    ctx.strokeStyle = "#fff2a3";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(x, y, 12, 8, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  hero(cx, cy + 3, move ? Math.round(Math.sin(t / 61)) : 0);
  if (state.world.lamp === "hand" || field.bag.提灯) glow(cx + 9, cy - 6);
  if (state.world.mirror === "bag") box(cx - 9, cy - 10, 4, 5, "#b7ffff");
  if (field.phase === "黄昏") box(0, 0, W, H, "#ef68352b");
  if (field.phase === "夜晚") {
    const shade = ctx.createRadialGradient(
      cx,
      cy,
      15,
      cx,
      cy,
      field.bag.提灯 || state.world.lamp === "hand" ? 185 : 107
    );
    shade.addColorStop(0, "#10153422");
    shade.addColorStop(1, "#12162fdb");
    box(0, 0, W, H, shade);
    for (const [p, , prop] of field.tiles)
      if (prop === "路灯") {
        const [x, y] = point(p, cam);
        glow(x, y - 18);
      }
  }
  if (field.rain)
    for (let i = 0; i < 100; i++) {
      const x = (i * 59) % W,
        y = (i * 87 + Math.floor(t / 5)) % H;
      line(x, y, x - 2, y + 6, "#ddf2ff88");
    }
  // Distant horizon above the scrolling near field.
  const sky =
    field.phase === "夜晚"
      ? ["#293753", "#667191", "#ffe2a6"]
      : field.phase === "黄昏"
      ? ["#b66f81", "#ffbd81", "#ffebae"]
      : ["#76bbcd", "#ffe8a8", "#fff2bd"];
  const dusk=field.phase==="夜晚";
  const horizon=ctx.createLinearGradient(0,0,0,24);
  horizon.addColorStop(0,sky[0]);
  horizon.addColorStop(1,sky[1]);
  box(0,0,W,38,horizon);
  oval(310,13,14,14,"#fffad237");
  oval(310,13,9,9,sky[2]);
  if(dusk) oval(314,10,8,8,sky[0]);
  for(let i=0;i<7;i++){
    const x=Math.round((i*91+t/920)%552)-35,y=6+(i*17)%10;
    if(dusk){box(x,y,2,2,cream);continue;}
    oval(x,y,15,1,"#fff5daac");oval(x+6,y-2,7,2,"#fff5daac");box(x+13,y+3,10,1,cream);
  }
  const ridge=dusk?"#35455f":"#699997",forest=dusk?"#203649":"#336361";
  for (let i = 0; i < W; i++) {
    const b = i + cam[0] * 2;
    const h = 21 + Math.round(5 * Math.sin(b / 24) + 3 * Math.cos(b / 11) + 3 * Math.cos(b / 33));
    box(i,h,1,38-h,ridge);
    const k=30+Math.round(3*Math.sin(b/29)+3*Math.sin(b/10)+Math.sin(i*7));
    box(i,k,1,38-k,forest);
    if(i%4===0){
      const height=3+(i*23)%7;
      box(i,k-height,1,height+2,forest);box(i-1,k-height+3,3,height,forest);
    }
  }
  const mist = ctx.createLinearGradient(0, 36, 0, 62);
  mist.addColorStop(0,forest);
  mist.addColorStop(1,forest+"00");
  box(0, 36, W, 26, mist);
}
export function showIsland(snapshot) {
  state = snapshot;
  field = state.field;
  move = null;
  if (!field.delta) atlas.clear();
  // Keep the visual calendar on devices using the Canvas map as well.
  const grass = { 春: "#8bb65b", 夏: "#649644", 秋: "#c59b4f", 冬: "#d4e2df" };
  palette.meadow = grass[field.season] || grass.春;
  palette.forest = { 春: "#498361", 夏: "#38683b", 秋: "#995e30", 冬: "#99b5b6" }[field.season] || "#498361";
  for (const [p, k] of field.atlas) atlas.set(+p, k);
  if (!frame) frame = requestAnimationFrame(paint);
  if ($("journal").open) drawAtlas();
}
export function drawAtlas() {
  const a = $("atlas"),
    g = a.getContext("2d");
  if (!field) return;
  const ids = Array.from(atlas.keys());
  let lo = field.size,
    hi = 0,
    top = field.size,
    bot = 0;
  for (const p of ids) {
    lo = Math.min(lo, xOf(p));
    hi = Math.max(hi, xOf(p));
    top = Math.min(top, yOf(p));
    bot = Math.max(bot, yOf(p));
  }
  const r = Math.min(a.width / (hi - lo + 5), a.height / (bot - top + 5));
  const point = (p) => [
    Math.round(a.width / 2 + (xOf(p) - (lo + hi) / 2) * r),
    Math.round(a.height / 2 + (yOf(p) - (top + bot) / 2) * r),
  ];
  g.fillStyle = "#eee1b9";
  g.fillRect(0, 0, a.width, a.height);
  for (const [p, k] of atlas) {
    g.fillStyle = palette[k];
    g.fillRect(...point(p), Math.ceil(r), Math.ceil(r));
  }
  for (const [p, k] of field.works) {
    g.fillStyle = { 水渠: "#267897", 陶管: "#267897", 路灯: "#faae22", 种花: "#ff857c" }[k] || "#794b34";
    g.fillRect(...point(p), Math.max(2, Math.ceil(r)), Math.max(2, Math.ceil(r)));
  }
  for (const p of [field.anchors.home, ...field.sites.map(([p]) => p), field.pos]) {
    const [x, y] = point(p);
    g.fillStyle = p === field.pos ? red : ink;
    g.fillRect(x - 2, y - 2, 5, 5);
  }
}
export function walk(next, signal, fast = false) {
  if (next == null) return;
  return new Promise((resolve) => {
    const done = () => {
      signal.removeEventListener("abort", done);
      resolve();
    };
    move = { next, ms: fast ? 45 : 154, start: performance.now(), done };
    signal.addEventListener("abort", done, { once: true });
  });
}
export function onLandmark(select, walkTo) {
  function target(event) {
    const r = $("view").getBoundingClientRect();
    if (hd) return hd.pick((event.clientX - r.left) / r.width, (event.clientY - r.top) / r.height);
    const x = ((event.clientX - r.left) * W) / r.width,
      y = ((event.clientY - r.top) * H) / r.height;
    if (!field || y < 38) return {};
    const p = field.pos + Math.round((x - cx) / tw) + Math.round((y - cy) / th) * field.size;
    const icon = hit.find((v) => Math.abs(v.x - x) < 11 && y <= v.y + 6 && y >= v.y - 21);
    return { id: icon?.id, p: atlas.has(p) ? p : null };
  }
  const land = $("view").parentElement;
  land.onmousemove = (e) => {
    hover = target(e).p;
  };
  land.onmouseleave = () => {
    hover = null;
  };
  land.onclick = (e) => {
    const { id, p } = target(e);
    if (id) select(id);
    else if (p != null) walkTo(p);
  };
}

// Tiny travel emblems use the same pixel palette as the scene.
function emblem(canvas,draw){
  pen=canvas.getContext("2d");
  draw();
  pen=ctx;
}
emblem($("crest"),()=>{
  oval(16,16,15,15,ink);
  oval(16,16,14,14,gold);
  oval(16,16,12,12,"#315968");
  oval(19,12,5,5,"#ff9652");
  for(let i=0;i<10;i++){
    box(12-i,9+i,2*i+1,1,i<4?cream:"#82c79b");
    box(12,9+i,i+1,1,i<4?"#b5e5d9":"#32817b");
  }
  for(let j=0;j<3;j++) box(7+j*2,20+j*2,18-j*4,1,"#8ce0da");
  box(24,4,1,7,cream);box(21,7,7,1,cream);
});
const journeyIcons=[
  ()=>{
    for(let i=0;i<5;i++){
      const x=3+i*3;
      box(x,3,3,13,[ "#4994ac","#a6faff","#58c2d5",cream,"#64d3db"][i]);
      box(x,2,3,2,"#81ecd9");
      oval(x+1,15+(i%2),2,1,i%2?"#6cc9d3":cream);
    }
    box(7,9,1,3,cream);box(13,5,1,3,"#69c1de");
  },
  ()=>{
    for (const d of [-1,1]) {
      oval(10+5*d,7,4,5,"#e47244");
      oval(10+5*d,6,3,3,gold);
      oval(10+4*d,13,3,3,"#ffaf58");
      box(10+6*d,4,2,2,cream);
      line(10,8,10+d*2,4,cream);
    }
    box(9,7,3,8,ink);
  },
  ()=>{
    oval(10,10,8,6,"#e88466");
    for(let i=-2;i<=2;i++){
      oval(10+i*3,7+Math.abs(i),2,4,"#ffb38a");
      line(10+i*3,6+Math.abs(i),10+i,15,cream);
    }
    box(7,15,7,2,"#ffc579");
  },
  ()=>{
    oval(10,10,8,8,gold); oval(10,10,6,6,"#346775");
    for(let i=0;i<5;i++){
      box(10+i,8-i,3,3,"#ff7958"); box(8-i,10+i,3,3,cream);
    }
    box(9,9,3,3,ink);
  },
  ()=>{
    box(4,9,13,9,"#e99e5b");box(6,11,4,5,cream);box(12,11,3,7,"#723844");
    box(13,3,3,6,"#ac6552");
    for(let i=0;i<8;i++){box(10-i,2+i,i*2+1,1,"#ed7150");box(10-i,2+i,2,1,gold)}
  },
  ()=>{
    oval(9,10,7,7,gold);oval(12,7,6,6,"#244851");
    box(15,4,1,5,cream);box(13,6,5,1,cream);box(9,10,2,2,cream);
  }
];
Array.from($("trail").children).forEach((button,i)=>{
  const symbol=document.createElement("canvas");
  symbol.width=symbol.height=20;
  symbol.setAttribute("aria-hidden","true");
  emblem(symbol,journeyIcons[i]);
  button.prepend(symbol);
});
