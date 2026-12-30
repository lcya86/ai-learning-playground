import assert from "node:assert/strict";
import test from "node:test";
import { fixtureDiscovery } from "../src/discovery.ts";
import { route } from "../src/navigation.ts";
import { createPlayground } from "../src/playground.ts";
import { compose } from "../src/rules.ts";
import { artSpecs, createScene, validScene } from "../src/scene.ts";
import { createArtService } from "../src/scene-art.ts";
import type { ArtSpec } from "../src/scene.ts";
import type { World } from "../src/world.ts";
import { positionAt } from "../web/project.js";

const tick = () => new Promise(resolve => setImmediate(resolve));

test("the first frame can be timestamped before the browser received the route", () => {
  const motion = { cell: [4, 6], path: [[4, 5], [5, 5]], remainingMs: 320 };
  assert.deepEqual(positionAt(motion, 1001, 1000), [4, 6]);
  assert.deepEqual(positionAt(motion, 1001, 1081), [4, 5.5]);
  assert.deepEqual(positionAt(motion, 1001, 1321), [5, 5]);
});

function garden() {
  const option = fixtureDiscovery({ idea: "温室幼苗养护模拟" }).options[0];
  assert.ok(option.intent === "activity" && option.activity.kind === "world");
  return { story: option.scene, world: option.activity };
}

async function session(idea = "温室幼苗养护模拟", tools: Parameters<typeof createPlayground>[3] = {}) {
  let time = 0;
  const app = createPlayground(async clues => compose(clues), 8000, undefined, { now: () => time, ...tools });
  const { id } = app.open();
  let count = 0;
  const send = (type: string, payload?: unknown, fields = {}) => app.action(id, { actionId: `scene-${++count}`, revision: app.read(id).revision, type, payload, ...fields });
  send("explore", idea);
  await tick();
  send("pick", 0);
  send("confirm");
  await tick();
  const scene = () => app.read(id).challenge!.scene!;
  const act = (index: number) => send("world_action", index, { sceneId: scene().sceneId, expectedMoveSeq: scene().motion.seq });
  const walk = (to: readonly [number, number]) => {
    const level = scene();
    const request = { sceneId: level.sceneId, seq: level.motion.seq + 1, to };
    return { request, motion: app.walk(id, request) };
  };
  const approach = (index: number) => {
    const level = scene();
    const station = level.stations.find(station => station.id === level.actionBindings[index].stationId)!;
    time += walk(station.use[0]).motion.remainingMs;
  };
  return { app, id, send, scene, act, walk, approach, advance: (ms: number) => { time += ms; } };
}

function image(spec: ArtSpec) {
  // Provider envelope for asset-lifecycle tests. Decoding is a separate browser check.
  const png = Buffer.alloc(45);
  Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]).copy(png);
  png.writeUInt32BE(13, 8); png.write("IHDR", 12);
  png.writeUInt32BE(spec.purpose === "background" ? 1536 : 1024, 16);
  png.writeUInt32BE(1024, 20); png.write("IEND", 37);
  return png;
}

test("explicit binding survives action reorder and a generic ten-action board is reachable", () => {
  const { story, world } = garden();
  const reordered = { ...world, actions: [...world.actions].reverse() };
  const map = createScene("garden", story, reordered);
  assert.deepEqual(map.actionBindings.map(binding => binding.stationId), ["plant", "can", "probe"]);
  assert.equal(validScene(map, reordered), true);
  const crowded = { ...world, actions: Array.from({ length: 10 }, (_, i) => ({ ...world.actions[i % 3], label: `操作${i}` })) };
  const generic = createScene("other", { ...story, place: "图书馆" }, crowded);
  assert.equal(generic.stations.length, 10);
  assert.ok(generic.stations.every(station => route(generic, generic.spawn, station.use[0])));
  assert.equal(validScene({ ...generic, walls: [generic.spawn] }, crowded), false);
  assert.equal(validScene({ ...generic, actionBindings: Array(10).fill(generic.actionBindings[0]) }, crowded), false);
  assert.equal(validScene({ ...generic, walls: [[9, 0]] }, crowded), false);
  const small = { ...crowded, actions: crowded.actions.slice(0, 2) };
  assert.equal(validScene(createScene("small", story, small), small), true);
});

