import type { Activity } from "./activities.ts";

export type Scene = { place: string; actor: string; item: string };
export type BasicClues = { intent: "enter" | "exit" | "share"; group: number; reserve: number; scene?: Scene };
export type Clues = BasicClues | { intent: "activity"; activity: Activity; scene: Scene };

export type Proposal =
  | { family: "sign"; goal: "enter" | "exit"; layout: "exit-left" | "exit-right" }
  | { family: "share"; guests: number; total: number; reserve: number }
  | { family: "activity"; activity: Activity };

export function readClues(value: unknown): BasicClues | null {
  if (!value || typeof value !== "object") return null;
  const { intent, group, reserve } = value as Partial<BasicClues>;
  if (intent === "enter" || intent === "exit") return { intent, group: 2, reserve: 0 };
  if (intent === "share" && (group === 2 || group === 3 || group === 4) && (reserve === 0 || reserve === 1)) {
    return { intent, group, reserve };
  }
  return null;
}

export function compose(clues: Clues): Proposal {
  if (clues.intent === "activity") return { family: "activity", activity: clues.activity };
  if (clues.intent !== "share") return { family: "sign", goal: clues.intent, layout: "exit-left" };
  return { family: "share", guests: clues.group, total: clues.group * 2 + clues.reserve, reserve: clues.reserve };
}

export function validate(clues: Clues, value: unknown): Proposal | null {
  if (!value || typeof value !== "object") return null;
  const proposal = value as Proposal;
  if (clues.intent === "activity") return proposal.family === "activity" ? compose(clues) : null;
  if (proposal.family === "sign" && clues.intent !== "share" && proposal.goal === clues.intent &&
    (proposal.layout === "exit-left" || proposal.layout === "exit-right")) {
    return { family: "sign", goal: proposal.goal, layout: proposal.layout };
  }
  if (proposal.family === "share" && clues.intent === "share" && proposal.guests === clues.group &&
    proposal.reserve === clues.reserve && Number.isSafeInteger(proposal.total) &&
    proposal.total >= clues.group + clues.reserve && proposal.total <= clues.group * 4 + clues.reserve &&
    (proposal.total - clues.reserve) % clues.group === 0) {
    return { family: "share", guests: proposal.guests, reserve: proposal.reserve, total: proposal.total };
  }
  return null;
}

export function getScene(clues: Clues | undefined): Scene {
  return clues?.scene ?? { place: "动物园", actor: "小兔子", item: "胡萝卜" };
}

export function directionText(clues: Clues) {
  const { place, actor, item } = getScene(clues);
  if (clues.intent === "activity") {
    const activity = clues.activity;
    const scope = activity.kind === "sequence" ? `${activity.steps.length} 个步骤` :
      activity.kind === "match" ? `${activity.items.length} 件物品` : "观察与行动";
    return `在${place}${activity.title}（${scope}）`;
  }
  if (clues.intent === "share") {
    return `在${place}给${clues.group}个${actor}平分${item}${clues.reserve ? "，给后来的一位留一份" : ""}`;
  }
  return `帮${actor}${clues.intent === "exit" ? "走出" : "进入"}${place}`;
}

export function intentText(clues: Clues) {
  if (clues.scene) return `你想${directionText(clues)}，对吗？`;
  if (clues.intent === "share") {
    return `你想让 ${clues.group} 只小兔子分得一样多${clues.reserve ? "，还要留 1 根给晚到的小兔子" : ""}。对吗？`;
  }
  return clues.intent === "exit" ? "你想帮小兔子走出动物园，对吗？" : "你想帮小兔子进入动物园，对吗？";
}

export function goalText(proposal: Proposal, clues?: Clues) {
  if (proposal.family === "activity") return `在${getScene(clues).place}${proposal.activity.title}。${proposal.activity.kind === "sequence"
    ? "按规则完成所有步骤。" : proposal.activity.kind === "match" ? "按线索把物品送到合适的位置。" : "看清当前状态，再决定下一步。"}`;
  if (clues?.scene) {
    const { place, actor, item } = clues.scene;
    if (proposal.family === "sign") return `帮${actor}找到能${proposal.goal === "exit" ? "走出" : "进入"}${place}的门。`;
    return `在${place}，把 ${proposal.total} 份${item}分给 ${proposal.guests} 个${actor}，每个一样多。${proposal.reserve ? "留 1 份给后来的一位。" : "全部分完。"}`;
  }
  if (proposal.family === "sign") return proposal.goal === "exit" ? "帮小兔子找到能走出去的门。" : "帮小兔子找到能走进去的门。";
  return `把 ${proposal.total} 根胡萝卜分给 ${proposal.guests} 只小兔子，每只一样多。${proposal.reserve ? "留 1 根给晚到的小兔子。" : "把胡萝卜分完。"}`;
}
