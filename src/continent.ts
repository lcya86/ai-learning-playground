// The simulation uses absolute cell IDs. Only observed terrain and edits enter a save.
import type { Place, World, SharedExperience, LongWish, Method } from "./island.ts";
export const size = 192;
export const cell = (x: number, y: number) => y * size + x;
export const xOf = (p: number) => p % size;
export const yOf = (p: number) => Math.floor(p / size);
export const distance = (a: number, b: number) => Math.abs(xOf(a) - xOf(b)) + Math.abs(yOf(a) - yOf(b));
const valid = (p: number) => Number.isInteger(p) && p >= 0 && p < size * size;
export const adjacent = (p: number) =>
  [p - size, p + 1, p + size, p - 1].filter((q) => valid(q) && distance(p, q) === 1);
export const anchors: Record<Place, number> = {
  path: cell(31, 160),
  home: cell(28, 160),
  grove: cell(24, 159),
  garden: cell(30, 157),
  pool: cell(30, 163),
  rock: cell(33, 163),
  nest: cell(34, 159),
  bell: cell(36, 160),
  pier: cell(37, 162),
  dock: cell(38, 163),
  mail: cell(40, 163),
};
export const spring = cell(34, 130),
  basin = cell(34, 137),
  crossing = cell(36, 153),
  shortcut = cell(32, 163);
