const $ = (id) => document.getElementById(id);
const ctx = $("view").getContext("2d");
let pen = ctx;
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
hero(15, 30, 0);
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
function sky(t) {
  for (const [y, c] of [
    [0, "#524f87"],
    [9, "#7363a1"],
    [19, "#9f719f"],
    [28, "#cc7990"],
    [36, "#f38b78"],
    [43, "#ffb173"],
    [50, "#ffd48d"],
  ])
    box(0, y, 360, 57 - y, c);
  oval(240, 43, 14, 14, "#fff0ad");
  for (const [x, y, w] of [
    [32, 19, 41],
    [178, 33, 48],
    [270, 15, 36],
    [71, 26, 25],
    [300, 26, 59],
    [5, 38, 52],
  ]) {
    box(x, y, w, 2, "#ee99a1");
    box(x + 7, y - 2, w - 15, 3, "#dd8aa2");
    box(x - 4, y + 2, w + 11, 1, "#ffc394");
  }
  for (let x = 0; x < 360; x++) {
    const h = Math.round(7 + 4 * Math.cos(x * 0.077) + 3 * Math.sin(x * 0.21));
    if (x < 200 || x > 264) box(x, 57 - h, 1, h, "#826082");
    if (x < 95 || x > 317) box(x, 61 - h, 1, h, "#44496d");
  }
  for (const [y, c] of [
    [57, "#ba7c89"],
    [61, "#9b718c"],
    [69, "#726792"],
    [80, "#505d85"],
    [101, "#39577b"],
    [135, "#2f486c"],
    [160, "#243c5d"],
  ])
    box(0, y, 360, 180 - y, c);
  for (let i = 0; i < 280; i++) {
    let y = 58 + ((i * 71) % 121),
      x = (i * 113 + (Math.floor(t / 450 + i) % 6)) % 360;
    box(x, y, 2 + (i % 10), 1, i % 3 === 0 ? "#f3d6a933" : "#142b4a4d");
  }
  for (let i = 0; i < 30; i++)
    box(
      240 + Math.round(Math.sin(i * 34 + t / 1350) * i * 0.9) - 7,
      57 + i * 2,
      (i % 13) + 3,
      1,
      i < 10 ? "#ffda87" : "#ffb87a88"
    );
}
function island() {
  for (let y = 52; y <= 153; y++) {
    let w = Math.round(117 - Math.abs(y - 103) * 2.15 + Math.sin(y * 0.22) * 3);
    const x = 152 - w;
    box(x - 5, y + 21, w * 2 + 11, 3, "#79b0b4");
    box(x - 3, y + 19, w * 2 + 7, 3, ink);
    box(x - 2, y + 13, w * 2 + 5, 7, "#603d4c");
    box(x - 2, y + 6, w * 2 + 5, 8, Math.floor(x / 8) % 2 ? "#914e45" : "#ac6048");
    box(x - 2, y + 2, w * 2 + 5, 5, "#455039");
    box(x - 2, y, w * 2 + 5, 3, "#aabb5b");
    box(x, y, w * 2 + 1, 1, y < 98 ? "#779e56" : "#6f9956");
  }
  for (let i = 0; i < 370; i++) {
    let x = 42 + ((i * 47) % 222),
      y = 54 + ((i * 67) % 96);
    if (Math.abs(x - 152) + Math.abs(y - 103) * 2.15 > 107) continue;
    box(x, y, (i % 5) + 1, 1, i % 3 ? "#648348" : "#a3b352");
    if (i % 9 === 0) {
      box(x, y - 2, 1, 3, "#426447");
      box(x - 1, y - 3, 3, 2, i % 2 ? "#ffac67" : "#ffe893");
    }
  }
  for (let x = 98; x < 248; x++) {
    let y = 105 + Math.round(Math.sin(x * 0.066) * 5);
    box(x, y, 1, 8, "#cf9358");
    box(x, y + 1, 1, 5, "#e3b46d");
    if (x % 7 === 0) box(x, y + 2, 2, 1, "#bd8356");
  }
  for (let i = 0; i < 14; i++) {
    let x = 238 + i * 5,
      y = 101 + i * 2;
    box(x, y, 6, 12, ink);
    box(x, y, 5, 9, "#b9704d");
    box(x, y, 5, 2, "#f0b473");
    if (i % 4 === 0) {
      box(x + 1, y + 5, 4, 12, ink);
      box(x + 1, y + 4, 4, 3, "#ffbf78");
    }
  }
  for (const p of [
    [135, 77, 46],
    [163, 76, 53],
    [188, 83, 39],
    [65, 105, 44],
    [82, 99, 59],
    [146, 84, 35],
  ])
    tree(...p);
  oval(148, 133, 23, 9, "#d39d61");
  oval(148, 132, 21, 8, "#35566b");
  oval(148, 133, 19, 6, "#48a69f");
  for (let i = 0; i < 7; i++) box(134 + i * 4, 132 + (i % 4), 4, 1, "#97e0c2");
  oval(169, 124, 10, 5, "#4c5261");
  oval(169, 122, 9, 4, "#939895");
}
const base = document.createElement("canvas");
base.width = 360;
base.height = 180;
pen = base.getContext("2d");
island();
pen = ctx;
function paint(t) {
  sky(t);
  ctx.drawImage(base, 0, 0);
  const blink = t % 3500 < 180 || (t % 3500 > 320 && t % 3500 < 520);
  const moored = s.letters.length === 3;
  boat(moored ? 322 : 296, (moored ? 112 : 76) + Math.round(Math.sin(t / 600)), blink);
  cabin(110, 103, s.lamp === "home" || s.flower);
  for (let i = 0; i < 3; i++) oval(125 + i * 4, 39 - i * 7 - (Math.floor(t / 500) % 4), i + 2, i + 2, "#ffdbbc77");
  const bell = s.signal === "bell" && blink ? 2 : 0;
  box(226, 74, 4, 24, ink);
  box(210, 73, 22, 4, ink);
  box(212, 74, 16, 2, "#d69157");
  box(214, 77, 2, 4, ink);
  oval(215 + bell, 85, 5, 6, ink);
  oval(215 + bell, 85, 4, 5, "#ed9641");
  box(209 + bell, 88, 13, 3, ink);
  box(210 + bell, 88, 11, 2, gold);
  box(214 + bell, 91, 3, 2, gold);
  oval(194, 93, 10, 4, "#593941");
  oval(194, 91, 9, 3, "#d39455");
  const by = s.awake ? 84 : 88;
  oval(194, by, 6, 4, ink);
  oval(194, by, 5, 3, cream);
  box(199, by, 4, 2, "#fe9449");
  box(195, by - 1, s.awake ? 2 : 3, s.awake ? 2 : 1, ink);
  if (s.awake) {
    box(199, 73, 2, 4, gold);
    box(199, 78, 2, 1, gold);
  }
  if (s.curtain) {
    box(181, 80, 3, 17, ink);
    box(181, 78, 23, 4, "#d4b260");
    box(183, 82, 20, 2, "#86633e");
  }
  const flowerX = s.flower ? 97 : 81;
  box(flowerX, 99, 2, 6, "#3b7542");
  glow(flowerX, 98);
  box(flowerX - 3, 104, 8, 3, "#a34f47");
  if (s.lamp === "dock") {
    box(291, 112, 3, 15, ink);
    box(288, 109, 9, 9, ink);
    glow(292, 113);
  }
  if (s.mirror === "rock") {
    line(97, 89, 169, 116, "#fff899");
    box(166, 113, 7, 7, ink);
    box(167, 114, 5, 5, cream);
    if (blink && !moored) line(169, 116, 284, 66, cream);
  } else if (s.mirror === "pool" && (s.seen || blink)) {
    box(143, 129, 5, 1, cream);
    box(145, 127, 1, 5, cream);
  }
  if (s.signal) {
    oval(316, 135, 9, 3, red);
    box(314, 124, 3, 12, ink);
    box(310, 122, 12, 8, "#ffdf8b");
    box(311, 125, 9, 2, ink);
    if (s.letters.length) box(310, 118, 9, 5, "#fff4dd");
  }
  // Greenhouse behind the path. The seed and the blooming plant stay on the island.
  box(140, 73, 23, 15, ink);
  box(141, 74, 21, 13, "#447277");
  for (let i = 0; i < 8; i++) box(148 - i, 66 + i, 7 + 2 * i, 1, "#80bba0");
  line(139, 74, 151, 64, cream);
  line(151, 64, 163, 74, cream);
  for (const x of [141, 151, 161]) box(x, 73, 1, 14, "#9dc596");
  box(139, 87, 25, 3, "#733f39");
  if (s.crop !== "empty") {
    box(146, 81, 2, 6, "#aad967");
    box(144, 82, 5, 2, "#88c667");
    if (s.crop === "bloom") {
      glow(146, 79);
      glow(156, 81);
    }
  }
  const [x, y] = position(t);
  hero(x, y, motion ? Math.round(Math.sin(t / 67)) : 0);
  if (s.lamp === "hand") glow(x + 9, y - 7);
  if (s.mirror === "bag") box(x - 9, y - 10, 4, 5, "#b7ffff");
  requestAnimationFrame(paint);
}