test("walking reuses no task revisions, and stale operations never consume resources", async () => {
  const game = await session();
  const { app, id, send, scene, act, walk, approach, advance } = game;
  send("start", { sceneId: scene().sceneId, mode: "basic" });
  const walkRequest = walk([7, 2]);
  assert.ok(walkRequest.motion.path.every(cell => !scene().walls.some(wall => String(wall) === String(cell))));
  assert.deepEqual(app.walk(id, walkRequest.request), walkRequest.motion);
  assert.throws(() => app.walk(id, { ...walkRequest.request, to: [0, 6] }), { code: "MOVE_CHANGED" });
  assert.throws(() => act(1), { code: "MOVE_CLOSER" });
  advance(walkRequest.motion.remainingMs);
  assert.match(act(1).feedback ?? "", /证据/);
  approach(0);
  act(0);
  approach(1);
  const stale = { actionId: "delayed-action", revision: app.read(id).revision, type: "world_action", payload: 1,
    sceneId: scene().sceneId, expectedMoveSeq: scene().motion.seq };
  approach(0);
  approach(1);
  assert.equal(app.read(id).revision, stale.revision);
  assert.throws(() => app.action(id, stale), { code: "MOVE_CHANGED" });
  const valid = { ...stale, actionId: "water", expectedMoveSeq: scene().motion.seq };
  assert.equal(app.action(id, valid).state, "playing");
  approach(2);
  const values = () => {
    const task = app.read(id).challenge!.activity;
    assert.ok(task?.kind === "world");
    return task.view.facts.map(fact => fact.value);
  };
  app.action(id, valid);
  assert.deepEqual(values(), [1, 1, 0, 0]);
  send("undo");
  assert.deepEqual(values(), [2, 0, 0, 0]);
  assert.deepEqual(scene().motion.cell, [7, 4]);
  const baseline = app.read(id).revision;
  for (let i = 0; i < 260; i++) advance(walk(i % 2 ? [7, 4] : [7, 5]).motion.remainingMs);
  assert.equal(app.read(id).revision, baseline);
  approach(1); act(1); approach(2); act(2);
  assert.equal(app.read(id).state, "completed");
  assert.deepEqual(values(), [1, 1, 1, 0]);
});

test("world admission reserves action budget for start and recovery", async () => {
  const { story } = garden();
  const world: World = {
    kind: "world", title: "循环搬运", facts: [
      { label: "甲资源", start: 0, max: 20 }, { label: "乙资源", start: 0, max: 20 },
      { label: "阶段", start: 0, max: 20 },
    ],
    actions: [
      { label: "收集资源", when: [{ fact: 1, op: "eq", value: 0 }], effects: [{ fact: 0, delta: 1 }], reveal: [] },
      { label: "转运资源", when: [{ fact: 0, op: "eq", value: 20 }], effects: [{ fact: 1, delta: 1 }], reveal: [] },
      { label: "清空库存", when: [{ fact: 1, op: "eq", value: 20 }], effects: [{ fact: 0, delta: -1 }], reveal: [] },
      { label: "完成阶段", when: [{ fact: 0, op: "eq", value: 0 }, { fact: 1, op: "eq", value: 20 }], effects: [{ fact: 1, delta: -20 }, { fact: 2, delta: 1 }], reveal: [] },
    ], invariants: [], goals: [[{ terms: [{ fact: 2, weight: 1 }], op: "eq", value: 4 }]],
  };
  const app = createPlayground(async clues => compose(clues), 8000, async () => ({ question: "要开始搬运吗？", options: [{ intent: "activity", activity: world, scene: story }] }));
  const { id } = app.open();
  for (const [i, type] of ["explore", "pick", "confirm"].entries()) {
    app.action(id, { actionId: type, revision: app.read(id).revision, type, payload: ["搬运资源", 0, undefined][i] });
    await tick();
  }
  const result = app.read(id);
  assert.equal(result.state, "recoverable");
  assert.match(result.feedback ?? "", /更多操作/);
});

