import { DatabaseSync } from "node:sqlite";
import { randomUUID, randomInt } from "node:crypto";
import { readIdea } from "./discovery.ts";
import { PlaygroundError } from "./playground.ts";
import {
  actions,
  apply,
  candidates,
  correctLatestMethod,
  done,
  initialHabits,
  longWishAvailable,
  longWishEvidence,
  longWishEvidenceKey,
  longWishId,
  longWishProgress,
  longWishText,
  methodId,
  newWorld,
  optionsFor,
  perceive,
  places,
  recordMethod,
  resolvePlan,
  sharedForAction,
  suggestions,
  validWish,
} from "./island.ts";
import type { Goal, Habit, IslandAgent, LongWish, Method, SharedExperience, Wish, World } from "./island.ts";

import {
  packLand,
  unpackLand,
  advance,
  anchors,
  cautionFor,
  clue,
  createLand,
  distance,
  fieldIntent,
  localView,
  nextStep,
  observe,
  perform,
  routeKnown,
  syncProjects,
  travelIntent,
  travelOutcome,
  waterwayGuide,
  waterwayRemaining,
} from "./continent.ts";
import type { Land, Travel } from "./continent.ts";

type Save = {
  land: Land;
  world: World;
  wish?: Wish;
  finished: Goal[];
  memories: string[];
  paused: boolean;
  wishSource?: string;
  methods: Method[];
  habits: Habit[];
  shared: SharedExperience[];
  longWishes: LongWish[];
};
type Pending = {
  travel?: Travel;
  field?: string;
  cells?: number[];
  authorized?: boolean;
  token: string;
  steps: string[];
  all: string[];
  teach: boolean;
  confirmed: boolean;
  revision: number;
  source: string;
  expires: number;
};
type PlanMeta = { all: string[]; teach: boolean; confirmed: boolean };
const bad = () => new PlaygroundError("INVALID_INPUT");
const stale = () => new PlaygroundError("STATE_CHANGED", 409);
const ttl = 120_000;
const constraints = ["不动木屋", "不熄窗灯", "不拆镜片", "不惊动小鸟", "保留现在的东西"];

