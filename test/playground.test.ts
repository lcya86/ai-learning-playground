import assert from "node:assert/strict";
import test from "node:test";
import { compose, validate } from "../src/rules.ts";
import { createPlayground } from "../src/playground.ts";
import { configurePi } from "../src/pi.ts";
import { fixtureDiscovery, readDiscovery } from "../src/discovery.ts";
import { findOrder, readActivity } from "../src/activities.ts";
import type { Clues, Proposal } from "../src/rules.ts";

const sign: Clues = { intent: "exit", group: 2, reserve: 0 };
const share: Clues = { intent: "share", group: 3, reserve: 1 };
const tick = () => new Promise<void>(resolve => setImmediate(resolve));

test("installed Pi Agent runs its proposal tool with offline model transport", async () => {
  const runtime = configurePi();
  assert.equal(runtime.mode, "offline");
  assert.deepEqual(await runtime.generate(share, new AbortController().signal), compose(share));
});

function client(runtime = createPlayground(async clues => compose(clues))) {
  const session = runtime.open();
  let count = 0;
  return {
    read: () => runtime.read(session.id),
    stop: () => runtime.stop(session.id),
    move(type: string, payload?: unknown) {
      return runtime.action(session.id, { actionId: `test-${++count}`, revision: runtime.read(session.id).revision, type, payload });
    },
    send: (action: unknown) => runtime.action(session.id, action),
  };
}

test("confirmed clues change validated constraints, not just the story", () => {
  const simple = compose({ ...share, reserve: 0 });
  const compound = compose(share);
  assert.notDeepEqual(simple, compound);
  assert.equal(validate(share, simple), null);
  assert.equal(validate(share, { ...compound, total: 8 }), null);
  assert.equal(validate(share, compound)?.family, "share");
  assert.equal(validate(sign, compose({ ...sign, intent: "enter" })), null);
});

test("no preview before confirmation; sign task opens and gives an honest result", async () => {
  const app = client();
  assert.equal(app.move("select", sign).state, "confirming");
  assert.equal(app.read().challenge, undefined);
  assert.equal(app.move("confirm").state, "generating");
  await tick();
  assert.equal(app.read().state, "preview");
  assert.throws(() => app.move("choose", "exit"), { code: "INVALID_STATE" });
  app.move("start");
  app.move("hint");
  app.move("choose", "enter");
  assert.equal(app.read().completed, false);
  app.move("choose", "exit");
  assert.equal(app.read().completed, true);
  assert.equal(app.read().usedHint, true);
});

test("sharing accepts any legal ordering, and undo does not erase hint evidence", async () => {
  const app = client();
  app.move("select", share);
  app.move("confirm");
  await tick();
  app.move("start");
  app.move("hint");
  app.move("give", 2);
  app.move("undo");
  assert.equal(app.read().usedHint, true);
  for (const guest of [2, 1, 0, 0, 2, 1]) app.move("give", guest);
  app.move("check");
  assert.equal(app.read().completed, true);
  assert.equal(app.read().challenge?.remaining, 1);
});

test("malformed or contradictory output never becomes a preview", async () => {
  const app = client(createPlayground(async () => ({ family: "share", guests: 3, total: 8, reserve: 1 })));
  app.move("select", share);
  app.move("confirm");
  await tick();
  assert.equal(app.read().state, "recoverable");
  assert.equal(app.read().challenge, undefined);
});

test("late output after stop or change of mind cannot publish", async () => {
  for (const stop of [false, true]) {
    let resolve!: (value: Proposal) => void;
    const app = client(createPlayground(() => new Promise(done => { resolve = done; })));
    app.move("select", sign);
    app.move("confirm");
    await tick();
    if (stop) app.stop();
    else app.move("change");
    resolve(compose(sign));
    await tick();
    assert.equal(app.read().state, stop ? "ended" : "asking");
    assert.equal(app.read().challenge, undefined);
  }
});

test("duplicates do not reapply actions or replay historical snapshots", () => {
  const app = client();
  const action = { actionId: "same", revision: 0, type: "select", payload: sign };
  app.send(action);
  app.move("change");
  assert.equal(app.send(action).state, "asking");
  assert.throws(() => app.send({ ...action, payload: share }), { code: "ACTION_REUSED" });
  app.stop();
  assert.equal(app.send(action).state, "ended");
});

test("looking at an explanation is different from exiting the experience", async () => {
  const app = client();
  app.move("select", sign);
  app.move("confirm");
  await tick();
  app.move("start");
  app.move("explain");
  assert.equal(app.read().state, "explanation");
  assert.ok(app.read().explanation);
  app.stop();
  assert.equal(app.read().explanation, undefined);
});

