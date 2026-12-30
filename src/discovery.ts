import { readClues } from "./rules.ts";
import type { Clues, Scene } from "./rules.ts";
import { readActivity } from "./activities.ts";

export type DiscoveryInput = { idea: string; detail?: string; previous?: Clues[] };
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
  if (!shortText(draft.question, 42, true) || !Array.isArray(draft.options) || draft.options.length > 3) return null;
  const options: Clues[] = [];
  for (const raw of draft.options) {
    if (!raw || typeof raw !== "object") return null;
    const option = raw as { intent?: unknown; scene?: Partial<Scene>; activity?: { kind?: unknown } };
    const scene = option.scene;
    if (!scene || !shortText(scene.place, 10) || !shortText(scene.actor, 10) || !shortText(scene.item, 10)) return null;
    const cleanScene = { place: scene.place, actor: scene.actor, item: scene.item };
    const clues = readClues(raw);
    if (clues) {
      options.push({ ...clues, scene: cleanScene });
    } else {
      const activity = readActivity(option.intent === "activity" ? option.activity?.kind : option.intent, option.activity, shortText);
      if (!activity) return null;
      options.push({ intent: "activity", activity, scene: cleanScene });
    }
  }
  const signatures = options.map(ruleSignature);
  if (new Set(signatures).size !== signatures.length) return null;
  if (signatures.length && input.previous && signatures.every(signature => input.previous?.map(ruleSignature).includes(signature))) return null;
  return { question: draft.question, options };
}

function ruleSignature(option: Clues) {
  if (option.intent !== "activity") return `${option.intent}:${option.group}:${option.reserve}`;
  const activity = option.activity;
  if (activity.kind === "world") {
    const { facts, actions, invariants, goals } = activity;
    return JSON.stringify(["world", facts.map(({ start, max, hidden }) => [start, max, hidden]),
      actions.map(({ when, effects, reveal }) => ({ when, effects, reveal })), invariants, goals]);
  }
  if (activity.kind === "sequence") {
    const incoming = activity.steps.map((_, index) => activity.dependencies.filter(edge => edge.after === index).length).sort();
    const outgoing = activity.steps.map((_, index) => activity.dependencies.filter(edge => edge.before === index).length).sort();
    return `sequence:${incoming.join()}:${outgoing.join()}`;
  }
  const sizes = [...new Set(activity.items.map(item => item.trait))].map(trait => activity.items.filter(item => item.trait === trait).length).sort();
  return `match:${sizes.join()}`;
}