function serialize(save: Save) {
  return JSON.stringify({ ...save, land: packLand(save.land) });
}
function migrateChannelMemories(save: Save) {
  // Older saves recorded a separate, identically worded memory for every tile.
  for (const list of [save.land.memories, save.shared]) {
    const seen = new Set<string>();
    for (let i = 0; i < list.length; i++) {
      const match = /^built_(水渠|陶管)(?:_\d+)?$/.exec(list[i].id);
      if (!match) continue;
      const id = "built_" + match[1];
      if (seen.has(id)) {
        list.splice(i--, 1);
        continue;
      }
      seen.add(id);
      list[i].id = id;
      list[i].label = "我们一起铺好了第一段" + match[1] + "。";
    }
  }
  syncProjects(save);
}
function normalize(save: Save, id: string) {
  save.land ??= createLand(save.world.at, parseInt(id.slice(0, 8), 16));
  if (save.land.version !== 1 || save.land.layout !== 1 || save.land.generator !== 1) throw stale();
  observe(save.land, save.world, false);
  const legacyShared = !Array.isArray(save.shared);
  save.methods ??= [];
  save.habits ??= initialHabits.map((habit) => ({ ...habit }));
  save.shared ??= [];
  save.longWishes ??= [];
  save.world.wood ??= 0;
  save.world.bridge ??= false;
  save.world.lighthouse ??= false;
  if (legacyShared) {
    const shared: SharedExperience[] = [];
    const add = (entry?: SharedExperience) => {
      if (entry && !shared.some((item) => item.id === entry.id)) shared.push({ ...entry });
    };
    if (save.world.signal === "mirror") add(sharedForAction.reflect);
    if (save.world.signal === "lamp") add(sharedForAction.flash);
    if (save.world.signal === "bell") add(sharedForAction.ring);
    if (save.world.curtain) add(sharedForAction.shade);
    if (save.world.crop !== "empty") add(sharedForAction.sow);
    if (save.world.crop === "bloom") add(sharedForAction.water);
    for (const letter of save.world.letters) {
      if (letter === "鸟窝") add(sharedForAction.bird);
      if (letter === "松枝") add(sharedForAction.pine);
      if (letter === "夜光花") add(sharedForAction.petal);
    }
    if (save.world.flower) add(sharedForAction.flower);
    if (save.world.bridge) add(sharedForAction.buildBridge);
    if (save.world.lighthouse) add(sharedForAction.buildLighthouse);
    save.shared = shared;
  }
  return save;
}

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
    const stored = JSON.parse(String(row.data));
    const raw = { ...stored, land: stored.land?.explored ? unpackLand(stored.land) : stored.land } as Save;
    const migrate = !raw.land;
    const save = normalize(raw, id);
    let revision = Number(row.rev);
    const oldChannels = save.land.memories.some((m) => /^built_(水渠|陶管)_\d+$/.test(m.id));
    if (oldChannels) migrateChannelMemories(save);
    if (migrate || oldChannels) {
      if (update.run(serialize(save), id, revision).changes !== 1) throw stale();
      revision++;
    }
    return { revision, save };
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
      const first: Save = {
        world: newWorld(),
        land: createLand("path", randomInt(2147483647)),
        finished: [],
        memories: ["看见小船在海面闪灯。"],
        paused: false,
        methods: [],
        habits: initialHabits.map((habit) => ({ ...habit })),
        shared: [],
        longWishes: [],
      };
      db.prepare("INSERT INTO islands_v1 VALUES (?,0,?)").run(id, serialize(first));
    }
    let { revision, save } = read(id);
    const w = save.world;
    const a = save.land;
    const before =
      body.delta === true && body.revision === revision && type !== "load" && type !== "create"
        ? new Set(Object.keys(a.known))
        : undefined;
    const atHome = () => distance(a.pos, anchors.path) <= 13;
    const restrict = (step: string) => {
      const constraints = save.longWishes
        .filter((item) => item.state === "accepted" || item.state === "proposed")
        .map((item) => item.constraint);
      if (step === "ring" && !w.curtain && (a.rules.includes("别吵醒鸟") || constraints.includes("不惊动小鸟")))
        return true;
      if (step === "takeLamp" && (constraints.includes("不动木屋") || constraints.includes("不熄窗灯"))) return true;
      return false;
    };
    const remember = (entry: string) => {
      save.memories = [...save.memories, entry].slice(-16);
    };
    const syncHabits = () => {
      for (const method of save.methods) {
        if (method.status !== "learned") continue;
        const id = "habit_" + method.id;
        if (!save.habits.some((habit) => habit.id === id))
          save.habits.push({ id, label: "习惯用「" + method.label + "」", source: "学会的做法" });
      }
    };
    const maybeProposeLongWish = () => {
      if (!longWishAvailable(save.world, save.shared)) return;
      const evidenceKey = longWishEvidenceKey(save.world, save.shared);
      const existing = save.longWishes.find((wish) => wish.id === longWishId);
      if (existing) return;
      const proposal: LongWish = {
        id: longWishId,
        goal: "lighthouse",
        text: longWishText(save.shared),
        state: "proposed",
        evidence: longWishEvidence(save.world, save.shared),
        evidenceKey,
      };
      save.longWishes.push(proposal);
      remember("新念头：" + proposal.text);
    };
    function respondLongWish(wish: LongWish, response: string, constraint?: unknown) {
      if (response === "accept") {
        if (wish.blocked) return "先去看看沿途的情况吧。";
        if (save.longWishes.filter((v) => v.state === "accepted").length >= 2)
          return "已经一起做着两件事了，先放下一件吧。";
        wish.state = "accepted";
        if (wish.id !== "lighthouse") return "好，一起试试吧。";
        return "好，我们一起把灯塔建起来。";
      }
      if (response === "defer") {
        wish.state = "deferred";
        return "好，我先把它放进手帐里，不催你。";
      }
      if (response === "refuse") {
        wish.state = "refused";
        return "好，这件事先不做了。";
      }
      if (response === "constrain" && typeof constraint === "string" && constraints.includes(constraint)) {
        wish.constraint = constraint;
        return "好，我把这个限制记在灯塔心愿里。";
      }
      return "";
    }
    function voiceLongWish(wish: LongWish, command: string) {
      if (
        wish.id === "lighthouse" &&
        /木屋|家|窗|镜片|鸟窝|小鸟/.test(command) &&
        /别动|不要动|不能动|保留|别拆|不许/.test(command)
      ) {
        const constraint = /木屋|家/.test(command)
          ? "不动木屋"
          : /窗/.test(command)
          ? "不熄窗灯"
          : /镜片/.test(command)
          ? "不拆镜片"
          : /鸟窝|小鸟/.test(command)
          ? "不惊动小鸟"
          : "保留现在的东西";
        return respondLongWish(wish, "constrain", constraint);
      }
      if (/^(?:我)?(?:不想要|拒绝|不想建|不要这|算了吧)(?:灯塔|这个心愿|水渠|灯链)?[。！]?$/.test(command))
        return respondLongWish(wish, "refuse");
      if (/^(先放着吧?|以后再说|回头再说|暂时不做|晚点再说|等等再说)[。！]?$/.test(command))
        return respondLongWish(wish, "defer");
      if (/^(好[，,]?)?(我们)?(一起建|开始建|就这么建|建吧|接受心愿)(灯塔|水渠|灯链)?[吧。！]*$/.test(command))
        return respondLongWish(wish, "accept");
      return "";
    }
    const priorCompletions = new Set(
      save.longWishes.filter((item) => item.state === "completed").map((item) => item.id)
    );
    const commit = (discover = true) => {
      observe(a, save.world, discover);
      syncProjects(save);
      if (update.run(serialize(save), id, revision).changes !== 1) throw stale();
      revision++;
    };
    function view(extra: Record<string, unknown> = {}) {
      const { land, ...publicSave } = save;
      const field = localView(land, save.world, before);
      const completed = save.longWishes.find(
        (item) => item.id !== "lighthouse" && item.state === "completed" && !priorCompletions.has(item.id)
      );
      return {
        id,
        revision,
        mode,
        ...publicSave,
        world: { ...save.world, mirror: save.world.seen ? save.world.mirror : undefined },
        field,
        places,
        facts: atHome() ? perceive(save.world) : [field.clue, ...a.rules],
        choices: atHome()
          ? suggestions(save.world, save.paused ? undefined : save.wish?.goal).filter((c) => !restrict(c.id))
          : [],
        needsWish: atHome() && !save.wish && !save.paused && candidates(save.world, save.finished).length > 0,
        longWish: (() => {
          const active =
            save.longWishes.find((item) => !item.blocked && item.state === "proposed") ??
            save.longWishes.find((item) => item.state === "accepted");
          return active
            ? {
                ...active,
                progress: active.id === "lighthouse" ? longWishProgress(save.world) : [],
                guide: (() => {
                  if (active.id !== "waterway" || active.state !== "accepted" || active.blocked) return undefined;
                  const guide = waterwayGuide(a);
                  return guide ? { ...guide, remaining: waterwayRemaining(a) } : undefined;
                })(),
              }
            : undefined;
        })(),
        ...extra,
        ...(completed
          ? {
              longCompleted: true,
              notice:
                completed.id === "waterway"
                  ? "泉水到洼地啦！休息一次看草发芽，再休息一次看花开。"
                  : "从木屋到码头，归航的灯都亮起来了！",
            }
          : {}),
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
    if (type === "forget") {
      const target = save.methods.find((method) => method.id === body.method);
      if (!target) throw stale();
      cancel(id);
      if (target.steps.includes("weave")) a.ropeFrom = [];
      save.methods = save.methods.filter((method) => method.id !== target.id);
      save.habits = save.habits.filter((habit) => habit.id !== "habit_" + target.id);
      remember("忘掉做法：" + target.label);
      commit();
      return view({ source: "direct", notice: "好，这个做法我不当作会做了。" });
    }
    if (type === "longWish") {
      const existing = save.longWishes.find((wish) => wish.id === (body.wishId ?? longWishId));
      if (body.response === "reopen") {
        if (!existing || existing.state === "completed" || existing.state === "accepted") throw stale();
        cancel(id);
        if (existing.blocked || (existing.id === "lighthouse" && !longWishAvailable(save.world, save.shared)))
          return view({ notice: "现在还没有合适的机会。" });
        existing.state = "proposed";
        if (existing.id === "lighthouse") existing.evidenceKey = longWishEvidenceKey(save.world, save.shared);
        commit();
        return view({ source: "direct", notice: existing.text });
      }
      if (!existing || (existing.state !== "proposed" && !(existing.state === "accepted" && body.response === "defer")))
        throw stale();
      const response = typeof body.response === "string" ? body.response : "";
      const notice = respondLongWish(existing, response, body.constraint);
      if (!notice) throw bad();
      cancel(id);
      commit();
      return view({ source: "direct", notice });
    }
    const perception = {
      facts: [...(atHome() ? perceive(w) : []), clue(a, w), ...a.rules],
      memories: [...save.memories, ...a.memories.slice(-3).map((m) => m.label)],
    };
    if (type === "wish" && !atHome()) return view();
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

    function queue(steps: string[], source: string, extra: Record<string, unknown> = {}, meta?: PlanMeta) {
      const action = actions(save.world).find((a) => a.id === steps[0]);
      if (!action) throw stale();
      const cells = routeKnown(a, save.world, anchors[action.at]);
      if (!cells || restrict(steps[0])) return view({ notice: "现在没有符合约定的已知路线。" });
      const token = randomUUID();
      const all = meta?.all ?? steps;
      const teach = meta?.teach ?? false;
      const confirmed = meta?.confirmed ?? false;
      const method = save.methods.find(
        (item) => (item.id === methodId(all) || item.id === methodId([steps[0]])) && item.status === "needsConfirm"
      );
      const caution =
        action.caution ?? (!confirmed && method ? "你让我下次先问一句。要按「" + method.label + "」做吗？" : undefined);
      pending.set(id, { token, cells, steps, all, teach, confirmed, revision, source, expires: Date.now() + ttl });
      return view({
        ...extra,
        source,
        plan: {
          token,
          label: action.label,
          caution,
          next: cells[0],
          remaining: steps.length,
        },
      });
    }
    function fieldAction(key: string, confirmed = false, teach = false) {
      cancel(id);
      const caution = cautionFor(save, key);
      if (caution && !confirmed) {
        const token = randomUUID();
        pending.set(id, {
          token,
          field: key,
          steps: [],
          all: [],
          teach,
          confirmed: false,
          revision,
          source: "direct",
          expires: Date.now() + ttl,
        });
        return view({ plan: { label: key, token, caution, remaining: 1 } });
      }
      const rope = w.rope;
      // Field actions only reveal new terrain when the clock or inventory changes.
      const fieldState = () => JSON.stringify([{ ...a, known: undefined }, w]);
      const previous = fieldState();
      const notice = perform(save, key, body.name);
      if (w.rope > rope) {
        save.methods = recordMethod(save.methods, ["weave"], teach).map((method) =>
          method.id === "m_weave" ? { ...method, label: "用植物纤维编绳" } : method
        );
        syncHabits();
      }
      if (previous !== fieldState()) commit();
      return view({ notice });
    }
    function travelPlan(travel: Travel, next = nextStep(a, w, travel)) {
      cancel(id);
      if (next === undefined) {
        const count = a.memories.length;
        const result = travelOutcome(a, travel);
        if (count !== a.memories.length) commit();
        return view({
          notice: result ?? (a.pos === travel.end ? "已经到了。" : "这里走不通了。可以绕路、休息或试试搭桥。"),
        });
      }
      const token = randomUUID();
      pending.set(id, {
        token,
        travel,
        cells: [next],
        steps: [],
        all: [],
        teach: false,
        confirmed: false,
        revision,
        source: "direct",
        expires: Date.now() + ttl,
      });
      return view({ plan: { token, label: travel.kind, remaining: 1, next, fast: travel.kind === "回家" } });
    }
    if (type === "field" && typeof body.key === "string") {
      if (!/^[\p{Script=Han}]{1,12}$/u.test(body.key)) throw bad();
      return fieldAction(body.key);
    }
    if (type === "walk" && typeof body.cell === "number" && Number.isInteger(body.cell) && a.known[body.cell])
      return travelPlan({ kind: "走走", end: body.cell, left: 192 * 192 });
    if (type === "plan") {
      const options = optionsFor(w, save.methods).filter((o) => !o.steps.some(restrict));
      if (body.command !== undefined) {
        const command = readIdea(body.command);
        if (!command || body.choice !== undefined) throw bad();
        if (/别踩花|不要踩花/.test(command)) {
          cancel(id);
          const notice = perform(save, "别踩花坡");
          commit();
          const trip = travelIntent(a, command.replace(/(别踩花坡?|不要踩花坡?)/, ""));
          return trip ? travelPlan(trip) : view({ notice });
        }
        // A letter needs a greeting first. Don't let a compound request silently
        // choose a costly greeting or replace the requested drawing.
        const wantsDrawing = /寄.*画|画.*寄|画一幅|画一张/.test(command) && !/不想|别寄|不要/.test(command);
        if (wantsDrawing && atHome()) {
          const subjects = options.filter(o=>["pine","bird","petal"].includes(o.id)).map(o=>o.label.slice(3,-2));
          const unsupported = /灯塔|大海|海和|海景/.test(command);
          if(!w.signal) return view({notice:(unsupported?"海和灯塔我还不会画。":"")+"先和小船打个招呼，等邮筒浮标来了，就能寄鸟窝或松枝的画。你想怎么打招呼？"});
          if(unsupported) return view({notice:subjects.length?"这幅画我还不会画。现在可以寄"+subjects.join("或")+"的画。":"现在没有新画可以寄了。"});
        }
        const trip = travelIntent(a, command);
        if (trip?.kind==="沿溪" && !trip.end && !/^(沿溪向上走|循水声)$/.test(command))
          trip.pauseAtDiscovery=true;
        if (trip) return travelPlan(trip);

        const pendingWish = save.longWishes.find(
          (wish) =>
            wish.state === "proposed" &&
            !wish.blocked &&
            (!/灯塔|水渠|灯链/.test(command) ||
              command.includes({ lighthouse: "灯塔", waterway: "水渠", beacons: "灯链" }[wish.id]))
        );
        if (pendingWish) {
          const notice = voiceLongWish(pendingWish, command);
          if (notice) {
            cancel(id);
            commit();
            return view({ source: "direct", notice });
          }
        }
        const field = fieldIntent(a, command);
        if (field) return fieldAction(field, false, /以后都|记住/.test(command));
        if (/不对|错了|下次先问|先问问我|别这样/.test(command) && save.methods.length) {
          cancel(id);
          save.methods = correctLatestMethod(save.methods);
          remember("玩家提醒：下次先问一句再动手。");
          commit();
          return view({ source: "direct", notice: "好，下次先问一句。" });
        }
        if (/忘掉|忘记/.test(command) && save.methods.length) {
          cancel(id);
          const forgotten = save.methods.at(-1)!;
          if (forgotten.steps.includes("weave")) a.ropeFrom = [];
          save.methods = save.methods.filter((method) => method.id !== forgotten.id);
          save.habits = save.habits.filter((habit) => habit.id !== "habit_" + forgotten.id);
          remember("忘掉做法：" + forgotten.label);
          commit();
          return view({ source: "direct", notice: "好，这个做法我不当作会做了。" });
        }
        if (
          /按你教|上次那样/.test(command) &&
          (a.bag.芦苇 || a.bag.藤蔓) &&
          save.methods.some((m) => m.steps.includes("weave") && m.status !== "candidate")
        )
          return fieldAction("编绳");
        if (!atHome()) {
          // Free-form online requests can only select a short, non-consuming local action.
          if (mode === "live" && !/不要|别|停|不想|不许/.test(command)) {
            const moves = new Map([
              ["look", "查看周围"],
              ["north", "往北走"],
              ["east", "往东走"],
              ["south", "往南走"],
              ["west", "往西走"],
              ["home", "回家"],
              ["wander", "随便逛逛"],
            ]);
            const local = [...moves].map(([id, label]) => ({ id, label, steps: [id] }));
            const selected = await run(id, revision, (signal) =>
              agent.plan({ ...perception, command, options: local }, signal)
            );
            const label = selected?.length === 1 ? moves.get(selected[0]) : undefined;
            if (label === "查看周围") return fieldAction("查看");
            const intent = label && travelIntent(a, label);
            if (intent) return travelPlan(intent);
          }
          return view({ notice: "我们可以看看周围、沿溪走，或沿已知的路回家。" });
        }
        // Only the player's explicit hypothesis can trigger this search before inspection.
        if (
          !w.seen &&
          !w.signal &&
          (w.flower || w.lamp === "home") &&
          /镜片|镜子/.test(command) &&
          /反射|问好|招呼/.test(command) &&
          !/别|不|只看|先看|观察|能不能|吗|？/.test(command)
        )
          return queue(["inspect", "takeMirror", "reflect"], "direct");
        const intent = await run(id, revision, (signal) =>
          agent.plan({ ...perception, command, options, wish: save.paused ? undefined : save.wish }, signal)
        );
        if (!intent) return view({ source: "fallback", notice: "暂时没连上我的思考工具。可以点下面的动作继续。" });
        const steps = resolvePlan(w, intent, command, save.methods);
        if (steps && !/按你教|上次那样/.test(command) && ((steps.includes("takeLamp") && !/窗灯|提.*灯|拿.*灯|用.*灯|灯光|闪灯|带.*灯/.test(command)) || (steps.includes("ring") && !/钟|铃/.test(command))))
          return view({source:mode,notice:"我先不动窗灯，也不敲钟。想和小船打招呼的话，我们可以先去潮池看看。"});
        if (!steps) return view({ source: mode, notice: "我没听懂要怎么做。可以换个说法，或指给我看吗？" });
        const teach = /记住|以后都|就这么|教你|学会|以后照这样|按这个来/.test(command);
        return queue(steps, mode, {}, { all: steps, teach, confirmed: false });
      }
      if (!atHome()) throw bad();
      const option = options.find((o) => o.id === body.choice);
      if (!option || option.steps.length !== 1) throw bad();
      cancel(id);
      return queue(option.steps, "direct", {}, { all: option.steps, teach: false, confirmed: false });
    }
    if (type === "step") {
      const plan = pending.get(id);
      if (!plan || plan.revision !== revision || plan.token !== body.token || plan.expires < Date.now()) throw stale();
      if (plan.field) {
        if (body.confirm !== true) throw new PlaygroundError("NEED_CONFIRMATION", 409);
        return fieldAction(plan.field, true, plan.teach);
      }
      if (plan.travel) {
        const t = plan.travel;
        const p = plan.cells![0];
        const previous = a.pos;
        const found = a.memories.length;
        const moved = advance(a, w, p, false);
        t.previous = previous;
        t.left--;
        pending.delete(id);
        if (moved) observe(a, w, true);
        const discovery=t.pauseAtDiscovery && a.memories[found];
        const next = moved && !discovery ? nextStep(a, w, t) : undefined;
        const result = moved && next == null ? travelOutcome(a, t) : undefined;
        if (moved) commit(false);
        if (next != null) {
          const response = travelPlan(t, next);
          if (found < a.memories.length) return { ...response, notice: a.memories[found].label };
          return response;
        }
        return view({
          notice: !moved ? "潮水到了，先留在安全的地方。" : discovery && !result ? discovery.label+"想继续找源头，就点「循水声」。" : result ?? a.memories[found]?.label ?? clue(a, w),
        });
      }
      const [step, ...rest] = plan.steps;
      const action = actions(w).find((a) => a.id === step);
      if (!action) throw stale();
      const needsConfirm =
        save.methods.some(
          (method) =>
            (method.id === methodId(plan.all) || method.id === methodId([step])) && method.status === "needsConfirm"
        ) && !plan.confirmed;
      if ((action.caution || needsConfirm) && !plan.authorized && body.confirm !== true)
        throw new PlaygroundError("NEED_CONFIRMATION", 409);
      pending.delete(id);
      if (restrict(step)) throw stale();
      if (body.confirm === true) plan.authorized = true;
      while (plan.cells?.length) {
        if (!advance(a, w, plan.cells.shift()!)) {
          commit();
          return view({ notice: "前面走不通，我们先停下。" });
        }
        if (body.stride && plan.cells.length) {
          commit();
          const token = randomUUID();
          pending.set(id, { ...plan, token, revision });
          return view({ plan: { token, label: action.label, remaining: plan.steps.length, next: plan.cells[0] } });
        }
      }
      if (a.pos !== anchors[action.at]) throw stale();
      save.world = apply(w, step);
      remember(action.result);
      const shared = sharedForAction[step];
      if (shared && !save.shared.some((item) => item.id === shared.id)) {
        save.shared.push({ ...shared, at: a.pos, tick: a.tick });
        remember("共同经历：" + shared.label);
      }
      if (!rest.length) {
        save.methods = recordMethod(save.methods, plan.all, plan.teach);
        syncHabits();
      }
      const completed = save.wish && done(save.world, save.wish.goal) ? save.wish : undefined;
      if (completed) {
        save.finished.push(completed.goal);
        remember("实现心愿：" + completed.text);
        delete save.wish;
        delete save.wishSource;
      }
      let longCompleted = false;
      const longWish = save.longWishes.find((wish) => wish.id === longWishId && wish.state !== "completed");
      if (save.world.lighthouse && longWish) {
        longWish.state = "completed";
        remember("长期心愿完成：" + longWish.text);
        longCompleted = true;
      }
      maybeProposeLongWish();
      commit();
      const extra = {
        notice: action.result,
        completed,
        ...(longCompleted ? { longCompleted: true } : {}),
        source: plan.source,
      };
      return rest.length && !completed
        ? queue(rest, plan.source, extra, {
            all: plan.all,
            teach: plan.teach,
            confirmed: plan.confirmed || !!plan.authorized,
          })
        : view(extra);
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
