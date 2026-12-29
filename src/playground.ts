import { createHash, randomUUID } from "node:crypto";
import { directionText, getScene, goalText, intentText, readClues, validate } from "./rules.ts";
import type { Clues, Proposal } from "./rules.ts";
import { fixtureDiscovery, readDiscovery, readIdea } from "./discovery.ts";
import type { Discover, Discovery, DiscoveryInput } from "./discovery.ts";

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

export function createPlayground(generate: Generate, timeoutMs = 8000, discover: Discover = async input => fixtureDiscovery(input)) {
  const sessions = new Map<string, Session>();

  function get(id: string) {
    const session = sessions.get(id);
    if (!session) throw new PlaygroundError("SESSION_NOT_FOUND", 404);
    session.touched = Date.now();
    return session;
  }

  function snapshot(session: Session) {
    const proposal = session.proposal;
    const scene = getScene(session.clues);
    const unit = session.clues?.scene ? "份" : "根";
    const visible = proposal && ["preview", "playing", "completed", "explanation"].includes(session.state);
    const remaining = proposal?.family === "share" ? proposal.total - session.history.length : undefined;
    const challenge = visible && proposal ? {
      family: proposal.family,
      goal: goalText(proposal, session.clues),
      actor: scene.actor,
      item: scene.item,
      unit,
      doors: proposal.family === "sign" ? (proposal.layout === "exit-left" ? ["exit", "enter"] : ["enter", "exit"]) : undefined,
      counts: proposal.family === "share" ? session.counts.slice() : undefined,
      remaining,
    } : undefined;
    let hint: string | undefined;
    if (session.state === "playing" && session.hints && proposal) {
      hint = proposal.family === "sign"
        ? (session.hints === 1 ? `${scene.actor}想往哪个方向走？仔细看看两个牌子的第一个字。` : "想想进门和走出来这两个动作，再比较牌子上的字。")
        : (session.hints === 1 ? "看看每位伙伴面前的数量，怎样让它们一样多？" : `试着轮流给每位伙伴一${unit}，再看还需要留下多少。`);
    }
    const explanation = session.state === "explanation" && proposal
      ? proposal.family === "sign"
        ? (proposal.goal === "exit" ? "「出口」表示从里面走出来的地方。" : "「入口」表示从外面走进去的地方。")
        : `先留 ${proposal.reserve} ${unit}，再平分剩下的${scene.item}，每位分到 ${(proposal.total - proposal.reserve) / proposal.guests} ${unit}。`
      : undefined;
    return {
      id: session.id, revision: session.revision, state: session.state,
      intent: session.state === "confirming" && session.clues ? intentText(session.clues) : undefined,
      directions: session.state === "directions" && session.directions
        ? { question: session.directions.question, options: session.directions.options.map(directionText) } : undefined,
      challenge, hint, explanation, feedback: visible ? session.feedback : undefined,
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
    runAsync(session, "generating", signal => generate(clues, signal), result => {
      const proposal = validate(clues, result);
      if (!proposal) return "recoverable";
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
    open() {
      for (const [id, session] of sessions) {
        if (Date.now() - session.touched > 30 * 60 * 1000) {
          reset(session, "ended");
          sessions.delete(id);
        }
      }
      if (sessions.size >= 64) throw new PlaygroundError("SESSION_LIMIT", 429);
      const session: Session = { id: randomUUID(), revision: 0, state: "asking", touched: Date.now(), actions: new Map(), counts: [], history: [], hints: 0 };
      sessions.set(session.id, session);
      return snapshot(session);
    },
    read(id: string) { return snapshot(get(id)); },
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
      const { actionId, revision, type, payload } = input as { actionId: unknown; revision: unknown; type: unknown; payload?: unknown };
      if (typeof actionId !== "string" || !/^[\w-]{1,64}$/.test(actionId) || !Number.isSafeInteger(revision) || typeof type !== "string") {
        throw new PlaygroundError("INVALID_INPUT");
      }
      const fingerprint = createHash("sha256").update(JSON.stringify([revision, type, payload])).digest("base64url");
      const previous = session.actions.get(actionId);
      if (previous !== undefined) {
        if (previous !== fingerprint) throw new PlaygroundError("ACTION_REUSED", 409);
        return snapshot(session);
      }
      if (session.revision !== revision) throw new PlaygroundError("STATE_CHANGED", 409);
      if (session.actions.size >= 256) throw new PlaygroundError("ACTION_LIMIT", 429);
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
          explore(session, { idea: session.exploration?.idea ?? "", previous: session.directions?.options });
          break;
        case "retry_explore":
          requireState("explore_failed");
          if (!session.exploration) throw new PlaygroundError("INVALID_STATE", 409);
          explore(session, session.exploration);
          break;
        case "pick":
          requireState("directions");
          if ((payload !== 0 && payload !== 1) || !session.directions?.options[payload]) throw new PlaygroundError("INVALID_INPUT");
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
        case "start": requireState("preview"); session.state = "playing"; break;
        case "hint": requireState("playing"); session.hints = Math.min(2, session.hints + 1); break;
        case "explain": requireState("playing"); session.state = "explanation"; break;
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
          if (proposal?.family !== "share") throw new PlaygroundError("INVALID_INPUT");
          const guest = session.history.pop();
          if (guest !== undefined) session.counts[guest]--;
          session.feedback = undefined;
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