test("asset lock cancels queued work and ignores in-flight results", async () => {
  const pending: { spec: ArtSpec; signal: AbortSignal; resolve: (buffer: Buffer) => void }[] = [];
  const art = createArtService((spec, signal) => new Promise(resolve => pending.push({ spec, signal, resolve })));
  const { story, world } = garden();
  const map = createScene("garden", story, world);
  const specs = artSpecs(map, story);
  assert.deepEqual(specs.slice(0, 2).map(spec => [spec.id, spec.purpose]), [
    ["background", "background"], ["avatar", "character"],
  ]);
  assert.match(specs[1].prompt, /straw sunhat/);
  const job = art.begin(map.sceneId, specs);
  assert.equal(pending.length, 2);
  assert.equal(job.lock("generated", 0), false);
  assert.equal(job.lock("basic"), true);
  const locked = job.snapshot();
  assert.equal(locked.phase, "locked");
  assert.ok(pending.every(item => item.signal.aborted));
  pending.forEach(item => item.resolve(image(item.spec)));
  await tick();
  assert.equal(pending.length, 2);
  assert.deepEqual(job.snapshot(), locked);
  assert.equal(job.image("background", locked.manifestVersion), undefined);
  job.dispose();
});

test("cache budgets prevent extra requests and expire even with passive polling", async () => {
  let calls = 0;
  let clock = 0;
  const art = createArtService(async spec => { calls++; return image(spec); }, { limit: 50, perAsset: 50 });
  const game = await session(undefined, { art, wallTime: () => clock });
  await tick();
  const { app, id, send, scene } = game;
  const preview = scene().art;
  assert.equal(preview.phase, "settled");
  assert.equal(calls, 1);
  assert.equal(preview.assets.filter(asset => asset.reason === "capacity").length, preview.assets.length - 1);
  assert.throws(() => send("start", { sceneId: scene().sceneId, mode: "generated", manifestVersion: 0 }), { code: "ART_CHANGED" });
  send("start", { sceneId: scene().sceneId, mode: "generated", manifestVersion: preview.manifestVersion });
  const level = scene();
  assert.ok(app.image(id, level.sceneId, "background", level.art.manifestVersion));
  assert.equal(app.image(id, level.sceneId, "background", preview.manifestVersion), undefined);
  clock += 25 * 60_000;
  app.art(id, level.sceneId);
  app.read(id);
  clock += 5 * 60_000;
  app.reap();
  assert.throws(() => app.image(id, level.sceneId, "background", level.art.manifestVersion), { code: "SESSION_NOT_FOUND" });
  const { story, world } = garden();
  const replacement = art.begin("new", artSpecs(createScene("new", story, world), story));
  await tick();
  assert.equal(calls, 2);
  replacement.dispose();
});

test("a scene deadline keeps finished images and freezes a late provider result", async () => {
  const pending: { spec: ArtSpec; resolve: (buffer: Buffer) => void }[] = [];
  const art = createArtService(spec => new Promise(resolve => pending.push({ spec, resolve })), { timeoutMs: 20 });
  const { story, world } = garden();
  const map = createScene("garden", story, world);
  const job = art.begin(map.sceneId, artSpecs(map, story));
  pending[0].resolve(image(pending[0].spec));
  await new Promise(resolve => setTimeout(resolve, 35));
  const ready = job.snapshot();
  assert.equal(ready.phase, "settled");
  assert.equal(ready.assets[0].state, "generated");
  assert.equal(ready.assets[1].reason, "timeout");
  assert.equal(job.lock("generated", ready.manifestVersion), true);
  const locked = job.snapshot();
  for (const item of pending.slice(1)) item.resolve(image(item.spec));
  await tick();
  assert.deepEqual(job.snapshot(), locked);
  assert.ok(job.image("background", locked.manifestVersion));
  assert.equal(job.image("probe-art", locked.manifestVersion), undefined);
  job.dispose();
});
