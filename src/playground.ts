import { createHash, randomUUID } from "node:crypto";
import { compose, directionText, getScene, goalText, intentText, readClues, validate } from "./rules.ts";
import type { Clues, Proposal } from "./rules.ts";
import { fixtureDiscovery, readDiscovery, readIdea } from "./discovery.ts";
import type { Discover, Discovery, DiscoveryInput } from "./discovery.ts";
import { findOrder, missingPrerequisites } from "./activities.ts";
import { advanceWorld, initialWorld, solveWorld, worldDone, worldView } from "./world.ts";
import type { WorldState } from "./world.ts";
import { inGrid, motionView, route, sameCell, stepMs } from "./navigation.ts";
import type { Motion } from "./navigation.ts";
import { artSpecs, createScene } from "./scene.ts";
import type { SceneMap } from "./scene.ts";
import { createArtService } from "./scene-art.ts";
import type { ArtJob } from "./scene-art.ts";

type State = "asking" | "exploring" | "directions" | "explore_failed" | "confirming" | "generating" | "preview" | "recoverable" | "playing" | "completed" | "explanation" | "ended";
type Generate = (clues: Clues, signal: AbortSignal) => Promise<unknown>;
type Session = {
  id: string;
  revision: number;
  state: State;
  touched: number;
  actions: Map<string, string>;
  clues?: Clues;
  exploration?: DiscoveryInput;
  directions?: Discovery;
  proposal?: Proposal;
  counts: number[];
  history: number[];
  matches: { item: number; target: number }[];
  world?: WorldState;
  worldHistory: WorldState[];
  scene?: { map: SceneMap; motion: Motion; art: ArtJob; solutionLength: number };
  hints: number;
  feedback?: string;
  run?: AbortController;
};

export class PlaygroundError extends Error {
  readonly code: string;
  readonly status: number;

  constructor(code: string, status = 400) {
    super(code);
    this.code = code;
    this.status = status;
  }
}

const actionLimit = 256;
const actionReserve = 24;
const idleMs = 30 * 60 * 1000;

