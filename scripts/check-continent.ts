// Synthetic walking gaps only. Reading, thinking and model latency aren't simulated.
import {
  adjacent,
  advance,
  anchors,
  cell,
  createLand,
  fieldOptions,
  observe,
  passable,
  poi,
  search,
  size,
  terrain,
  distance,
} from "../src/continent.ts";
import { newWorld } from "../src/island.ts";
import assert from "node:assert/strict";

const samples = [
  { label: "沿溪", start: anchors.path, end: cell(35, 130), tick: 0, ms: 154 },
  { label: "支路", start: cell(35, 130), end: cell(56, 122), tick: 0, ms: 154 },
  { label: "夜路", start: cell(26, 146), end: cell(19, 127), tick: 192, ms: 154 },
  { label: "返程", start: cell(35, 130), end: anchors.home, tick: 0, ms: 45 },
];
const gaps = samples.map(() => [] as number[]);
let views = 0;
for (const seed of [1, 23, 42, 197, 1858]) {
  const w = newWorld(),
    survey = createLand("path", seed);
  for (let p = 0; p < size * size; p++) survey.known[p] = terrain(p, seed);
  const walkable = (p: number) => passable(survey, w, p);
  const reached = new Set([anchors.path]);
  for (const p of reached) for (const q of adjacent(p)) if (walkable(q)) reached.add(q);
  for (const p of poi) {
    assert.ok(reached.has(p), "inaccessible site " + p);
    // Daytime approach samples use only accessible cells within visual range.
    for (const d of [1, -1, size, -size, size - 1, size + 1, -size - 1, -size + 1]) {
      const origin = [5, 4, 3, 2].map((r) => p + r * d).find((q) => reached.has(q) && distance(p, q) <= 10);
      if (origin == null) continue;
      const a = createLand("path", seed);
      a.pos = origin;
      if (observe(a, w).includes(p)) views++;
    }
  }
  for (const [i, { start, end, tick, ms }] of samples.entries()) {
    const a = createLand("path", seed);
    a.pos = start;
    a.tick = tick;
    observe(a, w);
    survey.tick = tick;
    const path = search(start, end, walkable);
    assert.ok(path);
    let empty = 0;
    const seen = new Set<string>();
    for (const p of path) {
      const count = a.memories.length;
      assert.ok(advance(a, w, p));
      empty += ms;
      const items = fieldOptions(a, w).filter((key) => key.startsWith("拾取") && !seen.has(key));
      if (items.length || a.memories.length !== count) {
        gaps[i].push(empty);
        empty = 0;
        for (const item of items) seen.add(item);
      }
    }
    if (empty) gaps[i].push(empty);
  }
}
console.log("5 个种子，" + poi.length + " 个地点，高水位连通。可达视点采样 " + views + " 次。");
console.table(
  samples.map(({ label }, i) => {
    const list = gaps[i].sort((a, b) => a - b);
    return { 路线: label, 间隔数: list.length, P90毫秒: list[Math.ceil(0.9 * list.length) - 1], 最大毫秒: list.at(-1) };
  })
);
