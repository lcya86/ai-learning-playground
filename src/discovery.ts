import { readClues } from "./rules.ts";
import type { Clues, Scene } from "./rules.ts";

export type DiscoveryInput = { idea: string; previous?: Clues[] };
export type Discovery = { question: string; options: Clues[] };
export type Discover = (input: DiscoveryInput, signal: AbortSignal) => Promise<unknown>;

const sensitive = /\d{5}|[@<>]|(?:1\d{10})|手机号|身份证|家庭住址|家庭地址|真实姓名|微信号|密码|自杀|伤害|裸照|毒品|枪|炸弹/;

export function readIdea(value: unknown) {
  if (typeof value !== "string") return null;
  const idea = value.trim();
  return idea.length <= 72 && !sensitive.test(idea) &&
    /^[\p{L}\p{N} ，。？！、！?：,.!'-]*$/u.test(idea) ? idea : null;
}

function shortText(value: unknown, max: number, punctuation = false): value is string {
  return typeof value === "string" && value.trim() === value && value.length > 0 && value.length <= max &&
    !sensitive.test(value) && (punctuation ? /^[\p{Script=Han}，。？！、：]+$/u : /^\p{Script=Han}+$/u).test(value);
}

export function readDiscovery(input: DiscoveryInput, value: unknown): Discovery | null {
  if (!value || typeof value !== "object") return null;
  const draft = value as { question?: unknown; options?: unknown[] };
  if (!shortText(draft.question, 42, true) || !Array.isArray(draft.options) || draft.options.length !== 2) return null;
  const options: Clues[] = [];
  for (const raw of draft.options) {
    const clues = readClues(raw);
    const scene = clues && (raw as { scene?: Partial<Scene> }).scene;
    if (!clues || !scene || !shortText(scene.place, 10) || !shortText(scene.actor, 10) || !shortText(scene.item, 10)) return null;
    options.push({ ...clues, scene: { place: scene.place, actor: scene.actor, item: scene.item } });
  }
  if (!options.some(option => option.intent === "share") || !options.some(option => option.intent !== "share")) return null;
  if (input.previous && options.every(option => input.previous?.some(previous =>
    previous.intent === option.intent && previous.group === option.group && previous.reserve === option.reserve))) return null;
  return { question: draft.question, options };
}

export function fixtureDiscovery(input: DiscoveryInput): Discovery {
  const topic = /飞船|太空|宇宙|机器人/.test(input.idea) ? "space" : /店|买|卖/.test(input.idea) ? "shop" : "park";
  const scene = topic === "space" ? { place: "太空站", actor: "机器伙伴", item: "能量电池" } :
    topic === "shop" ? { place: "宠物店", actor: "小帮手", item: "玩具" } :
    { place: "小岛营地", actor: "探险队员", item: "贴纸" };
  const previousSign = input.previous?.find(option => option.intent !== "share");
  const previousShare = input.previous?.find(option => option.intent === "share");
  return {
    question: input.previous ? "要不要试试另一种做法？" : `在${scene.place}，你想先做哪件事？`,
    options: [
      { intent: previousSign?.intent === "enter" ? "exit" : "enter", group: 2, reserve: 0, scene },
      { intent: "share", group: 3, reserve: previousShare?.reserve === 0 ? 1 : 0, scene },
    ],
  };
}