let s,
  places,
  motion,
  started = false;
function position(now) {
  if (!motion) return places[s.at];
  const { from, to, start, duration, finish } = motion;
  const f = Math.max(0, Math.min(1, (now - start) / duration));
  if (f === 1 && !motion.arrived) {
    motion.arrived = true;
    finish();
  }
  return from.map((v, i) => Math.round(v + (to[i] - v) * f));
}
export function showIsland(snapshot) {
  s = snapshot.world;
  places = snapshot.places;
  motion = null;
  if (!started) {
    started = true;
    requestAnimationFrame(paint);
  }
}
export async function walk(path, signal) {
  let from = places[s.at];
  for (const id of path) {
    signal.throwIfAborted();
    const to = places[id];
    const duration = Math.max(210, Math.hypot(to[0] - from[0], to[1] - from[1]) * 10);
    await new Promise((resolve, reject) => {
      const abort = () => {
        motion = null;
        reject(signal.reason);
      };
      signal.addEventListener("abort", abort, { once: true });
      motion = {
        from,
        to,
        start: performance.now(),
        duration,
        finish() {
          signal.removeEventListener("abort", abort);
          resolve();
        },
      };
    });
    from = to;
  }
}

export function onLandmark(select) {
  const icons = {
    home: [105, 86],
    grove: [72, 86],
    bell: [215, 85],
    nest: [193, 90],
    garden: [151, 81],
    dock: [280, 120],
    pool: [145, 133],
    rock: [170, 122],
    mail: [317, 127],
  };
  $("view").addEventListener("click", (event) => {
    if (!s) return;
    const rect = $("view").getBoundingClientRect();
    const x = ((event.clientX - rect.left) * 360) / rect.width,
      y = ((event.clientY - rect.top) * 180) / rect.height;
    const distance = ([, p]) => Math.hypot(p[0] - x, p[1] - y);
    const nearest = Object.entries(icons).sort((a, b) => distance(a) - distance(b))[0];
    if (distance(nearest) < 24) select(nearest[0]);
  });
}