const landmarks: Record<number, string> = {
  [spring]: "泉眼",
  [basin]: "干洼地",
  [cell(36, 130)]: "瀑布",
  [cell(25, 147)]: "风车丘",
  [cell(42, 149)]: "蛙塘",
  [cell(19, 127)]: "巨松",
  [cell(56, 122)]: "石洞",
  [cell(57, 93)]: "观海崖",
  [cell(75, 139)]: "蜂场",
  [cell(118, 77)]: "风蚀拱门",
  [cell(96, 46)]: "雪峰",
  [cell(154, 93)]: "月牙湖",
  [cell(110, 145)]: "红石坡",
  [cell(25, 102)]: "蘑菇圈",
  [cell(70, 67)]: "石塔遗址",
  [cell(41, 47)]: "云松坪",
  [cell(55, 31)]: "鹰巢岩",
  [cell(87, 112)]: "回音谷",
  [cell(130, 48)]: "长风台",
  [cell(150, 36)]: "水晶洞",
  [cell(157, 135)]: "芦花湾",
  [cell(48, 165)]: "守塔人日志",
  [cell(74, 158)]: "白贝滩",
  [cell(89, 84)]: "雾林",
  [cell(122, 115)]: "小鹿坡",
  [cell(61, 143)]: "双子松",
  [cell(103, 24)]: "星石",
  [cell(147, 65)]: "鹿角岩",
  [cell(134, 155)]: "老船坞",
  [cell(17, 84)]: "听风石",
  [cell(80, 33)]: "月光坡",
};
export const poi = Object.keys(landmarks).map(Number);
const caveMouths = poi.filter((p) => landmarks[p].endsWith("洞"));
const homeCells = new Set(Object.values(anchors));
const brook = (y: number) => (y <= 155 && y >= 130 ? 36 : y > 155 && y <= 159 ? 36 + y - 155 : 0);
const river = (y: number) => Math.round(99 + Math.sin(y / 12) * 8);
const shore = (x: number) => Math.round(168 + 4 * Math.sin(x / 9) + 2 * Math.cos(x / 4));
export function terrain(p: number, seed: number) {
  const x = xOf(p),
    y = yOf(p);
  if (p === shortcut) return "pool";
  if (p === cell(39, 163)) return "path";
  if (homeCells.has(p)) return p === anchors.pool ? "sand" : "path";
  if (landmarks[p])
    return p === basin
      ? "dry"
      : p === spring
      ? "spring"
      : landmarks[p] === "瀑布"
      ? "falls"
      : landmarks[p].endsWith("洞")
      ? "cave"
      : "meadow";
  if (y < 5 || y > shore(x) || x < 6 + Math.sin(y / 6) * 3 || x > 184 + Math.sin(y / 11) * 4) return "sea";
  if (x >= 40 && x <= 46 && y >= 160 && y <= 165) return y === 162 ? "shoal" : "sea";

  if (
    x === brook(y) ||
    (y > 155 && y <= 160 && x === brook(y - 1)) ||
    (y > 51 && (x === river(y) || x === river(y - 1))) ||
    (Math.hypot(x - 155, y - 94) < 5 && y !== 93)
  )
    return "water";
  if (caveMouths.some((q) => distance(p, q) < 3)) return "cave";
  if (Math.abs(x - brook(y)) === 1 || (y > 51 && Math.abs(x - river(y)) === 1)) return "bank";
  if (y >= shore(x) - 3 || (y >= 163 && x < 40)) return "sand";
  if (x >= 22 && x <= 39 && y >= 157 && y <= 162) return x < 26 ? "forest" : y >= 162 ? "sand" : "meadow";
  if (x >= 29 && x <= 35 && y >= 129 && y <= 156)
    return (x === 32 && y >= 148) || (x === 31 && y === 150) ? "flowers" : "meadow";
  if (Math.hypot(x - 42, y - 149) < 6 || Math.hypot(x - 157, y - 135) < 9) return "marsh";
  const ridge = Math.sin(x / 9 + (seed % 11)) + Math.cos(y / 8) + Math.sin((x + y) / 6);
  if (y < 34 + ridge * 6) return "snow";
  if (y < 65 + ridge * 12) return "rock";
  const wet = Math.sin(x / 6 + (seed % 17)) + Math.sin(y / 7) + Math.cos((x - y) / 10);
  return wet > 1.8 ? "marsh" : wet < -0.5 ? "forest" : ridge > 0.8 ? "flowers" : "meadow";
}
export const height = (p: number) => size - yOf(p) + Math.floor(Math.abs(xOf(p) - 34) / 6);
const terms = ["清晨", "午后", "黄昏", "夜晚"];
const period = (a: Land) => Math.floor(a.tick / 64);
export const high = (a: Land) => period(a) % 2 === 0;
export const night = (a: Land) => period(a) % 4 === 3;
const rain = (a: Land) => period(a) % 7 === 5;
export type Land = {
  version: 1;
  generator: 1;
  layout: 1;
  seed: number;
  pos: number;
  tick: number;
  known: Record<number, string>;
  found: Record<number, string>;
  names: Record<number, string>;
  edits: Record<number, string>;
  picked: Record<number, number>;
  bag: Record<string, number>;
  rules: string[];
  ropeFrom: string[];
  wet: Record<number, number>;
  drying: Record<number, number>;
  memories: SharedExperience[];
};
// Persist a 16-row bit mask per explored block. Terrain itself is regenerated.
export function packLand(a: Land) {
  const { known, ...rest } = a;
  const explored: Record<number, number[]> = {};
  for (const key of Object.keys(known)) {
    const x = xOf(+key),
      y = yOf(+key),
      chunk = (y >> 4) * 12 + (x >> 4);
    const rows = (explored[chunk] ??= Array(16).fill(0));
    rows[y % 16] |= 1 << x % 16;
  }
  return { ...rest, explored };
}
export function unpackLand(saved: ReturnType<typeof packLand>): Land {
  const { explored, ...rest } = saved;
  const known: Record<number, string> = {};
  for (const [key, rows] of Object.entries(explored)) {
    const x = (+key % 12) * 16,
      y = Math.floor(+key / 12) * 16;
    rows.forEach((row, j) => {
      for (let i = 0; row; i++, row >>>= 1)
        if (row & 1) {
          const p = cell(x + i, y + j);
          known[p] = terrain(p, saved.seed);
        }
    });
  }
  return { ...rest, known };
}
export function createLand(at: Place, seed: number): Land {
  const a: Land = {
    version: 1,
    generator: 1,
    layout: 1,
    seed,
    pos: anchors[at],
    tick: 0,
    known: {},
    found: {},
    names: {},
    edits: {},
    picked: {},
    bag: {},
    rules: [],
    ropeFrom: [],
    wet: {},
    drying: {},
    memories: [],
  };
  for (let y = 157; y <= 164; y++) for (let x = 24; x <= 40; x++) a.known[cell(x, y)] = terrain(cell(x, y), seed);
  return a;
}
type State = { land: Land; world: World; methods: Method[]; shared: SharedExperience[]; longWishes: LongWish[] };
const terrainAt = (a: Land, p: number) => a.known[p] ?? terrain(p, a.seed);
function record(a: Land, p: number, id: string, label: string) {
  if (!a.memories.some((m) => m.id === id)) a.memories.push({ id, label, at: p, tick: a.tick });
}
function lit(a: Land, w: World, p: number) {
  if (w.lamp === "hand" || a.bag.提灯) return distance(a.pos, p) <= 5;
  return Object.keys(a.edits).some((k) => a.edits[+k] === "路灯" && distance(+k, p) <= 4);
}
const covered = (a: Land, w: World, p: number) => terrainAt(a, p) === "cave" && !lit(a, w, p);
export function observe(a: Land, w: World, discover = true) {
  const x = xOf(a.pos),
    y = yOf(a.pos);
  const radius = night(a) && !lit(a, w, a.pos) ? 5 : a.bag.透镜 ? 15 : 11;
  const visible: number[] = [];
  const sites: number[] = [];
  for (let j = Math.max(0, y - Math.min(8, radius)); j <= Math.min(size - 1, y + Math.min(8, radius)); j++) {
    for (let i = Math.max(0, x - radius); i <= Math.min(size - 1, x + radius); i++) {
      const p = cell(i, j);
      a.known[p] ??= terrain(p, a.seed);
      visible.push(p);
      if (discover && landmarks[p] && distance(p, a.pos) <= 1 && !covered(a, w, p) && !a.found[p]) sites.push(p);
    }
  }
  // Record only the nearest single arrival site per step, matching the nearby label.
  if (sites.length) {
    sites.sort((p, q) => distance(a.pos, p) - distance(a.pos, q) || q - p);
    const p = sites[0];
    a.found[p] = landmarks[p];
    record(a, p, "found_" + p, "我们一起找到了" + landmarks[p] + "。");
  }
  return visible;
}
export function passable(a: Land, w: World, p: number) {
  const t = a.known[p];
  if (!t || t === "sea" || (a.rules.includes("别踩花坡") && t === "flowers")) return false;
  if (t === "pool") return w.bridge;
  if (t === "water" || (t === "shoal" && high(a))) return ["垫石", "木桥", "栈道"].includes(a.edits[p]);
  return true;
}
// A predecessor per visited cell, never an array of paths to all other cells.
export function search(start: number, end: number, allowed: (p: number) => boolean) {
  if (!valid(start) || !valid(end) || !allowed(end)) return;
  const prev = new Map<number, number>([[start, start]]),
    queue = [start];
  for (let i = 0; i < queue.length; i++) {
    const p = queue[i];
    if (p === end) {
      const path: number[] = [];
      for (let q = p; q !== start; q = prev.get(q)!) path.push(q);
      return path.reverse();
    }
    for (const q of adjacent(p))
      if (!prev.has(q) && allowed(q)) {
        prev.set(q, p);
        queue.push(q);
      }
  }
}
export function routeKnown(a: Land, w: World, end: number) {
  return search(a.pos, end, (p) => passable(a, w, p));
}
const stack = (a: Land, name: string, count = 1) => {
  a.bag[name] = (a.bag[name] || 0) + count;
  if (a.bag[name] <= 0) delete a.bag[name];
};
const special: Record<number, string> = {
  [cell(31, 158)]: "漂木",
  [cell(32, 157)]: "藤蔓",
  [cell(32, 154)]: "芦苇",
  [cell(34, 153)]: "漂木",
  [cell(35, 153)]: "卵石",
  [cell(35, 154)]: "芦苇",
  [cell(33, 153)]: "蜂蜡",
  [cell(34, 154)]: "树叶",
  [cell(30, 161)]: "卵石",
  [cell(33, 160)]: "蜂蜡",
  [cell(35, 132)]: "黏土",
  [cell(35, 138)]: "黏土",
  [cell(55, 122)]: "晶石",
};
function resource(a: Land, w: World, p: number) {
  if (a.edits[p]?.startsWith("物件") && !covered(a, w, p)) return a.edits[p].slice(2);
  if ((a.picked[p] ?? -1) > period(a) || a.edits[p] || homeCells.has(p) || covered(a, w, p)) return;
  if (special[p]) return special[p];
  const t = terrainAt(a, p);
  const n = (Math.imul(p + 1, 2654435761) ^ Math.imul(a.seed, 16777619)) >>> 0;
  const kinds: Record<string, string[]> = {
    sand: ["漂木", "贝壳", "海玻璃"],
    bank: ["卵石", "黏土", "芦苇"],
    forest: ["漂木", "藤蔓", "树叶", ...(rain(a) ? ["蘑菇", "蘑菇"] : [])],
    rock: ["卵石", "石英砂"],
    snow: ["晶石"],
    meadow: ["树叶", "漂木"],
    flowers: ["蜂蜡", "野花"],
    marsh: ["芦苇", "黏土"],
    cave: ["晶石", "发光苔藓"],
    shoal: high(a) ? [] : ["海玻璃"],
  };
  const items = kinds[t];
  if (items?.length && n % (t === "bank" ? 2 : 6) === 0) return items[(n >>> 8) % items.length];
}
function near(a: Land, r: number) {
  const result: number[] = [];
  for (let i = -r; i <= r; i++)
    for (let j = -r; j <= r; j++) {
      const p = a.pos + i + j * size;
      if (distance(a.pos, p) <= r && a.known[p]) result.push(p);
    }
  return result.sort((p, q) => distance(a.pos, p) - distance(a.pos, q));
}
function hasButterfly(a: Land, p: number) {
  return !night(a) && ((a.known[p] === "flowers" && p % 2 === 0) || (vegetation(a, p) === 2 && p % 3 === 0));
}
function findClue(a: Land, type: string, w?: World) {
  const candidates = near(a, night(a) ? 5 : 12);
  if (type === "蝶") {
    if (night(a)) return;
    for (const p of near(a, 19)) {
      if (Math.abs(xOf(p) - xOf(a.pos)) > 11 || Math.abs(yOf(p) - yOf(a.pos)) > 8 || !hasButterfly(a, p)) continue;
      if (!w) return p;
      // Watch from a neighbouring tile, including when the flowers are off limits.
      const spot = adjacent(p)
        .sort((b, c) => distance(a.pos, b) - distance(a.pos, c))
        .find((q) => a.known[q] !== "flowers" && (routeKnown(a, w, q)?.length ?? Infinity) <= 20);
      if (spot != null) return spot;
    }
    return;
  }
  if (type === "海岸")
    return candidates.find((p) => a.known[p] === "sand" && adjacent(p).some((q) => a.known[q] === "sea"));
  return candidates.find((p) => ["water", "falls", "spring"].includes(a.known[p]));
}
function bearing(from: number, to: number) {
  const dx = xOf(to) - xOf(from),
    dy = yOf(to) - yOf(from);
  return (dy < 0 ? "北" : dy > 0 ? "南" : "") + (dx < 0 ? "偏西" : dx > 0 ? "偏东" : "") || "脚下";
}
function offset(from: number, to: number) {
  const dx = xOf(to) - xOf(from),
    dy = yOf(to) - yOf(from);
  return [dx && (dx > 0 ? "东" : "西") + Math.abs(dx) + "格", dy && (dy > 0 ? "南" : "北") + Math.abs(dy) + "格"]
    .filter(Boolean)
    .join("、");
}
function siteHere(a: Land) {
  const sites = near(a, 2).filter((p) => a.found[p]);
  return sites.sort((p, q) => distance(a.pos, p) - distance(a.pos, q) || q - p)[0];
}
export function clue(a: Land, w: World) {
  const nearby = siteHere(a);
  if (a.edits[a.pos] === "营地") return "回到我们的营地了。可以歇一会儿，也可以继续出发。";
  if (a.edits[a.pos] === "木桥" || a.edits[a.pos] === "垫石")
    return "还记得吗？我们一起在这儿" + (a.edits[a.pos] === "木桥" ? "搭了木桥。" : "垫了石头。");
  if (nearby === basin && a.wet[basin] != null) return waterStatus(a);
  if (nearby === basin && a.wet[basin] == null)
    return rain(a) ? "下雨啦，洼地里的花暂时有水喝了。" : "这里有一块干洼地。我想听听附近有没有水声。";
  if (nearby != null && a.names[nearby]) return "我记得，我们给这里取了名字，叫" + a.names[nearby] + "。";
  if (nearby != null && a.found[nearby] === "瀑布") return "原来溪水是从这里落下来的！要给瀑布取个名字吗？";
  if (nearby != null)
    return (
      "这里是" +
      (a.names[nearby] || a.found[nearby]) +
      "。" +
      (nearby === spring ? "水在往南流。" : "我们可以给这里起个名字。")
    );
  if (near(a, 4).some((p) => a.edits[p] === "风铃"))
    return "听，" + ["东", "南", "西", "北"][period(a) % 4] + "风吹响了我们挂的风铃。";
  if (adjacent(a.pos).some((q) => a.known[q] === "water" && !a.edits[q])) return "要捡块卵石垫脚，还是沿岸继续走？";
  if (covered(a, w, a.pos)) return "好黑，带盏灯再仔细看看吧。";
  if (a.found[spring] && a.found[basin] && !viable(a, w) && distance(a.pos, spring) < 8)
    return "我们顺着山坡勘察一下吧。";
  const p = findClue(a, "水");
  if (p != null) return bearing(a.pos, p) + "有水声，想沿溪往上走吗？";
  const butterfly = findClue(a, "蝶");
  if (butterfly != null) return bearing(a.pos, butterfly) + "有蝴蝶在飞。";
  return "风从" + ["东", "南", "西", "北"][period(a) % 4] + "边吹来。想往哪边走？";
}
export type Travel = { kind: string; end?: number; left: number; previous?: number;pauseAtDiscovery?:boolean };
const dirs: Record<string, number> = { 北: -size, 南: size, 西: -1, 东: 1 };
export function travelIntent(a: Land, text: string): Travel | undefined {
  if (/别|不|停|放着/.test(text)) return;
  if (/冒烟|炊烟/.test(text)) {
    const smoke = near(a, 8).find((p) => a.edits[p] === "营地" || p === anchors.home);
    if (smoke != null) return { kind: "目标", end: smoke, left: 32 };
  }
  if (/翻过.*坡|爬上.*坡/.test(text)) return { kind: "北", left: 12 };
  if (/返回营地/.test(text)) {
    const camp = Object.keys(a.edits)
      .map(Number)
      .find((p) => a.edits[p] === "营地");
    if (camp != null) return { kind: "目标", end: camp, left: size * size };
  }
  if (/花谷/.test(text) && a.found[basin] && growth(a, basin) === 2)
    return { kind: "目标", end: basin, left: size * size };
  const named = Object.keys(a.found).find((k) => text.includes(a.names[+k] || a.found[+k]));
  if (named && /找|去|到|回/.test(text)) return { kind: "目标", end: +named, left: size * size };
  if (/回家|回木屋/.test(text) && !/灯|镜片/.test(text)) return { kind: "回家", end: anchors.home, left: size * size };
  if (/水声|上游|顺着.*溪|沿.*溪|沿.*河|溯溪/.test(text))
    return {
      kind: "沿溪",
      left: 46,
      end: distance(a.pos, spring) <= 2 && (a.found[spring] || a.known[spring] === "spring") ? spring : undefined,
    };
  if (/蝴蝶/.test(text)) return { kind: "蝶", left: 20 };
  if (/沿.*海|沿岸/.test(text)) return { kind: "海岸", left: 24 };
  if (/随便|漫步|逛逛/.test(text)) return { kind: "漫步", left: 12 };
  const dir = text.match(/(?:向|往|朝)([东西南北])/);
  if (dir) return { kind: dir[1], left: 16 };
}
export function nextStep(a: Land, w: World, t: Travel) {
  if (!t.left || t.end === a.pos) return;
  if (t.end != null) {
    if (t.kind === "蝶" && night(a)) return;
    return routeKnown(a, w, t.end)?.[0];
  }
  const options = adjacent(a.pos).filter((p) => passable(a, w, p) && p !== t.previous);
  if (dirs[t.kind]) return options.find((p) => p === a.pos + dirs[t.kind]);
  if (t.kind === "漫步") return options[(a.seed + Math.floor(a.tick / 4)) % options.length];
  const target = findClue(a, t.kind, w);
  if (target == null) return;
  if (t.kind === "蝶") {
    t.end = target;
    return routeKnown(a, w, target)?.[0];
  }
  if (t.kind === "沿溪" && ["spring", "falls"].includes(a.known[target]) && distance(a.pos, target) <= 1) return;
  const along = t.kind === "海岸" ? 1 : -size;
  const edge = near(a, night(a) ? 5 : 12).filter((p) =>
    t.kind === "海岸"
      ? a.known[p] === "sand" && adjacent(p).some((q) => a.known[q] === "sea")
      : ["water", "falls", "spring"].includes(a.known[p])
  );
  // Aim at the nearest accessible bank, then follow the upstream edge within sight.
  const candidates = [...new Set(edge.flatMap(adjacent))].filter(
    (p) => passable(a, w, p) && p !== a.pos && p !== t.previous
  );
  const score = (p: number) =>
    distance(a.pos, p) * 3 + distance(p, a.pos + along) * 2 + (t.kind === "海岸" ? -xOf(p) : yOf(p));
  for (const p of candidates.sort((p, q) => score(p) - score(q))) {
    const step = routeKnown(a, w, p)?.[0];
    if (step !== undefined && step !== t.previous) return step;
  }
}
export function travelOutcome(a: Land, t: Travel) {
  if (t.kind === "蝶") {
    if (night(a)) return "夜里蝴蝶歇下了。天亮再来看看吧。";
    if (t.end === a.pos && adjacent(a.pos).some((p) => hasButterfly(a, p))) {
      if (a.memories.some((m) => m.id === "butterfly")) return "看，蝴蝶还在花间飞！它的翅膀一张一合，像不像两片花瓣？";
      const label = adjacent(a.pos).some((p) => a.known[p] === "flowers" && hasButterfly(a, p))
        ? "我们在花坡边看到了蝴蝶！"
        : "我们在花谷看到了蝴蝶！";
      record(a, a.pos, "butterfly", label);
      return label;
    }
    return "这里还看不到蝴蝶。我们沿花丛边走走吧。";
  }
  if (t.kind === "沿溪") {
    if (a.pos === spring) {
      if (a.wet[basin] != null) return "回到泉眼啦！泉水正沿着我们的水渠流向洼地。";
      if (a.wet[spring + size] != null) return "回到泉眼啦！水正沿着我们挖的渠往南流。";
      return "到泉眼啦！往南走一格就能开始挖渠。";
    }
    if (distance(a.pos, cell(36, 130)) <= 1)
      return "找到瀑布啦！泉眼在" + offset(a.pos, spring) + "，再点「循水声」就能到。";
  }
  if (t.kind === "回家" && a.pos === t.end) return "我们回到木屋了。";
  if (t.kind === "海岸")
    return findClue(a, "海岸") != null
      ? "沿着海岸走了一段，看看沙滩上有什么吧。"
      : "这里听不见海浪，走近海边再试试吧。";
  if (t.kind === "漫步") return "逛到这里啦，看看脚边有什么好玩的？";
  if (t.end != null && a.pos !== t.end) {
    const tile = a.known[t.end];
    if (tile === "water") return "溪水挡住了路。走到岸边，用卵石垫脚或用漂木和草绳搭桥吧。";
    if (tile === "flowers" && a.rules.includes("别踩花坡")) return "说好了别踩花坡，我们沿花边走吧。";
    if (tile === "sea") return "这里是大海，我们沿岸走吧。";
    if (tile === "shoal" && high(a)) return "涨潮啦，等退潮或铺栈道再走吧。";
  }
}
export function advance(a: Land, w: World, p: number, discover = true) {
  if (distance(a.pos, p) !== 1 || !passable(a, w, p)) return false;
  // Keep enough low-tide steps to retreat to the nearer bank.
  if (a.known[p] === "shoal" && !a.edits[p] && (a.tick % 128) + 1 + Math.min(xOf(p) - 39, 47 - xOf(p)) > 128)
    return false;
  a.pos = p;
  a.tick++;
  observe(a, w, discover);
  return true;
}

