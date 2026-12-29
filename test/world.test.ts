import assert from "node:assert/strict";
import test from "node:test";
import { advanceWorld, initialWorld, readWorld, solveWorld, worldDone, worldView } from "../src/world.ts";
import type { World } from "../src/world.ts";
import { fixtureDiscovery } from "../src/discovery.ts";
import { createPlayground } from "../src/playground.ts";
import { configurePi } from "../src/pi.ts";

const text = (value: unknown, max: number): value is string => typeof value === "string" && value.length > 0 && value.length <= max;
const eq = (fact: number, value: number) => ({ terms: [{ fact, weight: 1 }], op: "eq" as const, value });

function scenario(): World {
  return {
    kind: "world",
    title: "给设备分配能源",
    facts: [{ label: "库存", start: 2, max: 2 }, { label: "甲仓", start: 0, max: 1 },
      { label: "乙仓", start: 0, max: 1 }, { label: "剩余预算", start: 1, max: 1 }],
    actions: [
      { label: "装进甲仓", when: [], effects: [{ fact: 0, delta: -1 }, { fact: 1, delta: 1 }, { fact: 3, delta: -1 }], reveal: [] },
      { label: "装进乙仓", when: [], effects: [{ fact: 0, delta: -1 }, { fact: 2, delta: 1 }, { fact: 3, delta: -1 }], reveal: [] },
      { label: "尝试重复占用", when: [], effects: [{ fact: 0, delta: -1 }, { fact: 2, delta: 1 }], reveal: [] },
      { label: "尝试凭空添加", when: [], effects: [{ fact: 1, delta: 1 }], reveal: [] },
    ],
    invariants: [
      { terms: [{ fact: 0, weight: 1 }, { fact: 1, weight: 1 }, { fact: 2, weight: 1 }], op: "eq", value: 2 },
      { terms: [{ fact: 1, weight: 1 }, { fact: 2, weight: 1 }], op: "le", value: 1 },
    ],
    goals: [[eq(1, 1), eq(3, 0)], [eq(2, 1), eq(3, 0)]],
  };
}

test("world composes conservation, capacity, budget, mutual exclusion and equivalent goals", () => {
  const world = scenario();
  assert.ok(readWorld(world, text));
  const start = initialWorld(world);
  assert.deepEqual(solveWorld(world), [0]);
  assert.deepEqual(advanceWorld(world, start, 3), { error: "invariant" });
  for (const index of [0, 1]) {
    const result = advanceWorld(world, start, index);
    assert.ok("state" in result);
    assert.ok(worldDone(world, result.state));
    assert.deepEqual(advanceWorld(world, result.state, index), { error: "capacity" });
    if (index === 0) {
      assert.deepEqual(advanceWorld(world, result.state, 2), { error: "invariant" });
      assert.deepEqual(advanceWorld(world, result.state, 1), { error: "capacity" });
    }
  }
  assert.deepEqual(start.values, [2, 0, 0, 1]);
});

test("unreachable goals and invalid initial invariants are rejected", () => {
  const world = scenario();
  assert.equal(readWorld({ ...world, goals: [[eq(1, 1), eq(2, 1)]] }, text), null);
  assert.equal(readWorld({ ...world, invariants: [eq(0, 0)] }, text), null);
  assert.equal(readWorld({ ...world, goals: [[eq(0, 2)]] }, text), null);
});

test("evidence gates conclusions and hidden values only become public after observing", () => {
  const task = fixtureDiscovery({ idea: "太空站预算模拟" }).options[0];
  assert.ok(task.intent === "activity" && task.activity.kind === "world");
  const world = task.activity;
  const start = initialWorld(world);
  assert.equal(worldView(world, start).facts[4].value, null);
  assert.deepEqual(advanceWorld(world, start, 1), { error: "evidence" });
  const observed = advanceWorld(world, start, 0);
  assert.ok("state" in observed);
  assert.equal(worldView(world, observed.state).facts[4].value, 0);
  assert.deepEqual(solveWorld(world, observed.state), [1, 2]);
});

test("Pi-generated world obeys reach, evidence, undo and existing completion rules", async () => {
  const runtime = configurePi();
  let now = 0;
  const app = createPlayground(runtime.generate, 8000, runtime.discover, { now: () => now });
  const { id } = app.open();
  let count = 0;
  const send = (type: string, payload?: unknown, binding = {}) => app.action(id, {
    actionId: `world-${++count}`, revision: app.read(id).revision, type, payload, ...binding,
  });
  const scene = () => app.read(id).challenge!.scene!;
  const tick = () => new Promise(resolve => setImmediate(resolve));
  const act = (index: number) => send("world_action", index, { sceneId: scene().sceneId, expectedMoveSeq: scene().motion.seq });
  const walk = (index: number) => {
    const current = scene();
    const station = current.stations.find(item => item.id === current.actionBindings[index].stationId)!;
    const travel = app.walk(id, { sceneId: current.sceneId, seq: current.motion.seq + 1, to: station.use[0] });
    now += travel.remainingMs;
  };
  send("explore", "太空站需要一个带预算和证据的模拟");
  await tick();
  assert.equal(app.read(id).state, "directions");
  send("pick", 0);
  send("confirm");
  await tick();
  send("start", { sceneId: scene().sceneId, mode: "basic" });
  const publicState = () => app.read(id).challenge?.activity;
  const first = publicState();
  assert.ok(first?.kind === "world");
  assert.equal(first.view.facts[4].value, null);
  assert.ok(!("facts" in first) && !("goals" in first));
  assert.throws(() => act(1), { code: "MOVE_CLOSER" });
  walk(1);
  act(1);
  assert.match(app.read(id).feedback ?? "", /证据/);
  walk(0);
  act(0);
  send("undo");
  const undone = publicState();
  assert.ok(undone?.kind === "world");
  assert.equal(undone.view.facts[4].value, null);
  for (const index of [0, 1, 2]) { walk(index); act(index); }
  assert.equal(app.read(id).state, "completed");
  assert.deepEqual(scene().motion.cell, [7, 4]);
});
