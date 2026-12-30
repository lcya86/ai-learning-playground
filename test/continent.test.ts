import { test } from "node:test";
import { DatabaseSync } from "node:sqlite";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";
import { createIslandService } from "../src/island-service.ts";
import { newWorld, recordMethod } from "../src/island.ts";
import type { IslandAgent, Place, PlanInput, LongWish, SharedExperience } from "../src/island.ts";
import {
  size,
  anchors,
  cell,
  createLand,
  packLand,
  unpackLand,
  terrain,
  observe,
  routeKnown,
  passable,
  advance,
  nextStep,
  travelIntent,
  spring,
  basin,
  flow,
  growth,
  localView,
  perform,
  syncProjects,
  crossing,
  poi,
  search,
  adjacent,
} from "../src/continent.ts";

const simple: IslandAgent = { plan: async () => undefined, wish: async () => undefined };
async function start(t: { after: (f: () => void) => void }, agent = simple) {
  const service = createIslandService(agent, "offline");
  t.after(() => service.close());
  let snapshot: any = await service.handle({ type: "create" });
  const send = async (type: string, fields = {}) =>
    (snapshot = await service.handle({ type, id: snapshot.id, revision: snapshot.revision, ...fields }));
  const step = (confirm = false) => send("step", { token: snapshot.plan.token, delta: true, stride: true, confirm });
  async function finish() {
    let count = 0;
    while (snapshot.plan) {
      assert.ok(++count < 130);
      await step();
    }
    return snapshot;
  }
  return {
    send,
    step,
    finish,
    get state() {
      return snapshot;
    },
  };
}
function setup(seed = 4) {
  const land = createLand("path", seed),
    world = newWorld();
  observe(land, world);
  return { land, world, methods: recordMethod([], []), shared: [] as SharedExperience[], longWishes: [] as LongWish[] };
}
test("continent: old anchors and packed terrain survive repeated migration across block boundaries", () => {
  for (const place of Object.keys(anchors) as Place[]) {
    const a = createLand(place, 77);
    observe(a, newWorld());
    assert.equal(a.pos, anchors[place]);
    assert.ok(passable(a, newWorld(), a.pos));
    assert.deepEqual(unpackLand(packLand(unpackLand(packLand(a)))), a);
    assert.ok(!a.known[spring]);
  }
});
test("continent: authored sites are connected at high tide, even off the main road", () => {
  for (const seed of [1, 23, 1858]) {
    const { land: a, world: w } = setup(seed);
    for (let p = 0; p < size * size; p++) a.known[p] = terrain(p, seed);
    const reached = new Set([a.pos]);
    for (const p of reached) for (const q of adjacent(p)) if (passable(a, w, q)) reached.add(q);
    for (const p of poi) assert.ok(reached.has(p), "unreachable site " + p);
    assert.ok(search(a.pos, cell(97, 50), (q) => passable(a, w, q)));
  }
});
test("continent: both tides allow immediate departure. A follows local sounds without naming unseen points", () => {
  for (const seed of [0, 8, 197])
    for (const tick of [0, 64]) {
      const { land: a, world: w } = setup(seed);
      a.tick = tick;
      const t = travelIntent(a, "我想沿着小溪走到上游")!;
      assert.ok(!JSON.stringify(localView(a, w)).includes("瀑布"));
      while (t.left--) {
        const next = nextStep(a, w, t);
        if (next == null) break;
        t.previous = a.pos;
        assert.ok(advance(a, w, next));
      }
      assert.equal(a.found[cell(36, 130)], "瀑布");
      assert.equal(a.found[basin], "干洼地");
      assert.equal(a.found[spring], undefined);
      const again = travelIntent(a, "沿溪向上走")!;
      while (again.left--) {
        const next = nextStep(a, w, again);
        if (next == null) break;
        again.previous = a.pos;
        assert.ok(advance(a, w, next));
      }
      assert.equal(a.found[spring], "泉眼");
      assert.ok(routeKnown(a, w, anchors.home));
      assert.equal(w.signal, null);
      assert.deepEqual(a.bag, {});
    }
});
test("continent: stop invalidates pending movement, reload retains only committed steps and known map", async (t) => {
  const p = await start(t);
  await p.send("plan", { command: "循着水声走" });
  for (let i = 0; i < 20; i++) {
    await p.step();
    assert.ok(p.state.field.delta);
    assert.ok(p.state.field.atlas.length <= 23);
  }
  const { token } = p.state.plan;
  const pos = p.state.field.pos;
  assert.notEqual(pos, anchors.path);
  await p.send("stop");
  await assert.rejects(p.send("step", { token }), /STATE_CHANGED/);
  await p.send("load");
  const after = p.state;
  assert.equal(after.field.pos, pos);
  assert.equal(after.world.signal, null);
  assert.deepEqual(after.field.bag, {});
  assert.ok(!after.field.sites.some(([, label]: [number, string]) => label === "瀑布"));
});
test("continent: high water cannot trap the last low-tide traveller or invalidate a boardwalk", () => {
  const s = setup(),
    a = s.land,
    w = s.world;
  a.pos = cell(39, 162);
  observe(a, w);
  assert.ok(!passable(a, w, cell(40, 162)));
  a.tick = 126;
  assert.ok(advance(a, w, cell(40, 162)));
  assert.equal(advance(a, w, cell(41, 162)), false);
  assert.ok(advance(a, w, cell(39, 162)));
  assert.equal(a.tick, 128);
  a.bag.漂木 = 1;
  perform(s, "栈道");
  assert.ok(advance(a, w, cell(40, 162)));
});
test("continent: hidden cave resources are indistinguishable until lit; one unique lamp", () => {
  const s = setup(),
    a = s.land,
    w = s.world;
  a.pos = cell(55, 122);
  observe(a, w);
  const dark = localView(a, w);
  assert.ok(!JSON.stringify(dark).includes("晶石"));
  a.picked[a.pos] = 2;
  assert.deepEqual(localView(a, w), dark);
  assert.match(perform(s, "拾取晶石"), /还没/);
  delete a.picked[a.pos];
  w.lamp = "hand";
  assert.ok(localView(a, w).options.includes("拾取晶石"));
  assert.match(perform(s, "拾取晶石"), /带上/);
  assert.match(perform(s, "拾取晶石"), /还没/);
  assert.equal(a.bag.晶石, 1);
});
test("continent: hypotheses don't leak through model options and a butterfly trip cannot accept a wish", async (t) => {
  let input: PlanInput | undefined;
  const p = await start(t, {
    ...simple,
    plan: async (i) => {
      input = i;
      return undefined;
    },
  });
  await p.send("plan", { command: "我们能做什么" });
  assert.ok(input);
  assert.doesNotMatch(JSON.stringify(input), /镜片|useMirror/);
  assert.equal(p.state.world.mirror, undefined);
  for (const choice of ["inspect", "takeMirror", "reflect", "bird"]) {
    await p.send("plan", { choice });
    await p.finish();
  }
  assert.equal(p.state.longWish.state, "proposed");
  await p.send("plan", { command: "我们一起去看蝴蝶" });
  assert.equal(p.state.plan.label, "蝶");
  await p.finish();
  assert.equal(p.state.longWish.state, "proposed");
  await p.send("longWish", { response: "refuse" });
  await p.send("plan", { choice: "pine" });
  await p.finish();
  assert.equal(p.state.longWishes[0].state, "refused");
  assert.equal(p.state.longWish, undefined);
});
test("continent: portable weaving asks on first material, stops without consuming, and bridges reconnect on reload", async (t) => {
  const p = await start(t);
  await p.send("walk", { cell: crossing - 1 });
  await p.finish();
  assert.equal(p.state.field.pos, crossing - 1);
  for (const key of ["拾取漂木", "拾取芦苇"]) await p.send("field", { key });
  await p.send("plan", { command: "编绳，以后都这样" });
  assert.match(p.state.plan.caution, /芦苇/);
  await assert.rejects(p.step(), /NEED_CONFIRMATION/);
  await p.send("stop");
  assert.equal(p.state.field.bag.芦苇, 1);
  await p.send("plan", { command: "编绳，以后都这样" });
  await p.step(true);
  assert.equal(p.state.world.rope, 1);
  assert.ok(p.state.methods.some((m: any) => m.id === "m_weave"));
  await p.send("field", { key: "木桥" });
  assert.equal(p.state.world.rope, 0);
  assert.deepEqual(p.state.field.bag, {});
  await p.send("load");
  await p.send("walk", { cell: crossing });
  await p.finish();
  assert.equal(p.state.field.pos, crossing);
  assert.match(p.state.field.clue, /木桥/);
});
test("continent: persistent ground and sound constraints apply to clicks, plans and fast return", async (t) => {
  const p = await start(t);
  await p.send("plan", { command: "别踩花坡" });
  await p.send("plan", { command: "别吵醒鸟" });
  await p.send("load");
  await p.send("walk", { cell: cell(32, 155) });
  assert.equal(p.state.plan, undefined);
  assert.ok(!p.state.choices.some((c: any) => c.id === "ring"));
  await p.send("plan", { command: "循着水声走" });
  await p.finish();
  await p.send("plan", { command: "回家" });
  let count = 0;
  while (p.state.plan) {
    assert.ok(++count < 100);
    assert.notEqual(terrain(p.state.plan.next, 1), "flowers");
    await p.step();
  }
  assert.equal(p.state.field.pos, anchors.home);
});
test("continent: unknown, obstructed or rainy slope cannot launch a construction wish", () => {
  const s = setup(),
    a = s.land;
  a.pos = spring;
  observe(a, s.world);
  assert.ok(a.found[spring]);
  a.found[basin] = "干洼地";
  delete a.known[spring + size];
  syncProjects(s);
  assert.equal(s.longWishes.length, 0);
  observe(a, s.world);
  a.edits[spring + size] = "营地";
  syncProjects(s);
  assert.equal(s.longWishes.length, 0);
  delete a.edits[spring + size];
  a.tick = 64 * 5;
  syncProjects(s);
  assert.equal(s.longWishes.length, 0);
  a.tick += 64;
  syncProjects(s);
  assert.equal(s.longWishes[0].id, "waterway");
});
test("continent: water crosses unloaded areas, develops identically away or nearby, recedes after removal", () => {
  const s = setup(),
    a = s.land;
  for (let p = spring + size; p <= basin; p += size) {
    a.pos = p;
    observe(a, s.world);
    perform(s, "水渠");
  }
  assert.equal(a.wet[basin], 0);
  const far = unpackLand(packLand(a));
  far.pos = cell(150, 80);
  for (const expected of [1, 2]) {
    a.tick += 64;
    far.tick += 64;
    assert.equal(growth(far, basin), expected);
    assert.equal(growth(a, basin), expected);
  }
  syncProjects(s);
  const view = localView(a, s.world);
  assert.equal(view.nearby, "花谷");
  assert.ok(view.tiles.filter((tile) => tile[4] === 2).length > 7);
  assert.equal(s.longWishes[0].state, "completed");
  delete far.edits[spring + size];
  flow(far);
  assert.equal(far.wet[basin], undefined);
  assert.equal(growth(far, basin), 2);
  far.tick += 128;
  assert.equal(growth(far, basin), 0);
  assert.equal(far.edits[basin], "水渠");
  far.edits[spring - size] = "水渠";
  flow(far);
  assert.equal(far.wet[spring - size], undefined);
});
test("continent: lights must be linked and lit at night for a visitor; a refused goal stays quiet", () => {
  const s = setup(),
    a = s.land,
    w = s.world;
  w.lighthouse = true;
  a.found[cell(48, 165)] = "守塔人日志";
  a.bag.蜂蜡 = 2;
  syncProjects(s);
  assert.equal(s.longWishes[0].id, "beacons");
  s.longWishes[0].state = "refused";
  syncProjects(s);
  assert.equal(s.longWishes[0].state, "refused");
  a.edits[cell(36, 162)] = "路灯";
  a.tick = 192;
  syncProjects(s);
  assert.ok(!localView(a, w).guest);
  a.edits[cell(32, 161)] = "路灯";
  syncProjects(s);
  assert.equal(s.longWishes[0].state, "completed");
  assert.ok(localView(a, w).guest);
  assert.equal(s.shared.filter((m) => m.id === "guest").length, 1);
});

