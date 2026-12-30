import assert from "node:assert/strict";
import { test } from "node:test";
import { once } from "node:events";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { actions, apply, candidates, newWorld, pathTo, places, resolvePlan } from "../src/island.ts";
import type { Place, IslandAgent } from "../src/island.ts";
import { createIslandService } from "../src/island-service.ts";
import { configurePi } from "../src/pi.ts";
import { createPlaygroundServer } from "../src/server.ts";

const pi = configurePi();
type Service = ReturnType<typeof createIslandService>;
async function player(service: Service) {
  // Use the same request sequence as the client, without an animation clock.
  let state: any = await service.handle({ type: "create" });
  const send = async (type: string, extra = {}) => {
    state = await service.handle({ id: state.id, revision: state.revision, type, ...extra });
    return state;
  };
  const step = (confirm = false) => send("step", { token: state.plan.token, confirm });
  return {
    send,
    step,
    get state() {
      return state;
    },
  };
}

test("island: routes stay on connected landmarks and plans respect observation, budgets and constraints", () => {
  for (const place of Object.keys(places) as Place[]) {
    if (place !== "path") assert.equal(pathTo("path", place).at(-1), place);
  }
  assert.ok(pathTo("pool", "dock").includes("pier"));
  const w = newWorld();
  assert.equal(resolvePlan(w, ["takeMirror"], "捡起镜片"), null);
  assert.equal(resolvePlan(w, ["ring"], "别吵醒小鸟"), null);
  assert.equal(resolvePlan(w, ["lightBoat"], "不动窗灯"), null);
  assert.equal(resolvePlan(w, ["useMirror"], "只看一下"), null);
  assert.equal(resolvePlan(w, ["inspect", "makeShade"], "试一下"), null);
  assert.deepEqual(resolvePlan(w, ["flower", "ring"], "移花再敲钟"), ["flower", "ring"]);
  assert.equal(
    actions(w).some((a) => a.id === "reflect"),
    false
  );
  assert.throws(() => apply(w, "win"));
});

test("island: identical signals with different prior actions generate different wishes", () => {
  const after = (...steps: string[]) => steps.reduce(apply, newWorld());
  const goals = (...steps: string[]) => candidates(after(...steps), ["greet"]).map((c) => c.goal);
  assert.deepEqual(goals("ring"), ["sleep"]);
  const shade = ["gather", "weave", "shade"];
  assert.deepEqual(goals(...shade, "ring"), ["letter"]);
  assert.equal(after(...shade).grass, 0);
  assert.equal(after(...shade).rope, 0);
  const lamp = ["takeLamp", "placeLamp", "flash"];
  assert.deepEqual(goals(...lamp), ["light"]);
  assert.deepEqual(goals("flower", ...lamp), ["letter"]);
  assert.deepEqual(goals(...lamp, "lift", "return"), ["letter"]);
  assert.deepEqual(goals("inspect", "takeMirror", "reflect"), ["letter"]);
  const docked = after("inspect", "takeMirror", "reflect", "bird", "sow", "water", "pine", "petal");
  const options = candidates(docked, []).map((c) => c.goal);
  assert.ok(options.includes("visit_home"));
  assert.ok(!options.includes("visit_pool") && !options.includes("visit_rock"));
  assert.ok(!candidates(apply(docked, "go_home"), ["visit_home"]).some((c) => c.goal.startsWith("visit_")));
});

test("island: real Pi core with offline stream, interrupt after one step, replay and explicit consent", async (t) => {
  const service = createIslandService(pi.island, pi.mode);
  t.after(() => service.close());
  const p = await player(service);
  assert.equal((await p.send("wish")).wishSource, "offline");
  await p.send("plan", { command: "用镜片反射窗光" });
  assert.equal(p.state.plan.remaining, 3);
  const replay = { id: p.state.id, revision: p.state.revision, type: "step", token: p.state.plan.token };
  await p.step();
  assert.equal(p.state.world.seen, true);
  await assert.rejects(service.handle(replay), /STATE_CHANGED/);
  const old = p.state.plan.token;
  await p.send("stop");
  await assert.rejects(p.send("step", { token: old }), /STATE_CHANGED/);
  assert.equal(p.state.world.mirror, "pool");
  await p.send("plan", { command: "敲两下钟" });
  assert.ok(p.state.plan.caution);
  await assert.rejects(p.step(), /NEED_CONFIRMATION/);
  assert.equal(p.state.world.awake, false);
  assert.equal((await p.step(true)).completed.goal, "greet");
  assert.equal((await p.send("wish")).wish.goal, "sleep");
  await p.send("plan", { command: "帮小鸟挂上草帘" });
  while (p.state.plan) await p.step();
  assert.equal(p.state.world.curtain, true);
  assert.equal(p.state.world.awake, false);
  assert.equal((await p.send("wish")).wish.goal, "letter");
});