export function fixtureDiscovery(input: DiscoveryInput): Discovery {
  const idea = input.idea + (input.detail ?? "");
  const topic = /温室|幼苗|种植|浇水/.test(idea) ? "garden" : /工坊|维修间|车间/.test(idea) ? "workshop" :
    /飞船|太空|宇宙|机器人/.test(idea) ? "space" :
    /店|买|卖/.test(idea) ? "shop" : "park";
  const scene = topic === "garden" ? { place: "温室", actor: "育苗伙伴", item: "小幼苗" } :
    topic === "workshop" ? { place: "维修工坊", actor: "修理师", item: "可充电电池" } :
    topic === "space" ? { place: "太空站", actor: "机器伙伴", item: "能量电池" } :
    topic === "shop" ? { place: "宠物店", actor: "小帮手", item: "玩具" } :
    { place: "小岛营地", actor: "探险队员", item: "贴纸" };
  const alternate = input.previous?.some(option => option.intent === "activity" &&
    option.activity.kind === "sequence" && option.activity.steps.length === 3);
  const actions = topic === "space" ? ["检查电源", "更换电池", "测试照明", "整理工具"] :
    topic === "shop" ? ["清点物品", "摆放物品", "检查货架", "布置柜台"] :
    ["检查营地", "搭好帐篷", "验收营地", "整理工具"];
  const pairs = topic === "space" ? ["照明电池", "通信电池", "灯具接口", "天线接口"] :
    topic === "shop" ? ["猫玩具", "狗玩具", "猫用品货架", "狗用品货架"] :
    ["圆形贴纸", "方形贴纸", "圆形标记区", "方形标记区"];
  const traits = topic === "space" ? ["照明", "通信"] : topic === "shop" ? ["猫用", "狗用"] : ["圆形", "方形"];
  if (topic === "garden" && !input.previous?.some(option => option.intent === "activity" && option.activity.kind === "world")) {
    return { question: "你想在温室试试怎样照料幼苗吗？", options: [{
      intent: "activity", scene, activity: {
        kind: "world", title: "检查土壤并照料幼苗",
        facts: [{ label: "剩余水量", start: 2, max: 2 }, { label: "当前土壤湿度", start: 0, max: 1 },
          { label: "已观察幼苗", start: 0, max: 1 }, { label: "初始土壤读数", start: 0, max: 1, hidden: true }],
        actions: [
          { label: "检查土壤", when: [], effects: [], reveal: [3] },
          { label: "给花盆浇水", when: [{ fact: 3, op: "eq", value: 0 }],
            effects: [{ fact: 0, delta: -1 }, { fact: 1, delta: 1 }], reveal: [] },
          { label: "观察幼苗", when: [{ fact: 1, op: "eq", value: 1 }], effects: [{ fact: 2, delta: 1 }], reveal: [] },
        ],
        invariants: [{ terms: [{ fact: 0, weight: 1 }, { fact: 1, weight: 1 }], op: "eq", value: 2 }],
        goals: [[{ terms: [{ fact: 2, weight: 1 }], op: "eq", value: 1 }]],
      },
    }] };
  }
  if ((topic === "space" || topic === "workshop") && /预算|证据|模拟|状态/.test(idea) &&
    !input.previous?.some(option => option.intent === "activity" && option.activity.kind === "world")) {
    return { question: "你想看看维修时每一步会改变什么吗？", options: [{
      intent: "activity", scene, activity: {
        kind: "world", title: "检查并恢复照明",
        facts: [{ label: "库存电池", start: 1, max: 1 }, { label: "已装电池", start: 0, max: 1 },
          { label: "可用工时", start: 2, max: 2 }, { label: "灯光", start: 0, max: 1 }, { label: "旧电池读数", start: 0, max: 1, hidden: true }],
        actions: [
          { label: "检查旧电池", when: [], effects: [], reveal: [4] },
          { label: "装上备用电池", when: [{ fact: 4, op: "eq", value: 0 }],
            effects: [{ fact: 0, delta: -1 }, { fact: 1, delta: 1 }, { fact: 2, delta: -1 }], reveal: [] },
          { label: "点亮照明灯", when: [{ fact: 1, op: "eq", value: 1 }],
            effects: [{ fact: 3, delta: 1 }, { fact: 2, delta: -1 }], reveal: [] },
        ],
        invariants: [{ terms: [{ fact: 0, weight: 1 }, { fact: 1, weight: 1 }], op: "eq", value: 1 }],
        goals: [[{ terms: [{ fact: 3, weight: 1 }], op: "eq", value: 1 }]],
      },
    }] };
  }
  return {
    question: input.previous ? "要不要试试另一种做法？" : `在${scene.place}，你想先做哪件事？`,
    options: [
      { intent: "activity", scene, activity: { kind: "sequence", title: "安排先后步骤", steps: actions.slice(0, alternate ? 4 : 3),
        dependencies: [{ before: 0, after: 1 }, { before: 1, after: 2 }] } },
      { intent: "activity", scene, activity: { kind: "match", title: "按线索送对物品",
        items: [{ label: pairs[0], trait: traits[0] }, { label: pairs[1], trait: traits[1] }],
        targets: [{ label: pairs[3], trait: traits[1] }, { label: pairs[2], trait: traits[0] }] } },
    ],
  };
}