test("continent: a stopped legacy action keeps the last stride without spending or taking a resource", async (t) => {
  const p = await start(t);
  await p.send("plan", { choice: "gatherWood" });
  await p.step();
  const first = p.state.field.pos;
  assert.notEqual(first, anchors.path);
  assert.notEqual(first, anchors.grove);
  assert.equal(p.state.world.wood, 0);
  await p.send("stop");
  await p.send("load");
  assert.equal(p.state.field.pos, first);
  assert.equal(p.state.world.wood, 0);
});

test("continent: changing fiber, correction and forgetting each require a fresh confirmation", async (t) => {
  const p = await start(t);
  await p.send("walk", { cell: cell(32, 157) });
  await p.finish();
  await p.send("field", { key: "拾取藤蔓" });
  await p.send("plan", { command: "编绳，以后都这样" });
  assert.match(p.state.plan.caution, /藤蔓/);
  await p.step(true);
  await p.send("walk", { cell: cell(32, 154) });
  await p.finish();
  await p.send("field", { key: "拾取芦苇" });
  await p.send("plan", { command: "按你教的办法" });
  assert.match(p.state.plan.caution, /芦苇/);
  await p.step(true);
  await p.send("plan", { command: "下次先问问我" });
  await p.send("field", { key: "休息" });
  await p.send("field", { key: "拾取芦苇" });
  await p.send("load");
  await p.send("field", { key: "编绳" });
  assert.ok(p.state.plan.caution);
  await p.send("stop");
  await p.send("forget", { method: "m_weave" });
  await p.send("field", { key: "编绳" });
  assert.ok(p.state.plan.caution);
  assert.equal(p.state.field.bag.芦苇, 1);
  assert.equal(p.state.world.rope, 2);
});