test("island: file-backed save reopens after shutdown, isolates browsers, does not store the command and can be erased", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "echo-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const path = join(dir, "test.sqlite");
  let service = createIslandService(pi.island, pi.mode, path);
  const p = await player(service);
  await p.send("wish");
  const command = "请用镜片反射窗光跟海上的小船问个好";
  await p.send("plan", { command });
  while (p.state.plan) await p.step();
  const saved = await p.send("wish");
  service.close();
  assert.equal((await readFile(path)).includes(command), false);
  service = createIslandService(pi.island, pi.mode, path);
  t.after(() => service.close());
  const load = { id: saved.id, type: "load" };
  assert.deepEqual(await service.handle(load), saved);
  assert.equal((await player(service)).state.world.signal, null);
  await service.handle({ ...load, type: "delete", revision: saved.revision });
  await assert.rejects(service.handle(load), /SAVE_NOT_FOUND/);
});

test("island: delayed, invalid and failed model proposals cannot commit stale or invented facts", async (t) => {
  const agent: IslandAgent = {
    wish: async () => ({ goal: "welcome", text: "我希望小船已经靠岸。" }),
    plan: async () => new Promise(() => {}),
  };
  const service = createIslandService(agent, "live", ":memory:", 40);
  t.after(() => service.close());
  const p = await player(service);
  await p.send("wish");
  assert.equal(p.state.wishSource, "fallback");
  assert.equal(p.state.wish.goal, "greet");
  const running = p.send("plan", { command: "试试敲钟" });
  const rejected = assert.rejects(running, /STATE_CHANGED/);
  await p.send("stop");
  await rejected;
  assert.equal(p.state.world.signal, null);
  const timer = setTimeout(() => {}, 150);
  try {
    assert.equal((await p.send("plan", { command: "拿灯" })).source, "fallback");
  } finally {
    clearTimeout(timer);
  }
  await p.send("pause");
  await p.send("plan", { choice: "inspect" });
  await p.step();
  assert.equal(p.state.paused, true);
  await p.send("pause");
  assert.equal(p.state.wish.goal, "greet");
  await assert.rejects(p.send("plan", { command: "我的手机号是1234567" }), /INVALID_INPUT/);
});

test("island: main app and API complete a non-microphone chapter through the boat docking", async (t) => {
  const server = createPlaygroundServer();
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  const base = "http://127.0.0.1:" + address.port;
  assert.match(await (await fetch(base)).text(), /href="\/island"/);
  for (const page of ["/island", "/island.js", "/island-view.js", "/island.css"]) {
    const response = await fetch(base + page);
    assert.ok(response.ok);
    await response.text();
  }
  let snapshot: any = {};
  async function post(type: string, data = {}) {
    const response = await fetch(base + "/v1/island", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type, id: snapshot.id, revision: snapshot.revision, ...data }),
    });
    assert.equal(response.status, 200);
    snapshot = await response.json();
  }
  await post("create");
  await post("wish");
  for (const choice of ["inspect", "takeMirror", "reflect", "pine", "sow", "water", "bird", "petal"]) {
    await post("plan", { choice });
    await post("step", { token: snapshot.plan.token });
    if (snapshot.needsWish) await post("wish");
  }
  assert.deepEqual(snapshot.finished, ["greet", "letter", "bloom", "welcome"]);
  assert.equal(snapshot.world.letters.length, 3);
  assert.equal(snapshot.wish.goal, "protect");
});