// Global propagation depends only on edits, never the camera or loaded tiles.
export function flow(a: Land) {
  const connected = new Set([spring]),
    queue = [spring];
  for (const p of queue)
    for (const q of adjacent(p)) {
      if (connected.has(q) || height(q) > height(p) || !["水渠", "陶管"].includes(a.edits[q])) continue;
      connected.add(q);
      queue.push(q);
    }
  for (const k of Object.keys(a.wet)) {
    if (connected.has(+k)) continue;
    a.drying[+k] = period(a) + growth(a, +k);
    delete a.wet[+k];
  }
  for (const p of connected)
    if (p !== spring) {
      a.wet[p] ??= period(a) - growth(a, p);
      delete a.drying[p];
    }
}
export function growth(a: Land, p: number) {
  return a.wet[p] != null ? Math.min(2, period(a) - a.wet[p]) : Math.max(0, (a.drying[p] ?? 0) - period(a));
}
function vegetation(a: Land, p: number) {
  if (distance(p, basin) <= 3 && ["meadow", "dry", "bank", "flowers"].includes(a.known[p]))
    return Math.max(growth(a, p), growth(a, basin));
  return growth(a, p);
}
function lights(a: Land) {
  const chain = new Set<number>([anchors.home]);
  const lamps = Object.keys(a.edits)
    .map(Number)
    .filter((p) => a.edits[p] === "路灯");
  for (const p of chain)
    for (const q of lamps) {
      if (chain.has(q) || distance(p, q) > 6) continue;
      const n = distance(p, q);
      let blocked = false;
      for (let i = 1; i < n; i++) {
        const mid = cell(
          Math.round(xOf(p) + ((xOf(q) - xOf(p)) * i) / n),
          Math.round(yOf(p) + ((yOf(q) - yOf(p)) * i) / n)
        );
        if (["forest", "cave"].includes(terrainAt(a, mid))) blocked = true;
      }
      if (!blocked) chain.add(q);
    }
  return [...chain].slice(1);
}
function viable(a: Land, w: World) {
  if (!a.found[spring] || !a.found[basin] || rain(a) || !routeKnown(a, w, spring)) return false;
  // The shortest surveyed line lies due south. Unknown cells never certify a project.
  for (let p = spring + size; p <= basin; p += size) {
    if (!passable(a, w, p) || height(p) > height(p - size) || (a.edits[p] && !["水渠", "陶管"].includes(a.edits[p])))
      return false;
  }
  return true;
}
function waterStatus(a: Land) {
  const stage = growth(a, basin);
  return stage === 0
    ? "泉水到洼地啦！休息一次看草发芽，再休息一次看花开。"
    : stage === 1
    ? "洼地长出嫩草了！再休息一次就能看花开。"
    : night(a)
    ? "洼地开花啦，白天再来看蝴蝶吧。"
    : "洼地开花啦，蝴蝶也来了！";
}
// Choose the downstream-most reachable gap, including a side channel beside the basin.
export function waterwayGuide(a: Land) {
  for (let p = basin; p > spring; p -= size) {
    if (a.wet[p] != null || !adjacent(p).some((q) => (q === spring || a.wet[q] != null) && height(q) >= height(p)))
      continue;
    const here = p === a.pos;
    return {
      cell: p,
      label:
        (p === basin ? "洼地入口" : "下一段水渠") +
        (here ? "就在脚下，点「水渠」吧。" : "在" + offset(a.pos, p) + "。"),
    };
  }
}
// How many more guide steps remain before water reaches the basin.
export function waterwayRemaining(a: Land) {
  if (a.wet[basin] != null) return 0;
  const probe: Land = { ...a, edits: { ...a.edits }, wet: { ...a.wet }, drying: { ...a.drying } };
  for (let steps = 0; steps < 64; steps++) {
    const guide = waterwayGuide(probe);
    if (!guide) return;
    probe.edits[guide.cell] = "水渠";
    flow(probe);
    if (probe.wet[basin] != null) return steps + 1;
  }
}
export function syncProjects(s: State) {
  const { land: a, world: w } = s;
  const chain = lights(a);
  const linked = chain.some((p) => distance(p, anchors.dock) <= 4) && chain.length >= 2;
  if (linked && night(a) && distance(a.pos, anchors.dock) <= 10)
    record(a, anchors.dock, "guest", "夜里，第一位访客沿着我们的灯光走到木屋。");
  function project(
    id: "waterway" | "beacons",
    available: boolean,
    complete: boolean,
    text: string,
    evidence: string[]
  ) {
    let item = s.longWishes.find((v) => v.id === id);
    if (!item && (available || complete)) {
      item = { id, goal: id, state: "proposed", text, evidence, evidenceKey: id };
      s.longWishes.push(item);
    }
    if (!item) return;
    if (complete) {
      item.state = "completed";
      item.blocked = false;
      item.evidence = evidence;
      record(
        a,
        id === "waterway" ? basin : anchors.dock,
        id,
        id === "waterway" ? "我们把泉水引到了洼地。" : "我们点亮了从家到码头的路。"
      );
    } else if (item.state !== "completed") {
      item.blocked = !available;
      item.evidence = evidence;
      // Digging the channel is already taking part in the wish; stop asking for a reply.
      if (item.state === "proposed" && id === "waterway" && Object.values(a.edits).some((v) => v === "水渠" || v === "陶管"))
        item.state = "accepted";
    }
  }
  project("waterway", viable(a, w), a.wet[basin] != null, "山里有水，可是洼地的小花喝不到。我们从泉眼向南挖渠吧？", [
    "见过泉眼和洼地",
    growth(a, basin) === 2 ? "洼地开花了" : a.wet[basin] != null ? "泉水到了，等花开" : "坡地已经勘察过",
  ]);
  const knownWax = (a.bag.蜂蜡 ?? 0) + chain.length >= 2 || a.memories.some((m) => m.id === "picked_蜂蜡");
  project(
    "beacons",
    w.lighthouse && !!a.found[cell(48, 165)] && knownWax && !!routeKnown(a, w, anchors.dock),
    w.lighthouse && linked && night(a) && !!a.found[cell(48, 165)],
    "沿着我们走过的路，把木屋和码头的灯连起来吧？",
    ["石台上的灯塔", "守塔人日志", "从家连起 " + chain.length + " 盏灯"]
  );
  const old = s.longWishes.find((v) => v.id === "lighthouse");
  if (
    old &&
    ["refused", "deferred"].includes(old.state) &&
    a.found[cell(48, 165)] &&
    !old.evidence.includes("读过守塔人日志")
  )
    old.evidence.push("读过守塔人日志");
  for (const m of a.memories) if (!s.shared.some((v) => v.id === m.id)) s.shared.push(m);
}
const names = ["彩虹", "星星", "小熊", "云朵", "月光", "萤火", "松果", "蜜糖"];
const words: Record<string, RegExp> = {
  菌床: /菌床/,
  风铃: /风铃/,
  陶管: /铺陶管|做陶管/,
  透镜: /磨透镜|做透镜/,
  查看: /查看周围|看看周围|检查这里|仔细看看/,
  休息: /休息|等退潮|等天亮/,
  编绳: /编.*绳/,
  垫石: /垫石|石头.*过溪/,
  木桥: /木桥|搭桥/,
  栈道: /栈道/,
  水渠: /挖渠|修渠|修水渠|^水渠$/,
  拆渠: /拆渠|拆掉水渠/,
  路灯: /路灯|立灯/,
  提灯: /做.*提灯/,
  叶船: /叶船|树叶船/,
  营地: /搭营地|扎营/,
  种花: /种野花/,
  取灯: /拿.*路灯|收.*路灯/,
  别踩花坡: /别踩花|不要踩花/,
  别吵醒鸟: /别吵醒鸟|不要惊动鸟/,
  取消约定: /取消约定/,
};
export function fieldIntent(a: Land, text: string) {
  if (/别踩花|不要踩花/.test(text)) return "别踩花坡";
  if (/^取消约定$/.test(text)) return "取消约定";
  if (/^(别吵醒鸟|别吵醒小鸟|不要惊动鸟)$/.test(text)) return "别吵醒鸟";
  if (/不|别|先问|等等|只看|忘掉|忘记/.test(text)) return;
  if (/等天亮/.test(text)) return "等天亮";
  if (/等退潮/.test(text)) return "等退潮";
  if (/灯塔/.test(text) || (/桥/.test(text) && /潮池/.test(text))) return;
  if (/只想看看|去看|看看|观察|查看/.test(text)) return /周围|这里|水渠|木桥|路灯/.test(text) ? "查看" : undefined;
  if (/拿.*路灯|收.*路灯/.test(text)) return "取灯";
  if (/编.*绳/.test(text) && !a.bag.藤蔓 && !a.bag.芦苇) return;
  for (const [key, re] of Object.entries(words)) if (re.test(text)) return key;
  const take = text.match(
    /(?:捡|采集|采|拾取|收集|割|摘).{0,3}?(漂木|藤蔓|芦苇|卵石|黏土|蜂蜡|晶石|贝壳|野花|树叶|发光苔藓|海玻璃|蘑菇|石英砂)/
  );
  if (take) return "拾取" + take[1];
}
export function fieldOptions(a: Land, w: World) {
  const here = a.pos;
  const items = near(a, 1)
    .map((p) => resource(a, w, p))
    .filter(Boolean);
  const opts = [...new Set(items.map((r) => "拾取" + r))];
  const onWater = adjacent(here).find((p) => ["water", "shoal"].includes(a.known[p]) && !a.edits[p]);
  if (onWater != null) opts.push(a.known[onWater] === "shoal" ? "栈道" : "垫石", "木桥");
  if (a.bag.藤蔓 || a.bag.芦苇) opts.push("编绳");
  if (a.bag.树叶 && onWater != null) opts.push("叶船");
  if (a.bag.野花) opts.push("种花");
  if (a.bag.蘑菇) opts.push("菌床");
  if (a.bag.贝壳 || a.bag.晶石) opts.push("风铃");
  if (a.bag.黏土) opts.push("陶管");
  if (distance(a.pos, anchors.home) <= 1) opts.push("透镜");
  if (a.bag.蜂蜡 || a.bag.发光苔藓) opts.push("提灯");
  if (a.bag.蜂蜡) opts.push("路灯");
  if (a.bag.漂木) opts.push("营地");
  if (a.edits[here] === "路灯") opts.push("取灯");
  if (["水渠", "陶管"].includes(a.edits[here])) opts.push("拆渠");
  else if (!a.edits[here] && !homeCells.has(here) && here !== spring) opts.push("水渠");
  if (siteHere(a) != null) opts.push("命名");
  return opts;
}
export function cautionFor(s: State, key: string) {
  const a = s.land;
  if (key === "编绳" && (a.bag.芦苇 || a.bag.藤蔓)) {
    const source = a.bag.芦苇 ? "芦苇" : "藤蔓";
    if (!a.ropeFrom.includes(source) || s.methods.some((m) => m.steps.includes("weave") && m.status === "needsConfirm"))
      return "这次要用一束" + source + "编绳，可以吗？";
  }
  if (key === "拆渠") return "下游可能会慢慢变干。";
  if (key === "取灯") return "这条路夜里可能会变暗。";
  if (key === "取消约定") return "要取消目前的探索约定吗？";
}
export function perform(s: State, key: string, option?: unknown) {
  const { land: a, world: w } = s;
  const p = a.pos;
  const where = siteHere(a);
  if (key === "查看") {
    const items = fieldOptions(a, w)
      .filter((i) => i.startsWith("拾取"))
      .map((i) => i.slice(2));
    return items.length ? "这里有" + items.join("、") + "，要带哪样？" : clue(a, w);
  }
  if (key === "命名") {
    if (where == null || typeof option !== "string" || !names.includes(option)) return "先走近一个发现，挑一个名字吧。";
    a.names[where] = option + a.found[where];
    record(a, where, "name_" + where, "我们把这里叫作" + a.names[where] + "。");
    return "记住了，这里叫" + a.names[where] + "。";
  }
  if (key === "别踩花坡" || key === "别吵醒鸟") {
    if (!a.rules.includes(key)) a.rules.push(key);
    return "记住啦，" + key + "。";
  }
  if (key === "取消约定") {
    a.rules = [];
    return "好，原来的探索约定取消了。";
  }
  if (key === "休息" || key === "等天亮" || key === "等退潮") {
    if (a.known[p] === "shoal" && !a.edits[p]) return "先走到岸上再休息吧。";
    a.tick = (period(a) + (key === "等天亮" ? 4 - (period(a) % 4) : key === "等退潮" && !high(a) ? 0 : 1)) * 64;
    observe(a, w, false);
    return "我们歇了一会儿，现在是" + terms[period(a) % 4] + "，" + (high(a) ? "涨潮" : "退潮") + "。";
  }
  if (key.startsWith("拾取")) {
    const name = key.slice(2);
    const q = near(a, 1).find((q) => resource(a, w, q) === name);
    if (q == null) return "还没在手边看到它，靠近再看看吧。";
    if (!a.bag[name] && Object.keys(a.bag).length >= 4) return "背篓四格都满啦。可以放下一样，或者先做点东西。";
    if (name === "蜂蜡") record(a, q, "picked_蜂蜡", "我们找到能做灯的蜂蜡。");
    stack(a, name);
    if (a.edits[q]?.startsWith("物件")) delete a.edits[q];
    else a.picked[q] = period(a) + 1;
    return "带上了" + name + "。";
  }
  if (key.startsWith("放下")) {
    const name = key.slice(2);
    if (
      !Object.hasOwn(a.bag, name) ||
      a.edits[p] ||
      resource(a, w, p) ||
      homeCells.has(p) ||
      covered(a, w, p) ||
      (a.known[p] === "cave" && name === "提灯")
    )
      return "去一块空地再放吧。";
    a.edits[p] = "物件" + name;
    stack(a, name, -1);
    return "把" + name + "放在了这里。";
  }
  if (key === "拆渠" || key === "取灯") {
    if (key === "拆渠" ? !["水渠", "陶管"].includes(a.edits[p]) : a.edits[p] !== "路灯") return "脚下没有这件装置。";
    if (key === "取灯") {
      if (!a.bag.蜂蜡 && Object.keys(a.bag).length >= 4) return "先给灯留一格。";
      stack(a, "蜂蜡");
    }
    delete a.edits[p];
    flow(a);
    return "收好了。其他地方的作品还在。";
  }
  if (key === "透镜") {
    if (distance(p, anchors.home) > 1) return "透镜需要木屋的工作台。";
    if (!a.bag.海玻璃 || !a.bag.石英砂) return "用一片海玻璃和一份石英砂，可以在这里磨透镜。";
    if (!a.bag.透镜 && Object.keys(a.bag).length === 4 && a.bag.海玻璃 > 1 && a.bag.石英砂 > 1) return "先空出一格。";
    stack(a, "海玻璃", -1);
    stack(a, "石英砂", -1);
    stack(a, "透镜");
    return "透镜磨好了，带着它能看得更远。";
  }
  if (key === "编绳") {
    const fiber = a.bag.芦苇 ? "芦苇" : "藤蔓";
    if (!a.bag[fiber]) return "手边还缺一束芦苇或藤蔓。";
    if (!a.ropeFrom.includes(fiber)) a.ropeFrom.push(fiber);
    stack(a, fiber, -1);
    w.rope++;
    record(a, p, "rope_" + fiber, "在野外用" + fiber + "编好了绳。");
    return "我们用" + fiber + "编好了一根绳。带上漂木走到溪边，就能搭木桥。";
  }
  const recipes: Record<string, string[]> = {
    菌床: ["蘑菇"],
    风铃: [a.bag.贝壳 ? "贝壳" : "晶石"],
    陶管: ["黏土"],
    垫石: ["卵石"],
    木桥: ["漂木", "绳"],
    栈道: ["漂木"],
    路灯: ["蜂蜡"],
    营地: ["漂木"],
    水渠: [],
    种花: ["野花"],
    叶船: ["树叶"],
    提灯: [a.bag.发光苔藓 ? "发光苔藓" : "蜂蜡"],
  };
  if (!Object.hasOwn(recipes, key)) return "我们先看看周围吧。";
  const water = ["垫石", "木桥", "栈道", "叶船"].includes(key);
  const q = water ? adjacent(p).find((v) => (a.known[v] === "water" || a.known[v] === "shoal") && !a.edits[v]) : p;
  if (q == null) return "靠近溪边或沙洲再试吧。";
  const channel = key === "水渠" || key === "陶管";
  if (channel && ["水渠", "陶管"].includes(a.edits[q])) return "脚下已经有" + a.edits[q] + "了。";
  if (channel && q === spring) return "这里是泉眼，往南一格再挖吧。";
  if (
    key !== "提灯" &&
    (homeCells.has(q) || q === spring || a.edits[q] || covered(a, w, q) || (!water && a.known[q] === "shoal"))
  )
    return "这里放不下，换一块看得清的空地吧。";
  const ingredients = recipes[key];
  const missing = ingredients.filter((r) => !(r === "绳" ? w.rope : a.bag[r]));
  if (missing.length)
    return "还缺" + missing.join("、") + "。" + (missing.includes("绳") ? "芦苇和藤蔓都能编绳。" : "");
  if (key === "提灯" && !a.bag.提灯 && Object.keys(a.bag).length >= 4 && a.bag[ingredients[0]] > 1)
    return "先给提灯留一格。";
  for (const r of ingredients)
    if (r === "绳") w.rope--;
    else stack(a, r, -1);
  if (key === "提灯") stack(a, key);
  else if (key === "叶船") a.picked[q] = period(a) + 1;
  else a.edits[q] = key;
  if (channel) {
    flow(a);
    record(a, q, "built_" + key, "我们一起铺好了第一段" + key + "。");
    if (a.wet[q] == null) return "挖好了。接上高处的水就能流过来。";
    if (a.wet[basin] != null) return waterStatus(a);
    const remaining = waterwayRemaining(a);
    return "水流过来了！" + (remaining ? "还差 " + remaining + " 段水渠。" : "");
  }
  record(a, q, "built_" + key + "_" + q, "我们一起" + (key === "种花" ? "种下野花" : "做了" + key) + "。");
  return key === "叶船" ? "小船顺着溪水漂走了。" : "做好了，" + key + "！";
}
export function localView(a: Land, w: World, knownBefore?: Set<string>) {
  const visible = observe(a, w, false);
  const nearby = siteHere(a);
  const chain = lights(a);
  const siteName = (p: number) => a.names[p] || (p === basin && growth(a, p) === 2 ? "花谷" : a.found[p]);
  const tiles = visible.map((p) => {
    const hidden = covered(a, w, p);
    const name = siteName(p);
    const item = resource(a, w, p);
    const icon = hidden ? "暗" : name || (landmarks[p] ? "轮廓" : "");
    const prop = hidden
      ? ""
      : a.edits[p] ||
        (p === shortcut && w.bridge ? "木桥" : "") ||
        (a.known[p] === "water" && (a.picked[p] ?? 0) > period(a) ? "叶船" : "");
    return [p, icon, prop, hidden ? "" : item || "", vegetation(a, p), a.wet[p] != null, chain.includes(p)];
  });
  return {
    pos: a.pos,
    size,
    anchors,
    tick: a.tick,
    phase: terms[period(a) % 4],
    // Visual calendar only. A day has four periods, each season lasts three days.
    season: ["春", "夏", "秋", "冬"][Math.floor(period(a) / 12) % 4],
    high: high(a),
    rain: rain(a),
    wind: ["东", "南", "西", "北"][period(a) % 4],
    clue: clue(a, w),
    tiles,
    atlas: Object.entries(a.known).filter(([k]) => !knownBefore?.has(k)),
    delta: !!knownBefore,
    sites: [
      ...Object.keys(a.found).map((k) => [Number(k), siteName(+k)]),
      ...Object.entries(a.edits)
        .filter(([, v]) => v === "营地")
        .map(([k, v]) => [Number(k), v]),
    ],
    works: Object.entries(a.edits)
      .filter(([, v]) => !v.startsWith("物件"))
      .map(([k, v]) => [Number(k), v]),
    nearby: nearby != null ? siteName(nearby) : "",
    relative: nearby != null && nearby !== a.pos ? offset(nearby, a.pos) : "",
    atSpring:a.pos===spring && !a.edits[spring+size],
    names,
    bag: a.bag,
    rules: a.rules,
    options: fieldOptions(a, w),
    guest: night(a) && chain.length >= 2 && chain.some((p) => distance(p, anchors.dock) <= 4),
  };
}