test("exploration: butterfly sightings stop beside the flowers, respect promises and survive reload", async (t) => {
  const p = await start(t);
  await p.send("plan", { command: "别踩花坡" });
  await p.send("plan", { command: "我们一起去看蝴蝶" });
  const map = new Map(p.state.field.atlas);
  while (p.state.plan) {
    assert.notEqual(map.get(String(p.state.plan.next)), "flowers");
    await p.step();
  }
  assert.match(p.state.notice, /蝴蝶/);
  assert.match(p.state.notice, /花坡旁|花坡边/);
  assert.equal(p.state.world.signal, null);
  await p.send("load");
  assert.equal(p.state.shared.filter((m: SharedExperience) => m.id === "butterfly").length, 1);
  const revision = p.state.revision;
  await p.send("plan", { command: "我们一起去看蝴蝶" });
  await p.finish();
  assert.match(p.state.notice, /蝴蝶.*翅膀/);
  assert.equal(p.state.revision, revision);
  assert.equal(p.state.shared.filter((m: SharedExperience) => m.id === "butterfly").length, 1);
});

test("exploration: the upstream trail reaches the spring and guides one real dig per gap", async (t) => {
  const p = await start(t);
  for (let i = 0; i < 3; i++) {
    await p.send("plan", { command: "沿溪向上走" });
    await p.finish();
    assert.match(p.state.notice, /泉眼/);
    assert.equal(p.state.field.pos, i === 0 ? spring + 1 : spring);
  }
  assert.equal(p.state.longWish.guide, undefined);
  await p.send("longWish", { wishId: "waterway", response: "accept" });
  assert.equal(p.state.longWish.guide.remaining, 7);
  for (let next = spring + size, left = 7; next <= basin; next += size, left--) {
    const guide = p.state.longWish.guide;
    assert.equal(guide.cell, next);
    assert.equal(guide.remaining, left);
    await p.send("walk", { cell: guide.cell });
    await p.finish();
    assert.match(p.state.longWish.guide.label, /脚下/);
    await p.send("field", { key: "水渠" });
    if (next < basin) {
      assert.match(p.state.notice, /水流过来了.*还差/);
      assert.equal(p.state.longWish.guide.remaining, left - 1);
    }
  }
  assert.ok(p.state.longCompleted);
  assert.match(p.state.notice, /泉水到洼地/);
  assert.doesNotMatch(p.state.notice, /再挖/);
  assert.equal(p.state.longWish, undefined);
  assert.equal(p.state.longWishes[0].state, "completed");
  await p.send("load");
  for (const stage of ["嫩草", "花"]) {
    await p.send("field", { key: "休息" });
    assert.match(p.state.field.clue, new RegExp(stage));
    assert.equal(p.state.longCompleted, undefined);
  }
  assert.equal(p.state.field.nearby, "花谷");
  assert.equal(p.state.shared.filter((m: SharedExperience) => m.id === "waterway").length, 1);
});
test("exploration: an upstream move records only its arrival site and digging accepts the pending wish", async (t) => {
  const p = await start(t);
  await p.send("plan", { command: "我想顺着水声往溪流上方走走，看看源头那里有什么，可以吗？" });
  await p.finish();
  assert.match(p.state.notice, /干洼地/);
  assert.equal(p.state.shared.length, 1);
  await p.send("plan", { command: "循水声" });
  await p.finish();
  assert.ok(p.state.field.sites.some(([, label]: [number, string]) => label === "瀑布"));
  assert.ok(!p.state.field.sites.some(([, label]: [number, string]) => label === "泉眼"));
  assert.equal(p.state.shared.length, 2);
  assert.equal(p.state.longWish, undefined);
  await p.send("plan", { command: "循水声" });
  await p.finish();
  assert.ok(p.state.field.sites.some(([, label]: [number, string]) => label === "泉眼"));
  assert.equal(p.state.shared.length, 3);
  assert.equal(p.state.longWish.state, "proposed");
  await p.send("walk", { cell: spring + size });
  await p.finish();
  await p.send("field", { key: "水渠" });
  assert.equal(p.state.longWish.state, "accepted");
  assert.equal(p.state.longWishes.find((item: LongWish) => item.id === "waterway").state, "accepted");
  assert.ok(p.state.longWish.guide);
  await p.send("load");
  assert.equal(p.state.longWish.state, "accepted");
});
test("exploration: side channel points west at the basin, blocked steps and duplicate digs do not save", async (t) => {
  const p = await start(t);
  for (let i = 0; i < 2; i++) {
    await p.send("plan", { command: "循水声" });
    await p.finish();
  }
  await p.send("longWish", { wishId: "waterway", response: "accept" });
  for (let next = spring + 1; next <= basin + 1; next += size) {
    await p.send("walk", { cell: next });
    await p.finish();
    await p.send("field", { key: "水渠" });
  }
  assert.equal(p.state.field.relative, "东1格");
  assert.equal(p.state.longWish.guide.cell, basin);
  assert.match(p.state.longWish.guide.label, /西1格/);
  const rev = p.state.revision;
  await p.send("plan", { command: "挖渠" });
  assert.match(p.state.notice, /已经有水渠/);
  await p.send("walk", { cell: basin + 2 });
  assert.match(p.state.notice, /溪水/);
  await p.send("load");
  assert.equal(p.state.revision, rev);
  assert.equal(p.state.shared.filter((m: SharedExperience) => m.label.includes("水渠")).length, 1);
  await p.send("walk", { cell: basin });
  await p.finish();
  await p.send("field", { key: "水渠" });
  assert.ok(p.state.longCompleted);
});

