import { DatabaseSync } from "node:sqlite";
import { randomUUID } from "node:crypto";
import { readIdea } from "./discovery.ts";
import { PlaygroundError } from "./playground.ts";
import {
  actions,
  apply,
  candidates,
  done,
  newWorld,
  optionsFor,
  pathTo,
  perceive,
  places,
  resolvePlan,
  suggestions,
  validWish,
} from "./island.ts";
import type { Goal, IslandAgent, Wish, World } from "./island.ts";

type Save = {
  world: World;
  wish?: Wish;
  finished: Goal[];
  memories: string[];
  paused: boolean;
  wishSource?: string;
};
type Pending = { token: string; steps: string[]; revision: number; source: string; expires: number };
const bad = () => new PlaygroundError("INVALID_INPUT");
const stale = () => new PlaygroundError("STATE_CHANGED", 409);
const ttl = 120_000;

// The UUID is a per-browser save capability. Only game facts and approved text reach disk.
export function createIslandService(agent: IslandAgent, mode: string, file = ":memory:", timeout = 15000) {
  const db = new DatabaseSync(file);
  db.exec(
    "PRAGMA busy_timeout=3000; CREATE TABLE IF NOT EXISTS islands_v1 (id TEXT PRIMARY KEY, rev INTEGER NOT NULL, data TEXT NOT NULL)"
  );
  const select = db.prepare("SELECT rev,data FROM islands_v1 WHERE id=?");
  const update = db.prepare("UPDATE islands_v1 SET rev=rev+1,data=? WHERE id=? AND rev=?");
  const pending = new Map<string, Pending>();
  const running = new Map<string, AbortController>();
  function read(id: string) {
    const row = select.get(id);
    if (!row) throw new PlaygroundError("SAVE_NOT_FOUND", 404);
    return { revision: Number(row.rev), save: JSON.parse(String(row.data)) as Save };
  }
  function cancel(id: string) {
    running.get(id)?.abort();
    running.delete(id);
    pending.delete(id);
  }
  async function run<T>(id: string, revision: number, job: (signal: AbortSignal) => Promise<T | undefined>) {
    cancel(id);
    const controller = new AbortController();
    running.set(id, controller);
    const deadline = AbortSignal.timeout(timeout);
    const signal = AbortSignal.any([controller.signal, deadline]);
    try {
      const result = await Promise.race([
        job(signal).catch(() => undefined),
        new Promise<undefined>((resolve) => signal.addEventListener("abort", () => resolve(undefined), { once: true })),
      ]);
      if (controller.signal.aborted || read(id).revision !== revision) throw stale();
      return signal.aborted ? undefined : result;
    } finally {
      if (running.get(id) === controller) running.delete(id);
    }
  }

  async function handle(raw: unknown) {
    if (!raw || typeof raw !== "object") throw bad();
    const body = raw as Record<string, unknown>;
    const type = body.type;
    const saveId = type === "create" ? randomUUID() : body.id;
    if (typeof saveId !== "string" || !/^[a-f0-9-]{36}$/.test(saveId)) throw bad();
    const id = saveId;
    if (type === "create") {
      const first: Save = { world: newWorld(), finished: [], memories: ["看见小船在海面闪灯。"], paused: false };
      db.prepare("INSERT INTO islands_v1 VALUES (?,0,?)").run(id, JSON.stringify(first));
    }
    let { revision, save } = read(id);
    const w = save.world;
    const remember = (entry: string) => {
      save.memories = [...save.memories, entry].slice(-16);
    };
    const commit = () => {
      if (update.run(JSON.stringify(save), id, revision).changes !== 1) throw stale();
      revision++;
    };
    function view(extra: Record<string, unknown> = {}) {
      return {
        id,
        revision,
        mode,
        ...save,
        places,
        facts: perceive(save.world),
        choices: suggestions(save.world, save.paused ? undefined : save.wish?.goal),
        needsWish: !save.wish && !save.paused && candidates(save.world, save.finished).length > 0,
        ...extra,
      };
    }
    if (type === "create" || type === "load") return view();
    if (type === "stop") {
      cancel(id);
      commit();
      return view({ notice: "停下来了。已经做过的事都还在。" });
    }
    if (body.revision !== revision) throw stale();
    if (type === "delete") {
      cancel(id);
      if (!db.prepare("DELETE FROM islands_v1 WHERE id=? AND rev=?").run(id, revision).changes) throw stale();
      return { deleted: true };
    }
    if (type === "pause") {
      cancel(id);
      save.paused = !save.paused;
      commit();
      return view();
    }
    const perception = { facts: perceive(w), memories: save.memories };
    if (type === "wish") {
      const possible = candidates(w, save.finished);
      if (!possible.length || save.wish || save.paused) return view();
      const draft = await run(id, revision, (signal) => agent.wish({ ...perception, candidates: possible }, signal));
      const proposal =
        draft &&
        possible.some((p) => p.goal === draft.goal) &&
        readIdea(draft.text) &&
        validWish(draft.goal, draft.text)
          ? { goal: draft.goal, text: draft.text }
          : undefined;
      const first = possible[0];
      save.wish = proposal ?? { goal: first.goal, text: first.text };
      save.wishSource = proposal ? mode : "fallback";
      commit();
      return view();
    }

    function queue(steps: string[], source: string, extra: Record<string, unknown> = {}) {
      const action = actions(save.world).find((a) => a.id === steps[0]);
      if (!action) throw stale();
      const token = randomUUID();
      pending.set(id, { token, steps, revision, source, expires: Date.now() + ttl });
      return view({
        ...extra,
        source,
        plan: {
          token,
          label: action.label,
          caution: action.caution,
          path: pathTo(save.world.at, action.at),
          remaining: steps.length,
        },
      });
    }
    if (type === "plan") {
      const options = optionsFor(w);
      if (body.command !== undefined) {
        const command = readIdea(body.command);
        if (!command || body.choice !== undefined) throw bad();
        const intent = await run(id, revision, (signal) =>
          agent.plan({ ...perception, command, options, wish: save.paused ? undefined : save.wish }, signal)
        );
        if (!intent) return view({ source: "fallback", notice: "暂时没连上我的思考工具。可以点下面的动作继续。" });
        const steps = resolvePlan(w, intent, command);
        if (!steps) return view({ source: mode, notice: "我没听懂要怎么做。可以换个说法，或指给我看吗？" });
        return queue(steps, mode);
      }
      const option = options.find((o) => o.id === body.choice);
      if (!option || option.steps.length !== 1) throw bad();
      cancel(id);
      return queue(option.steps, "direct");
    }
    if (type === "step") {
      const plan = pending.get(id);
      if (!plan || plan.revision !== revision || plan.token !== body.token || plan.expires < Date.now()) throw stale();
      const [step, ...rest] = plan.steps;
      const action = actions(w).find((a) => a.id === step);
      if (!action) throw stale();
      if (action.caution && body.confirm !== true) throw new PlaygroundError("NEED_CONFIRMATION", 409);
      pending.delete(id);
      save.world = apply(w, step);
      remember(action.result);
      const completed = save.wish && done(save.world, save.wish.goal) ? save.wish : undefined;
      if (completed) {
        save.finished.push(completed.goal);
        remember("实现心愿：" + completed.text);
        delete save.wish;
        delete save.wishSource;
      }
      commit();
      const extra = { notice: action.result, completed, source: plan.source };
      return rest.length && !completed ? queue(rest, plan.source, extra) : view(extra);
    }
    throw bad();
  }
  function reap() {
    for (const [id, item] of pending) if (item.expires < Date.now()) pending.delete(id);
  }
  function close() {
    for (const id of running.keys()) cancel(id);
    db.close();
  }
  return { handle, close, reap };
}