type Options = { art?: ReturnType<typeof createArtService>; now?: () => number; wallTime?: () => number };
export function createPlayground(generate: Generate, timeoutMs = 8000, discover: Discover = async input => fixtureDiscovery(input),
  { art = createArtService(), now = () => performance.now(), wallTime = Date.now }: Options = {}) {
  const sessions = new Map<string, Session>();

  function expired(session: Session) {
    if (wallTime() - session.touched < idleMs) return false;
    reset(session, "ended");
    sessions.delete(session.id);
    return true;
  }

  function reap() { for (const session of sessions.values()) expired(session); }

  function get(id: string, touch = true) {
    const session = sessions.get(id);
    if (!session || expired(session)) throw new PlaygroundError("SESSION_NOT_FOUND", 404);
    if (touch) session.touched = wallTime();
    return session;
  }

  function sceneFor(session: Session, sceneId: unknown) {
    if (!session.scene || session.scene.map.sceneId !== sceneId) throw new PlaygroundError("SCENE_CHANGED", 409);
    return session.scene;
  }

  function fitsBudget(session: Session, solutionLength: number) {
    return solutionLength + 1 + actionReserve <= actionLimit - session.actions.size;
  }

  function snapshot(session: Session) {
    const proposal = session.proposal;
    const scene = getScene(session.clues);
    const unit = session.clues?.scene ? "份" : "根";
    const visible = proposal && ["preview", "playing", "completed", "explanation"].includes(session.state);
    const remaining = proposal?.family === "share" ? proposal.total - session.history.length : undefined;
    const activity = proposal?.family === "activity" ? proposal.activity : undefined;
    const challenge = visible && proposal ? {
      family: proposal.family,
      goal: goalText(proposal, session.clues),
      actor: scene.actor,
      item: scene.item,
      unit,
      doors: proposal.family === "sign" ? (proposal.layout === "exit-left" ? ["exit", "enter"] : ["enter", "exit"]) : undefined,
      counts: proposal.family === "share" ? session.counts.slice() : undefined,
      remaining,
      activity: activity?.kind === "world" ? {
        kind: "world", title: activity.title, view: worldView(activity, session.world ?? initialWorld(activity)),
      } : activity,
      scene: session.scene ? {
        ...session.scene.map, motion: motionView(session.scene.motion, now()), art: session.scene.art.snapshot(),
      } : undefined,
      stepsDone: activity?.kind === "sequence" ? session.history.slice() : undefined,
      matches: activity?.kind === "match" ? session.matches.map(pair => ({ ...pair })) : undefined,
    } : undefined;
    let hint: string | undefined;
    if (session.state === "playing" && session.hints && proposal) {
      hint = activity
        ? (activity.kind === "world"
          ? (session.hints === 1 ? "先比较现在的状态和目标。哪个数值还差一点？" : "看看是否有线索还没观察，或者哪项行动会超出限制。")
          : activity.kind === "sequence"
          ? (session.hints === 1 ? "哪些步骤有还没完成的前置条件？" : "独立的步骤可以先做；其余的先找齐它们的前置条件。")
          : (session.hints === 1 ? "看看物品的标记，和哪个位置的线索一样？" : "先挑一个容易比对的物品，再找标记相同的空位。"))
        : proposal.family === "sign"
        ? (session.hints === 1 ? `${scene.actor}想往哪个方向走？仔细看看两个牌子的第一个字。` : "想想进门和走出来这两个动作，再比较牌子上的字。")
        : (session.hints === 1 ? "看看每位伙伴面前的数量，怎样让它们一样多？" : `试着轮流给每位伙伴一${unit}，再看还需要留下多少。`);
    }
    const explanation = session.state === "explanation" && proposal
      ? activity
        ? (activity.kind === "world"
          ? `从初始状态出发，一种可行的走法是：${solveWorld(activity)?.map(index => activity.actions[index].label).join(" → ")}。`
          : activity.kind === "sequence"
          ? `一种可行顺序：${findOrder(activity)?.map(index => activity.steps[index]).join(" → ")}。`
          : `把相同线索放在一起：${activity.items.map(card => `${card.label}（${card.trait}）`).join("、")}。`)
        : proposal.family === "sign"
        ? (proposal.goal === "exit" ? "「出口」表示从里面走出来的地方。" : "「入口」表示从外面走进去的地方。")
        : proposal.family === "share" ? `先留 ${proposal.reserve} ${unit}，再平分剩下的${scene.item}，每位分到 ${(proposal.total - proposal.reserve) / proposal.guests} ${unit}。` : undefined
      : undefined;
    return {
      id: session.id, revision: session.revision, state: session.state,
      intent: session.state === "confirming" && session.clues ? intentText(session.clues) : undefined,
      directions: session.state === "directions" && session.directions
        ? { question: session.directions.question, options: session.directions.options.map(directionText) } : undefined,
      challenge, hint, explanation, feedback: visible || session.state === "recoverable" ? session.feedback : undefined,
      completed: session.state === "completed", usedHint: visible ? session.hints > 0 : false,
    };
  }

  function reset(session: Session, next: State) {
    const run = session.run;
    session.run = undefined;
    session.state = next;
    session.clues = undefined;
    session.exploration = undefined;
    session.directions = undefined;
    session.proposal = undefined;
    session.feedback = undefined;
    session.counts = [];
    session.history = [];
    session.matches = [];
    session.world = undefined;
    session.worldHistory = [];
    session.scene?.art.dispose();
    session.scene = undefined;
    session.hints = 0;
    run?.abort();
  }

  function runAsync(
    session: Session, waiting: "exploring" | "generating",
    runTask: (signal: AbortSignal) => Promise<unknown>,
    publish: (result: unknown) => State,
  ) {
    const run = new AbortController();
    session.run = run;
    session.state = waiting;
    const finish = (result?: unknown) => {
      if (session.run !== run || session.state !== waiting) return;
      session.run = undefined;
      session.state = publish(result);
      session.revision++;
    };
    const timer = setTimeout(() => {
      finish();
      run.abort();
    }, timeoutMs);
    timer.unref();
    run.signal.addEventListener("abort", () => clearTimeout(timer), { once: true });
    Promise.resolve().then(() => {
      run.signal.throwIfAborted();
      return runTask(run.signal);
    }).then(finish, () => finish()).finally(() => clearTimeout(timer));
  }

  function begin(session: Session) {
    const clues = session.clues;
    if (!clues) throw new PlaygroundError("INVALID_STATE", 409);
    runAsync(session, "generating", signal => clues.intent === "activity" ? Promise.resolve(compose(clues)) : generate(clues, signal), result => {
      const proposal = validate(clues, result);
      if (!proposal) return "recoverable";
      if (proposal.family === "activity" && proposal.activity.kind === "world") {
        const world = proposal.activity;
        const solution = solveWorld(world);
        if (!solution || !fitsBudget(session, solution.length)) {
          session.feedback = "这道题需要更多操作。可以换道短题，或退出后重新开始。";
          return "recoverable";
        }
        const story = getScene(clues);
        const map = createScene(randomUUID(), story, world);
        session.world = initialWorld(world);
        session.scene = { map, solutionLength: solution.length, art: art.begin(map.sceneId, artSpecs(map, story)),
          motion: { seq: 0, cell: map.spawn, path: [], startedAt: now() } };
      }
      session.feedback = undefined;
      session.proposal = proposal;
      session.counts = proposal.family === "share" ? Array<number>(proposal.guests).fill(0) : [];
      return "preview";
    });
  }

  function explore(session: Session, input: DiscoveryInput) {
    session.exploration = input;
    session.directions = undefined;
    runAsync(session, "exploring", signal => discover(input, signal), result => {
      const directions = readDiscovery(input, result);
      if (!directions) return "explore_failed";
      session.directions = directions;
      return "directions";
    });
  }

  return {
    reap,
    close() {
      for (const session of sessions.values()) reset(session, "ended");
      sessions.clear();
    },
    open() {
      reap();
      if (sessions.size >= 64) throw new PlaygroundError("SESSION_LIMIT", 429);
      const session: Session = { id: randomUUID(), revision: 0, state: "asking", touched: wallTime(), actions: new Map(),
        counts: [], history: [], matches: [], worldHistory: [], hints: 0 };
      sessions.set(session.id, session);
      return snapshot(session);
    },
    read(id: string) { return snapshot(get(id, false)); },
    art(id: string, sceneId: string) { return sceneFor(get(id, false), sceneId).art.snapshot(); },
    image(id: string, sceneId: string, assetId: string, version: number) {
      return sceneFor(get(id, false), sceneId).art.image(assetId, version);
    },
    walk(id: string, input: unknown) {
      const session = get(id);
      if (session.state !== "playing") throw new PlaygroundError("INVALID_STATE", 409);
      if (!input || typeof input !== "object") throw new PlaygroundError("INVALID_INPUT");
      const { sceneId, seq, to } = input as { sceneId?: unknown; seq?: unknown; to?: unknown };
      const level = sceneFor(session, sceneId);
      if (typeof seq !== "number" || !Number.isSafeInteger(seq) || seq < 1 || !inGrid(to, level.map.size)) {
        throw new PlaygroundError("INVALID_INPUT");
      }
      const time = now();
      const current = motionView(level.motion, time);
      const response = () => ({ sceneId: level.map.sceneId, ...motionView(level.motion, time) });
      if (seq === current.seq && level.motion.target && sameCell(to, level.motion.target)) return response();
      if (seq !== current.seq + 1) throw new PlaygroundError("MOVE_CHANGED", 409);
      if (current.remainingMs) throw new PlaygroundError("STILL_WALKING", 409);
      const path = route(level.map, current.cell, to);
      if (!path) throw new PlaygroundError("UNREACHABLE", 409);
      level.motion = { seq, cell: current.cell, path, target: to, startedAt: time };
      return response();
    },
    stop(id: string) {
      const session = get(id);
      if (session.state !== "ended") {
        reset(session, "ended");
        session.revision++;
      }
      return snapshot(session);
    },
    action(id: string, input: unknown) {
      const session = get(id);
      if (session.state === "ended") return snapshot(session);
      if (!input || typeof input !== "object") throw new PlaygroundError("INVALID_INPUT");
      const { actionId, revision, type, payload, sceneId, expectedMoveSeq } = input as {
        actionId: unknown; revision: unknown; type: unknown; payload?: unknown; sceneId?: unknown; expectedMoveSeq?: unknown;
      };
      if (typeof actionId !== "string" || !/^[\w-]{1,64}$/.test(actionId) || !Number.isSafeInteger(revision) || typeof type !== "string") {
        throw new PlaygroundError("INVALID_INPUT");
      }
      const fingerprint = createHash("sha256").update(JSON.stringify([revision, type, payload, sceneId, expectedMoveSeq])).digest("base64url");
      const previous = session.actions.get(actionId);
      if (previous !== undefined) {
        if (previous !== fingerprint) throw new PlaygroundError("ACTION_REUSED", 409);
        return snapshot(session);
      }
      if (session.revision !== revision) throw new PlaygroundError("STATE_CHANGED", 409);
      if (session.actions.size >= actionLimit) throw new PlaygroundError("ACTION_LIMIT", 429);
      const requireState = (state: State) => {
        if (session.state !== state) throw new PlaygroundError("INVALID_STATE", 409);
      };
      const proposal = session.proposal;
      switch (type) {
        case "explore": {
          requireState("asking");
          const idea = readIdea(payload);
          if (idea === null) throw new PlaygroundError("INVALID_IDEA");
          explore(session, { idea });
          break;
        }
        case "another":
          requireState("directions");
          explore(session, { idea: session.exploration?.idea ?? "", detail: session.exploration?.detail, previous: session.directions?.options });
          break;
        case "clarify": {
          requireState("directions");
          const detail = readIdea(payload);
          if (!detail) throw new PlaygroundError("INVALID_IDEA");
          explore(session, { idea: session.exploration?.idea ?? "", detail });
          break;
        }
        case "retry_explore":
          requireState("explore_failed");
          if (!session.exploration) throw new PlaygroundError("INVALID_STATE", 409);
          explore(session, session.exploration);
          break;
        case "pick":
          requireState("directions");
          if (typeof payload !== "number" || !Number.isInteger(payload) || payload < 0 || !session.directions?.options[payload]) throw new PlaygroundError("INVALID_INPUT");
          session.clues = session.directions.options[payload];
          session.state = "confirming";
          break;
        case "reconsider":
          requireState("confirming");
          if (session.directions) {
            session.clues = undefined;
            session.state = "directions";
          } else reset(session, "asking");
          break;
        case "select": {
          requireState("asking");
          const clues = readClues(payload);
          if (!clues) throw new PlaygroundError("INVALID_INPUT");
          session.clues = clues;
          session.state = "confirming";
          break;
        }
        case "change": reset(session, "asking"); break;
        case "confirm": requireState("confirming"); begin(session); break;
        case "retry": requireState("recoverable"); begin(session); break;
        case "start": {
          requireState("preview");
          if (session.scene) {
            if (!fitsBudget(session, session.scene.solutionLength)) throw new PlaygroundError("ACTION_LIMIT", 429);
            if (!payload || typeof payload !== "object") throw new PlaygroundError("INVALID_INPUT");
            const start = payload as { sceneId?: unknown; mode?: unknown; manifestVersion?: number };
            const level = sceneFor(session, start.sceneId);
            if (start.mode !== "basic" && start.mode !== "generated") throw new PlaygroundError("INVALID_INPUT");
            if (!level.art.lock(start.mode, start.manifestVersion)) throw new PlaygroundError("ART_CHANGED", 409);
          }
          session.state = "playing";
          break;
        }
        case "hint": requireState("playing"); session.hints = Math.min(2, session.hints + 1); break;
        case "explain": {
          requireState("playing");
          if (session.scene) {
            const motion = session.scene.motion;
            const time = now();
            const reached = Math.min(motion.path.length, Math.floor((time - motion.startedAt) / stepMs));
            session.scene.motion = { seq: motion.seq, cell: motion.path[reached - 1] ?? motion.cell, path: [], startedAt: time };
          }
          session.state = "explanation";
          break;
        }
        case "choose":
          requireState("playing");
          if (proposal?.family !== "sign" || (payload !== "exit" && payload !== "enter")) throw new PlaygroundError("INVALID_INPUT");
          if (payload === proposal.goal) {
            session.feedback = `${getScene(session.clues).actor}${proposal.goal === "exit" ? "走出去了。" : "走进去了。"}`;
            session.state = "completed";
          } else session.feedback = "小兔子走到了另一个方向。再比较一下两个牌子吧。";
          break;
        case "give":
          requireState("playing");
          if (proposal?.family !== "share" || typeof payload !== "number" || !Number.isInteger(payload) || payload < 0 || payload >= session.counts.length) throw new PlaygroundError("INVALID_INPUT");
          if (session.history.length < proposal.total) {
            session.counts[payload]++;
            session.history.push(payload);
            session.feedback = undefined;
          } else session.feedback = "已经分完了，可以撤销上一步。";
          break;
        case "undo": {
          requireState("playing");
          if (proposal?.family === "activity") {
            if (proposal.activity.kind === "sequence") session.history.pop();
            else if (proposal.activity.kind === "match") session.matches.pop();
            else session.world = session.worldHistory.pop() ?? session.world;
            session.feedback = undefined;
            break;
          }
          if (proposal?.family !== "share") throw new PlaygroundError("INVALID_INPUT");
          const guest = session.history.pop();
          if (guest !== undefined) session.counts[guest]--;
          session.feedback = undefined;
          break;
        }
        case "step": {
          requireState("playing");
          if (proposal?.family !== "activity" || proposal.activity.kind !== "sequence" || typeof payload !== "number" ||
            !Number.isInteger(payload) || payload < 0 || payload >= proposal.activity.steps.length || session.history.includes(payload)) {
            throw new PlaygroundError("INVALID_INPUT");
          }
          const activity = proposal.activity;
          const missing = missingPrerequisites(activity, session.history, payload);
          if (missing.length) session.feedback = `这一步还不能做。先完成：${missing.map(index => activity.steps[index]).join("、")}。`;
          else {
            session.history.push(payload);
            session.feedback = `已完成「${proposal.activity.steps[payload]}」。`;
            if (session.history.length === proposal.activity.steps.length) {
              session.state = "completed";
              session.feedback = "所有步骤都完成了，每步也满足了前置条件。";
            }
          }
          break;
        }
        case "pair": {
          requireState("playing");
          if (proposal?.family !== "activity" || proposal.activity.kind !== "match" || !payload || typeof payload !== "object") {
            throw new PlaygroundError("INVALID_INPUT");
          }
          const { item, target } = payload as { item: number; target: number };
          const { items, targets } = proposal.activity;
          if (!Number.isInteger(item) || !Number.isInteger(target) || !items[item] || !targets[target] ||
            session.matches.some(pair => pair.item === item || pair.target === target)) throw new PlaygroundError("INVALID_INPUT");
          if (items[item].trait !== targets[target].trait) session.feedback = "这两个线索不一样，再比一比。";
          else {
            session.matches.push({ item, target });
            session.feedback = "这两个线索匹配。";
            if (session.matches.length === items.length) {
              session.state = "completed";
              session.feedback = "每件物品都送到了线索匹配的位置。";
            }
          }
          break;
        }
        case "world_action": {
          requireState("playing");
          if (proposal?.family !== "activity" || proposal.activity.kind !== "world" || !session.world || typeof payload !== "number" ||
            !Number.isInteger(payload) || payload < 0 || payload >= proposal.activity.actions.length) throw new PlaygroundError("INVALID_INPUT");
          const level = sceneFor(session, sceneId);
          const motion = motionView(level.motion, now());
          if (expectedMoveSeq !== motion.seq) throw new PlaygroundError("MOVE_CHANGED", 409);
          const stationId = level.map.actionBindings.find(binding => binding.actionIndex === payload)?.stationId;
          const station = level.map.stations.find(item => item.id === stationId);
          if (motion.remainingMs || !station?.use.some(cell => sameCell(cell, motion.cell))) {
            throw new PlaygroundError("MOVE_CLOSER", 409);
          }
          const next = advanceWorld(proposal.activity, session.world, payload);
          if ("error" in next) {
            session.feedback = {
              evidence: "还缺少一条观察证据，先看看能检查什么。",
              condition: "当前条件还不满足。这次行动没有改变局面。",
              capacity: "这一步会用掉太多资源或超出容量，局面没变。",
              invariant: "这一步会违反一直要遵守的规则，局面没变。",
              unchanged: "这条线索已经看过了，可以试试别的行动。",
            }[next.error];
          } else {
            session.worldHistory.push(session.world);
            session.world = next.state;
            session.feedback = `已执行「${proposal.activity.actions[payload].label}」，看看现在的状态。`;
            if (worldDone(proposal.activity, next.state)) {
              session.state = "completed";
              session.feedback = "达成目标了，整个过程也满足了规则。";
            }
          }
          break;
        }
        case "check":
          requireState("playing");
          if (proposal?.family !== "share") throw new PlaygroundError("INVALID_INPUT");
          if (session.counts.some(count => count !== session.counts[0])) session.feedback = "每位伙伴拿到的还不一样。";
          else if (proposal.total - session.history.length !== proposal.reserve) session.feedback = "分得一样多了，再看看还需要留下多少。";
          else {
            session.feedback = "每位伙伴一样多，留下的数量也对了。";
            session.state = "completed";
          }
          break;
        default: throw new PlaygroundError("INVALID_INPUT");
      }
      session.actions.set(actionId, fingerprint);
      session.revision++;
      return snapshot(session);
    },
  };
}