test("exploration: old per-tile channel memories migrate once and a connected basin receives credit", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "echo-channel-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const path = join(dir, "channel.sqlite");
  const service = createIslandService(simple, "offline", path);
  t.after(() => service.close());
  const created = await service.handle({ type: "create" });
  assert.ok("id" in created);
  const { id } = created;
  const db = new DatabaseSync(path);
  const row = db.prepare("SELECT data FROM islands_v1 WHERE id=?").get(id);
  const save = JSON.parse(String(row!.data));
  const a = createLand("path", 42);
  a.pos = spring;
  observe(a, save.world);
  for (let p = spring + size; p <= basin; p += size) {
    a.pos = p;
    observe(a, save.world);
    a.edits[p] = "水渠";
    a.memories.push({ id: "built_水渠_" + p, label: "我们一起做了水渠。", at: p, tick: 0 });
  }
  flow(a);
  save.land = packLand(a);
  save.shared = a.memories;
  save.longWishes = [{ id: "waterway", goal: "waterway", state: "accepted", evidence: [], text: "把水引到洼地。" }];
  db.prepare("UPDATE islands_v1 SET data=? WHERE id=?").run(JSON.stringify(save), id);
  db.close();
  for (let n = 0; n < 2; n++) {
    const view = await service.handle({ type: "load", id });
    assert.ok("revision" in view);
    assert.equal(view.revision, 1);
    assert.equal(view.field.pos, basin);
    assert.equal(view.field.works.length, 7);
    assert.equal(view.longWishes[0].state, "completed");
    assert.equal(view.shared.filter((m) => m.label.includes("水渠")).length, 1);
    assert.equal(view.shared.find((m) => m.id === "built_水渠")?.at, spring + size);
  }
});

test("visual seasons follow saved time without changing daylight, rainfall or tides", () => {
  const a = createLand("path", 42);
  for (const [i, season] of ["春", "夏", "秋", "冬", "春"].entries()) {
    for (const [j, phase] of ["清晨", "午后", "黄昏", "夜晚"].entries()) {
      const period = i * 12 + j;
      a.tick = period * 64 + 63;
      const view = localView(unpackLand(packLand(a)), newWorld());
      assert.deepEqual([view.season, view.phase, view.high, view.rain], [season, phase, j % 2 === 0, period % 7 === 5]);
    }
  }
});