test("Pi discovers different scenes before the user confirms a rule-backed challenge", async () => {
  const runtime = configurePi();
  const space = client(createPlayground(runtime.generate, 8000, runtime.discover));
  const shop = client(createPlayground(runtime.generate, 8000, runtime.discover));
  assert.equal(space.move("explore", "我想帮机器人修飞船").state, "exploring");
  shop.move("explore", "我想开宠物店");
  await tick();
  assert.match(space.read().directions?.question ?? "", /太空站/);
  assert.match(shop.read().directions?.question ?? "", /宠物店/);
  const initial = space.read().directions?.options;
  space.move("another");
  await tick();
  assert.notDeepEqual(space.read().directions?.options, initial);
  assert.match(space.read().directions?.options[1] ?? "", /按线索/);
  space.move("pick", 1);
  assert.match(space.read().intent ?? "", /太空站.*按线索/);
  assert.equal(space.read().challenge, undefined);
  space.move("reconsider");
  assert.equal(space.read().state, "directions");
  space.move("pick", 1);
  space.move("confirm");
  await tick();
  assert.match(space.read().challenge?.goal ?? "", /太空站.*合适的位置/);
  space.move("start");
  space.move("pair", { item: 0, target: 0 });
  assert.equal(space.read().challenge?.matches?.length, 0);
  space.move("pair", { item: 0, target: 1 });
  space.move("undo");
  assert.equal(space.read().challenge?.matches?.length, 0);
  space.move("pair", { item: 1, target: 0 });
  space.move("pair", { item: 0, target: 1 });
  assert.equal(space.read().state, "completed");
});

test("unsafe idea or expired discovery never produces clickable directions", async () => {
  const runtime = configurePi();
  let resolve!: (value: unknown) => void;
  const app = client(createPlayground(runtime.generate, 8000, () => new Promise(done => { resolve = done; })));
  assert.throws(() => app.move("explore", "手机号12345678901"), { code: "INVALID_IDEA" });
  app.move("explore", "我想开宠物店");
  await tick();
  app.stop();
  resolve(await runtime.discover({ idea: "宠物店" }, new AbortController().signal));
  await tick();
  assert.equal(app.read().state, "ended");
  assert.equal(app.read().directions, undefined);
});

test("another round must change a task rule, not just reskin or reorder the same options", () => {
  const original = fixtureDiscovery({ idea: "宠物店" });
  const input = { idea: "宠物店", previous: original.options };
  const reskinned = fixtureDiscovery({ idea: "太空站" });
  assert.equal(readDiscovery(input, { ...reskinned, options: [...reskinned.options].reverse() }), null);
  const replacement = fixtureDiscovery(input);
  assert.ok(readDiscovery(input, replacement));
  const third = { idea: "宠物店", previous: replacement.options };
  assert.ok(readDiscovery(third, fixtureDiscovery(third)));
});

test("sequence checks preconditions but accepts more than one valid route", async () => {
  for (const order of [[3, 0, 1, 2], [0, 1, 3, 2]]) {
    const runtime = configurePi();
    const app = client(createPlayground(runtime.generate, 8000, runtime.discover));
    app.move("explore", "我想修太空站");
    await tick();
    app.move("another");
    await tick();
    app.move("pick", 0);
    app.move("confirm");
    await tick();
    app.move("start");
    app.move("step", 2);
    assert.match(app.read().feedback ?? "", /先完成/);
    assert.deepEqual(app.read().challenge?.stepsDone, []);
    for (const index of order) app.move("step", index);
    assert.equal(app.read().state, "completed");
  }
});

test("a cyclic plan or impossible match is rejected; asking for clarification is allowed", () => {
  const text = (value: unknown, max: number): value is string => typeof value === "string" && value.length > 0 && value.length <= max;
  const cyclic = { kind: "sequence" as const, title: "修理灯", steps: ["检查灯", "换电源", "测试"],
    dependencies: [{ before: 0, after: 1 }, { before: 1, after: 2 }, { before: 2, after: 0 }] };
  assert.equal(findOrder(cyclic), null);
  assert.equal(readActivity("sequence", cyclic, text), null);
  assert.equal(readActivity("match", { title: "归类物品",
    items: [{ label: "甲", trait: "圆" }, { label: "乙", trait: "方" }],
    targets: [{ label: "一", trait: "圆" }, { label: "二", trait: "三角" }] }, text), null);
  assert.deepEqual(readDiscovery({ idea: "虚构想法" }, { question: "你想先处理哪一步？", options: [] })?.options, []);
});
