import assert from "node:assert/strict";
import { test } from "node:test";
import { once } from "node:events";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import {
  actions,
  apply,
  candidates,
  correctLatestMethod,
  longWishAvailable,
  newWorld,
  pathTo,
  places,
  recordMethod,
  resolvePlan,
  sharedForAction,
} from "../src/island.ts";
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
  for (const page of [
    "/island", "/island.js", "/island-view.js", "/island.css", "/island-hd.js",
    "/island-models.js", "/island-effects.js", "/three.module.min.js", "/three.core.min.js",
  ]) {
    const response = await fetch(base + page);
    assert.ok(response.ok);
    const body = await response.text();
    if (page.endsWith(".js")) assert.match(response.headers.get("content-type") ?? "", /javascript/);
    if (page === "/island") {
      assert.match(body, /id="longwish"/);
      assert.match(body, /id="methods"/);
      assert.match(body, /id="shared"/);
    }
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

test("island: world growth turns gathered wood into a shortcut bridge and a lighthouse", () => {
  let w = newWorld();
  assert.equal(actions(w).some((action) => action.id === "buildBridge"), false);
  assert.deepEqual(pathTo("pool", "rock"), ["path", "rock"]);
  assert.deepEqual(pathTo("pool", "rock", true), ["rock"]);
  w = apply(w, "gatherWood");
  assert.equal(w.wood, 4);
  w = apply(w, "buildBridge");
  assert.equal(w.wood, 2);
  assert.equal(w.bridge, true);
  assert.equal(actions(w).some((action) => action.id === "gatherWood"), true);
  w = apply(w, "gatherWood");
  assert.equal(w.wood, 6);
  w = apply(w, "buildLighthouse");
  assert.equal(w.wood, 2);
  assert.equal(w.lighthouse, true);
  assert.equal(actions(w).some((action) => action.id === "buildLighthouse"), false);
});

test("island: methods become candidates, learn by repetition, and remember corrections", () => {
  const steps = ["gather", "weave", "shade"];
  let methods = recordMethod([], steps, false);
  assert.equal(methods.length, 1);
  assert.equal(methods[0].status, "candidate");
  methods = recordMethod(methods, steps, false);
  assert.equal(methods[0].status, "learned");
  methods = correctLatestMethod(methods);
  assert.equal(methods[0].status, "needsConfirm");
  methods = recordMethod(methods, steps, true);
  assert.equal(methods[0].status, "learned");
});

test("island: shared experiences gate the long-term lighthouse wish and its lesson", () => {
  const greeting = sharedForAction.reflect!;
  const base = { ...newWorld(), signal: "mirror" as const };
  assert.equal(longWishAvailable(base, []), false);
  assert.equal(longWishAvailable(base, [greeting]), false);
  assert.equal(longWishAvailable({ ...base, letters: ["鸟窝"] }, [greeting]), true);
  assert.equal(longWishAvailable({ ...base, letters: ["鸟窝"], lighthouse: true }, [greeting]), false);
  assert.equal(longWishAvailable({ ...base, signal: "bell" as const, letters: ["鸟窝"] }, [sharedForAction.ring!]), true);
});

test("island: A remembers taught methods, asks after correction, and can forget one", async (t) => {
  const service = createIslandService(pi.island, pi.mode);
  t.after(() => service.close());
  const p = await player(service);
  await p.send("wish");
  await p.send("plan", { command: "去木屋看看，以后都这样" });
  while (p.state.plan) await p.step();
  const taught = p.state.methods.find((method: any) => method.id === "m_go_home");
  assert.equal(taught.status, "learned");
  assert.ok(p.state.habits.some((habit: any) => habit.id === "habit_m_go_home"));

  await p.send("plan", { command: "去码头看看" });
  while (p.state.plan) await p.step();
  assert.equal(p.state.world.at, "dock");
  await p.send("plan", { command: "按你教的办法" });
  while (p.state.plan) await p.step();
  assert.equal(p.state.world.at, "home");

  const corrected = await p.send("plan", { command: "不对，下次先问问我" });
  assert.equal(corrected.methods.find((method: any) => method.id === "m_go_home").status, "needsConfirm");
  await p.send("plan", { command: "去松林看看" });
  while (p.state.plan) await p.step();
  const ask = await p.send("plan", { command: "按你教的办法" });
  assert.ok(ask.plan.caution);
  await assert.rejects(p.step(), /NEED_CONFIRMATION/);
  await p.step(true);
  assert.equal(p.state.world.at, "home");

  const forgotten = await p.send("forget", { method: "m_go_home" });
  assert.equal(forgotten.methods.some((method: any) => method.id === "m_go_home"), false);
  assert.equal(forgotten.habits.some((habit: any) => habit.id === "habit_m_go_home"), false);
  await p.send("plan", { command: "去码头看看" });
  while (p.state.plan) await p.step();
  const afterForget = await p.send("plan", { command: "按你教的办法" });
  assert.equal(afterForget.plan, undefined);
  assert.match(afterForget.notice, /没听懂|换个说法/);
});

test("island: shared memories grow a lighthouse wish that can be limited, refused and completed", async (t) => {
  const service = createIslandService(pi.island, pi.mode);
  t.after(() => service.close());
  const p = await player(service);
  await p.send("wish");
  await p.send("plan", { command: "用镜片反射窗光" });
  while (p.state.plan) await p.step();
  assert.ok(p.state.shared.some((item: any) => item.id === "mirror_greeting"));
  assert.equal(p.state.longWish, undefined);

  await p.send("wish");
  await p.send("plan", { command: "寄一幅鸟窝的画" });
  while (p.state.plan) await p.step();
  const proposed = p.state.longWish;
  assert.equal(proposed.state, "proposed");
  assert.equal(
    proposed.text,
    "你还记得我们第一次用镜片和小船打招呼吗？我想造一座灯塔，这样以后每一艘船都能找到我们。"
  );
  assert.ok(proposed.evidence.some((line: string) => line.includes("镜片")));

  const limited = await p.send("plan", { command: "现在别动木屋" });
  assert.equal(limited.longWish.constraint, "不动木屋");
  assert.equal(limited.longWish.state, "proposed");
  const refused = await p.send("plan", { command: "我不想要灯塔" });
  assert.equal(refused.longWish, undefined);
  assert.equal(refused.longWishes.find((item: any) => item.id === "lighthouse").state, "refused");
  const loaded = await service.handle({ type: "load", id: p.state.id });
  assert.equal(loaded.longWish, undefined);

  const reopened = await p.send("longWish", { response: "reopen" });
  assert.equal(reopened.longWish.state, "proposed");
  assert.equal(reopened.longWish.constraint, "不动木屋");
  const deferred = await p.send("longWish", { response: "defer" });
  assert.equal(deferred.longWish, undefined);
  await p.send("longWish", { response: "reopen" });
  const accepted = await p.send("longWish", { response: "accept" });
  assert.equal(accepted.longWish.state, "accepted");

  await p.send("plan", { command: "去松林捡枯枝" });
  while (p.state.plan) await p.step();
  await p.send("plan", { command: "在潮池边搭桥" });
  while (p.state.plan) await p.step();
  assert.equal(p.state.world.bridge, true);
  await p.send("plan", { command: "去松林捡枯枝" });
  while (p.state.plan) await p.step();
  await p.send("plan", { command: "在石台立起灯塔" });
  while (p.state.plan) await p.step();
  assert.equal(p.state.world.lighthouse, true);
  assert.equal(p.state.longWish, undefined);
  assert.equal(p.state.longWishes.find((item: any) => item.id === "lighthouse").state, "completed");
  assert.ok(p.state.shared.some((item: any) => item.id === "bridge_built"));
  assert.ok(p.state.shared.some((item: any) => item.id === "lighthouse_lit"));
});

test("island: older saves gain growth defaults and inferred shared experiences without resetting", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "echo-legacy-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const path = join(dir, "old.sqlite");
  const id = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  const db = new DatabaseSync(path);
  db.exec("PRAGMA busy_timeout=3000; CREATE TABLE islands_v1 (id TEXT PRIMARY KEY, rev INTEGER NOT NULL, data TEXT NOT NULL)");
  const legacy = {
    world: {
      at: "home",
      lamp: "home",
      signal: "mirror",
      flower: false,
      awake: false,
      curtain: false,
      seen: true,
      mirror: "rock",
      grass: 0,
      rope: 0,
      letters: ["鸟窝"],
      crop: "empty",
      visited: ["path", "home", "pool", "rock", "mail"],
    },
    finished: ["greet", "letter"],
    memories: ["看见小船在海面闪灯。"],
    paused: false,
  };
  db.prepare("INSERT INTO islands_v1 VALUES (?,0,?)").run(id, JSON.stringify(legacy));
  db.close();
  const service = createIslandService(pi.island, pi.mode, path);
  t.after(() => service.close());
  const state = await service.handle({ type: "load", id });
  assert.equal(state.world.bridge, false);
  assert.equal(state.world.wood, 0);
  assert.equal(state.world.lighthouse, false);
  assert.ok(state.shared.some((item: any) => item.id === "mirror_greeting"));
  assert.ok(state.shared.some((item: any) => item.id === "bird_letter"));
  assert.equal(state.methods.length, 0);
  assert.ok(state.habits.length >= 3);
});
