// A small authored map. Coordinates are contact points, not the centre of a prop.
export const places = {
  path: [160, 106],
  home: [115, 112],
  grove: [81, 110],
  pool: [132, 123],
  rock: [179, 119],
  nest: [187, 105],
  bell: [219, 107],
  pier: [240, 106],
  dock: [277, 121],
  mail: [300, 132],
  garden: [150, 92],
} as const;
export type Place = keyof typeof places;
const links: [Place, Place][] = [
  ["path", "home"],
  ["home", "grove"],
  ["home", "pool"],
  ["pool", "path"],
  ["path", "rock"],
  ["path", "garden"],
  ["path", "nest"],
  ["nest", "bell"],
  ["bell", "pier"],
  ["pier", "dock"],
  ["dock", "mail"],
];
export function pathTo(from: Place, to: Place, bridge = false): Place[] {
  const openLinks = bridge ? [...links, ["pool", "rock"] as [Place, Place]] : links;
  const open = [[from]];
  const visited = new Set([from]);
  for (const path of open) {
    const last = path.at(-1)!;
    if (last === to) return path.slice(1);
    for (const [a, b] of openLinks) {
      const next = a === last ? b : b === last ? a : null;
      if (next && !visited.has(next)) {
        visited.add(next);
        open.push([...path, next]);
      }
    }
  }
  throw Error("Unreachable landmark");
}

export interface World {
  at: Place;
  lamp: "home" | "hand" | "dock";
  signal: null | "lamp" | "bell" | "mirror";
  flower: boolean;
  awake: boolean;
  curtain: boolean;
  seen: boolean;
  mirror: "pool" | "bag" | "rock";
  grass: number;
  rope: number;
  letters: string[];
  crop: "empty" | "seed" | "bloom";
  visited: Place[];
  wood: number;
  bridge: boolean;
  lighthouse: boolean;
}
export function newWorld(): World {
  return {
    at: "path",
    lamp: "home",
    signal: null,
    flower: false,
    awake: false,
    curtain: false,
    seen: false,
    mirror: "pool",
    grass: 0,
    rope: 0,
    letters: [],
    crop: "empty",
    visited: ["path"],
    wood: 0,
    bridge: false,
    lighthouse: false,
  };
}
export const bright = (w: World) => w.lamp === "home" || w.flower;
type Action = {
  id: string;
  label: string;
  at: Place;
  result: string;
  changes: Partial<World>;
  caution?: string;
};

// Only this list defines legal effects. Pi and the client can refer to identifiers only.
export function actions(w: World) {
  const list: Action[] = [];
  function add(id: string, label: string, at: Place, result: string, changes: Partial<World>, caution?: string) {
    list.push({ id, label, at, result, changes, caution });
  }
  if (!w.signal) {
    if (w.lamp === "home")
      add(
        "takeLamp",
        "提起窗灯",
        "home",
        "我提起窗灯了。",
        { lamp: "hand" },
        w.flower ? undefined : "这是家里唯一的灯。拿走以后，窗子就黑了。"
      );
    if (w.lamp === "hand") add("placeLamp", "把灯放到码头", "dock", "灯放在码头了。", { lamp: "dock" });
    if (w.lamp === "dock")
      add("flash", "朝小船闪两下灯", "dock", "小船回闪两下，还送来了邮筒浮标！", { signal: "lamp" });
    add(
      "ring",
      "敲两下雾钟",
      "bell",
      w.curtain ? "小船回闪了！草帘挡住了钟声。" : "小船回闪了！钟声也惊醒了雏鸟。",
      { signal: "bell", awake: !w.curtain },
      w.curtain ? undefined : "声音能传到海上，也会惊醒旁边的雏鸟。"
    );
    if (w.seen && w.mirror === "pool")
      add("takeMirror", "拾起旧镜片", "pool", "我把镜片放进了背包。", { mirror: "bag" });
    if (w.mirror === "bag" && bright(w))
      add("reflect", "在石台反射窗光", "rock", "我转了两下镜片。小船回闪，还放下了邮筒浮标！", {
        mirror: "rock",
        signal: "mirror",
      });
  }
  if (w.lamp === "dock") add("lift", "从码头提起灯", "dock", "我拿回码头的灯了。", { lamp: "hand" });
  if (w.lamp === "hand") add("return", "把灯放回家", "home", "小窗又亮起来了。", { lamp: "home" });
  if (!w.flower) add("flower", "移夜光花到窗边", "home", "夜光花照亮了小窗。", { flower: true });
  if (w.awake) add("soothe", "陪小鸟安静待一会儿", "nest", "它把头藏进翅膀，睡着了。", { awake: false });
  if (!w.curtain) {
    if (w.grass + 2 * w.rope < 4) add("gather", "收集长草", "grove", "捡到了四束长草。", { grass: 4 });
    if (w.grass >= 2 && !w.rope)
      add("weave", "在木屋编草绳", "home", "用两束草编好了一根绳。", { grass: w.grass - 2, rope: 1 });
    if (w.grass >= 2 && w.rope)
      add("shade", "给鸟窝挂草帘", "nest", "绳子和长草做成了帘子，窝里很安静。", {
        grass: w.grass - 2,
        rope: 0,
        curtain: true,
        awake: false,
      });
  }
  if (w.signal) {
    for (const [id, subject] of [
      ["bird", "鸟窝"],
      ["pine", "松枝"],
      ["petal", "夜光花"],
    ]) {
      if (w.letters.includes(subject) || (id === "petal" && w.crop !== "bloom")) continue;
      const letters = [...w.letters, subject];
      add(
        id,
        "寄一幅" + subject + "的画",
        "mail",
        "寄出了" +
          subject +
          "的画。" +
          (letters.length === 1
            ? "船上捎来了一包花种！"
            : letters.length === 3
            ? "船靠岸了！他们认出了画里的小岛。"
            : "海上传来了一声汽笛。"),
        { letters }
      );
    }
    if (w.letters.length && w.crop === "empty")
      add("sow", "在温室播种", "garden", "我把回信里的花种种下了。", { crop: "seed" });
    if (w.crop === "seed") add("water", "给花苗浇水", "garden", "小小的夜光花开了！", { crop: "bloom" });
  }
  if (!w.seen) add("inspect", "去潮池看看", "pool", "水里有一块旧镜片！石台上能同时看见窗户和船。", { seen: true });
  if (w.wood < 4) add("gatherWood", "在松林捡枯枝", "grove", "我捡到了四根枯枝。", { wood: w.wood + 4 });
  if (!w.bridge && w.wood >= 2)
    add("buildBridge", "在潮池边搭一座小桥", "pool", "小桥搭好了。从潮池到石台近了一大步。", {
      wood: w.wood - 2,
      bridge: true,
    });
  if (!w.lighthouse && w.wood >= 4)
    add("buildLighthouse", "在石台立起灯塔", "rock", "灯塔立起来了。夜里，一束光越过海面。", {
      wood: w.wood - 4,
      lighthouse: true,
    });
  for (const [at, label] of Object.entries(landmarks) as [Place, string][]) {
    if (at === "pool" && !w.seen) continue;
    if (at !== w.at) add("go_" + at, "去" + label + "看看", at, "我到" + label + "了。", {});
  }
  return list;
}
export function apply(w: World, id: string) {
  const action = actions(w).find((a) => a.id === id);
  if (!action) throw Error("Illegal island action");
  const visited = w.visited.includes(action.at) ? w.visited : [...w.visited, action.at];
  return { ...w, ...action.changes, at: action.at, visited };
}

const landmarks = {
  home: "木屋",
  grove: "松林",
  pool: "潮池",
  rock: "石台",
  nest: "鸟窝",
  bell: "雾钟",
  dock: "码头",
  garden: "温室",
};

function visitGoal(place: keyof typeof landmarks) {
  const name = landmarks[place];
  return {
    name: "带客人参观" + name,
    text: "小船靠岸了。我想带新朋友去" + name + "看看。",
    match: new RegExp(name),
    done: (w: World) => w.visited.includes(place),
    useful: [place === "pool" ? "inspect" : "go_" + place],
  };
}

const goals = {
  greet: {
    name: "海上的问候",
    text: "小船又朝我闪了两下灯。我也想和它打个招呼。",
    match: /船|海上/,
    done: (w: World) => !!w.signal,
    useful: ["inspect", "takeMirror", "reflect", "takeLamp", "placeLamp", "flash", "ring", "return", "flower", "lift"],
  },
  light: {
    name: "回家的光",
    text: "从海边回头看，小屋黑漆漆的。我想让窗边重新亮起来。",
    match: /灯|窗|亮|光/,
    done: bright,
    useful: ["flower", "lift", "return"],
  },
  sleep: {
    name: "安静的鸟窝",
    text: "钟声惊醒了雏鸟。我想让它安心睡一觉。",
    match: /鸟|睡/,
    done: (w: World) => !w.awake,
    useful: ["soothe", "gather", "weave", "shade"],
  },
  letter: {
    name: "第一封信",
    text: "船上送来了邮筒。我想寄一幅岛上的画。",
    match: /寄|画|信/,
    done: (w: World) => w.letters.length > 0,
    useful: ["bird", "pine", "petal"],
  },
  bloom: {
    name: "来自远方的种子",
    text: "我想看看船上捎来的种子会开出什么花。",
    match: /花|种|芽/,
    done: (w: World) => w.crop === "bloom",
    useful: ["sow", "water"],
  },
  protect: {
    name: "给鸟窝遮风",
    text: "我想给树下的小鸟挂一扇挡风的草帘。",
    match: /鸟|草帘/,
    done: (w: World) => w.curtain,
    useful: ["gather", "weave", "shade"],
  },
  welcome: {
    name: "等船靠岸",
    text: "我想把岛上三样东西都画给船员看，邀请他们靠岸。",
    match: /船|寄|画|靠岸/,
    done: (w: World) => w.letters.length === 3,
    useful: ["bird", "pine", "petal"],
  },
};
type Visit = `visit_${keyof typeof landmarks}`;
export type Goal = keyof typeof goals | Visit;
function goalSpec(goal: Goal) {
  return goal.startsWith("visit_")
    ? visitGoal(goal.slice(6) as keyof typeof landmarks)
    : goals[goal as keyof typeof goals];
}
export type Wish = { goal: Goal; text: string };
export function done(w: World, goal: Goal) {
  return goalSpec(goal).done(w);
}
export function validWish(goal: Goal, text: string) {
  return text.length <= 55 && /^[\p{Script=Han}，。！？、]+$/u.test(text) && goalSpec(goal).match.test(text);
}
export function suggestions(w: World, goal?: Goal) {
  const available = actions(w);
  const order = goal ? goalSpec(goal).useful : [];
  return available.sort((a, b) => priority(a.id) - priority(b.id)).map(({ id, label, at }) => ({ id, label, at }));
  function priority(id: string) {
    const index = order.indexOf(id);
    if (goal === "greet" && w.lamp === "hand" && id === "placeLamp") return -2;
    if (goal === "greet" && w.lamp === "dock" && id === "flash") return -2;
    return index < 0 ? 100 : index;
  }
}

// Search only the relevant action subset. World transitions are shared with live play.
export function reachable(w: World, goal: Goal, depth = 3): boolean {
  if (done(w, goal)) return true;
  if (!depth) return false;
  return actions(w).some((a) => goalSpec(goal).useful.includes(a.id) && reachable(apply(w, a.id), goal, depth - 1));
}

export function candidates(w: World, finished: Goal[]) {
  const ids: Goal[] = [];
  if (!w.signal) ids.push("greet");
  else if (!bright(w) || w.awake) ids.push("light", "sleep");
  else if (!w.letters.length) ids.push("letter");
  else {
    ids.push("bloom");
    if (w.crop === "bloom") ids.push("welcome");
    if (w.visited.includes("nest") || w.visited.includes("grove") || w.letters.length === 3) ids.push("protect");
    if (w.letters.length === 3 && !finished.some((goal) => goal.startsWith("visit_"))) {
      for (const place of Object.keys(landmarks) as (keyof typeof landmarks)[]) ids.push(`visit_${place}`);
    }
  }
  return ids
    .filter((goal) => !finished.includes(goal) && !done(w, goal) && reachable(w, goal))
    .map((goal) => ({ goal, name: goalSpec(goal).name, text: goalSpec(goal).text }));
}

export type Perception = { facts: string[]; memories: string[] };
export function perceive(w: World): string[] {
  return [
    w.signal ? "小船已收到问候，邮筒浮标在码头" : "小船朝我闪了两下灯，等我回应",
    bright(w) ? "窗边亮着" : "窗边黑了",
    w.awake ? "雏鸟被钟声惊醒" : "雏鸟睡着了",
    { home: "灯在家", hand: "手里提着灯", dock: "码头有灯" }[w.lamp],
    ...(w.curtain ? ["鸟窝有草帘"] : []),
    ...(w.flower ? ["窗边有夜光花"] : []),
    ...(w.seen ? [{ pool: "潮池有镜片", bag: "背包有镜片", rock: "石台装了镜片" }[w.mirror]] : []),
    ...(w.grass ? ["长草 × " + w.grass] : []),
    ...(w.rope ? ["草绳 × " + w.rope] : []),
    ...(w.wood ? ["木料 × " + w.wood] : []),
    ...(w.bridge ? ["潮池到石台有木桥"] : []),
    ...(w.lighthouse ? ["石台立着灯塔"] : []),
    ...(w.letters.length
      ? [
          "寄过的画：" + w.letters.join("、"),
          { empty: "收到花种", seed: "种子已种下，等着浇水", bloom: "温室开花了" }[w.crop],
        ]
      : []),
    ...(w.letters.length === 3 ? ["船已靠岸"] : []),
  ];
}

export type PlanInput = Perception & {
  command: string;
  wish?: Wish;
  options: { id: string; label: string; steps: string[] }[];
};
export type WishInput = Perception & { candidates: ReturnType<typeof candidates> };
export type IslandAgent = {
  plan: (input: PlanInput, signal: AbortSignal) => Promise<string[] | undefined>;
  wish: (input: WishInput, signal: AbortSignal) => Promise<Wish | undefined>;
};

export type MethodStatus = "candidate" | "learned" | "needsConfirm";
export type Method = {
  id: string;
  steps: string[];
  label: string;
  status: MethodStatus;
  uses: number;
  source: string;
};
export type Habit = { id: string; label: string; source: string };
export type SharedExperience = { id: string; label: string; at?: number; tick?: number };
export type LongWish = {
  id: "lighthouse" | "waterway" | "beacons";
  goal: "lighthouse" | "waterway" | "beacons";
  blocked?: boolean;
  text: string;
  state: "proposed" | "accepted" | "deferred" | "refused" | "completed";
  evidence: string[];
  evidenceKey: string;
  constraint?: string;
};

const actionNames: Record<string, string> = {
  takeLamp: "提起窗灯",
  placeLamp: "把灯放到码头",
  flash: "朝小船闪两下灯",
  ring: "敲两下雾钟",
  takeMirror: "拾起旧镜片",
  reflect: "在石台反射窗光",
  lift: "从码头提起灯",
  return: "把灯放回家",
  flower: "移夜光花到窗边",
  soothe: "陪小鸟安静待一会儿",
  gather: "收集长草",
  weave: "在木屋编草绳",
  shade: "给鸟窝挂草帘",
  bird: "寄鸟窝的画",
  pine: "寄松枝的画",
  petal: "寄夜光花的画",
  sow: "在温室播种",
  water: "给花苗浇水",
  inspect: "去潮池看看",
  gatherWood: "在松林捡枯枝",
  buildBridge: "在潮池边搭小桥",
  buildLighthouse: "在石台立起灯塔",
};
export function actionName(id: string) {
  if (id.startsWith("go_")) {
    const place = id.slice(3) as keyof typeof landmarks;
    return landmarks[place] ? "去" + landmarks[place] + "看看" : id;
  }
  return actionNames[id] ?? id;
}
export function methodId(steps: string[]) {
  return "m_" + steps.join("__");
}
export function recordMethod(methods: Method[], steps: string[], teach = false): Method[] {
  if (!steps.length || (steps.length < 2 && !teach)) return methods;
  const id = methodId(steps);
  const existing = methods.find((method) => method.id === id);
  if (existing) {
    return methods.map((method) =>
      method.id !== id
        ? method
        : teach
        ? { ...method, status: "learned", uses: method.uses + 1, source: "playerTaught" }
        : {
            ...method,
            uses: method.uses + 1,
            status: method.status === "candidate" && method.uses + 1 >= 2 ? "learned" : method.status,
          }
    );
  }
  return [
    ...methods,
    {
      id,
      steps: [...steps],
      label: steps.map(actionName).join(" → "),
      status: teach ? "learned" : "candidate",
      uses: 1,
      source: teach ? "playerTaught" : "practice",
    } satisfies Method,
  ].slice(-12);
}
export function correctLatestMethod(methods: Method[]): Method[] {
  for (let i = methods.length - 1; i >= 0; i--) {
    if (methods[i].status !== "needsConfirm")
      return methods.map((method, index) =>
        index === i ? { ...method, status: "needsConfirm", uses: 0 } : method
      );
  }
  return methods.length
    ? methods.map((method, index) =>
        index === methods.length - 1 ? { ...method, status: "needsConfirm", uses: 0 } : method
      )
    : methods;
}

export const sharedForAction: Partial<Record<string, SharedExperience>> = {
  reflect: { id: "mirror_greeting", label: "第一次用镜片和小船打招呼" },
  flash: { id: "lamp_greeting", label: "第一次用灯火和小船打招呼" },
  ring: { id: "bell_greeting", label: "第一次敲响雾钟和小船打招呼" },
  shade: { id: "nest_curtain", label: "一起给鸟窝挂上草帘" },
  sow: { id: "first_seed", label: "一起种下远方的花种" },
  water: { id: "night_flower_bloom", label: "一起种开了夜光花" },
  bird: { id: "bird_letter", label: "一起寄出鸟窝的画" },
  pine: { id: "pine_letter", label: "一起寄出松枝的画" },
  petal: { id: "petal_letter", label: "一起寄出夜光花的画" },
  flower: { id: "window_flower", label: "一起把夜光花移到窗边" },
  buildBridge: { id: "bridge_built", label: "一起搭好潮池边的小桥" },
  buildLighthouse: { id: "lighthouse_lit", label: "一起在石台立起灯塔" },
};

export const initialHabits: Habit[] = [
  { id: "window_light", label: "喜欢让窗亮着", source: "性格" },
  { id: "watch_boat", label: "傍晚去码头看船", source: "性格" },
  { id: "protect_nest", label: "先护住鸟窝", source: "性格" },
];

export const longWishId = "lighthouse" as const;
export function longWishText(shared: SharedExperience[]) {
  return shared.some((item) => item.id === "mirror_greeting")
    ? "你还记得我们第一次用镜片和小船打招呼吗？我想造一座灯塔，这样以后每一艘船都能找到我们。"
    : "你还记得我们第一次和小船打招呼吗？我想造一座灯塔，这样以后每一艘船都能找到我们。";
}
export function longWishAvailable(w: World, shared: SharedExperience[]) {
  return !!w.signal && w.letters.length >= 1 && !w.lighthouse && shared.some((item) => item.id.endsWith("_greeting"));
}
export function longWishEvidence(w: World, shared: SharedExperience[]) {
  const greeting = shared.find((item) => item.id.endsWith("_greeting"));
  const evidence: string[] = [];
  if (greeting) evidence.push("共同经历：" + greeting.label);
  if (w.letters.length) evidence.push("船上回信 " + w.letters.length + " 次");
  evidence.push(w.bridge ? "潮池到石台有小桥" : "运木料要经过石台");
  return evidence;
}
export function longWishEvidenceKey(w: World, shared: SharedExperience[]) {
  const greeting = shared.find((item) => item.id.endsWith("_greeting"));
  return [w.signal, w.letters.length, greeting?.id ?? ""].join("|");
}
export function longWishProgress(w: World) {
  return [
    { id: "wood", label: "备好四根枯枝", done: w.lighthouse || w.wood >= 4 },
    { id: "bridge", label: "搭一座小桥方便运料（可选）", done: w.bridge, optional: true },
    { id: "tower", label: "在石台立起灯塔", done: w.lighthouse },
  ];
}

// Offer multi-step plans only when every step can be replayed from the actual state.
export function optionsFor(w: World, methods: Method[] = []) {
  const options = actions(w).map(({ id, label }) => ({ id, label, steps: [id] }));
  function offer(id: string, label: string, ...steps: string[]) {
    if (steps.length < 2) return;
    let next = w;
    for (const step of steps) {
      if (!actions(next).some((a) => a.id === step)) return;
      next = apply(next, step);
    }
    options.push({ id, label, steps });
  }
  offer("lightBoat", "把灯带到码头给小船打信号", ...(w.lamp === "home" ? ["takeLamp"] : []), "placeLamp", "flash");
  offer("lightBack", "把码头的灯带回家", "lift", "return");
  if (w.seen) offer("useMirror", "用镜片反射窗光给船打招呼", "takeMirror", "reflect");
  offer("makeShade", "收集材料，编绳给鸟窝挂草帘", ...(w.grass ? [] : ["gather"]), "weave", "shade");
  offer("grow", "种下花种并浇水", "sow", "water");
  for (const method of methods) {
    if (method.status === "candidate") continue;
    let next = w;
    let legal = method.steps.length > 0 && method.steps.length <= 3;
    for (const step of method.steps) {
      if (!legal) break;
      if (!actions(next).some((a) => a.id === step)) legal = false;
      else next = apply(next, step);
    }
    if (legal) options.push({ id: "method_" + method.id, label: "按你教的：" + method.label, steps: method.steps });
  }
  return options;
}

// Pi can combine actions as well as choose one of the common shortcuts.
// Re-evaluate every precondition against a private copy before allowing the first step.
export function resolvePlan(w: World, ids: string[], command: string, methods: Method[] = []) {
  const steps: string[] = [];
  for (const id of ids) {
    const option = optionsFor(w, methods).find((o) => o.id === id);
    if (!option || steps.length + option.steps.length > 3) return null;
    for (const step of option.steps) {
      const next = apply(w, step);
      if (/别吵|别惊|不.{0,3}(吵|惊|敲钟)/.test(command) && next.awake && !w.awake) return null;
      if (/(别|不).{0,6}(灯|窗光)/.test(command) && next.lamp !== w.lamp) return null;
      if (/只(看|观察)|先看看/.test(command) && !step.startsWith("go_") && step !== "inspect") return null;
      steps.push(step);
      w = next;
    }
  }
  return steps.length ? steps : null;
}

export function offlineIntent({ command, options }: PlanInput) {
  const choose = (...ids: string[]) => ids.find((id) => options.some((o) => o.id === id)) ?? "ask";
  if (/不要|别|不想|不能|不许|先停|等等/.test(command)) return "ask";
  if (/按你教|用你教|老办法|学会的|学过的|上次那样/.test(command)) {
    const method = options.find((o) => o.id.startsWith("method_"));
    if (method) return method.id;
  }
  if (/枯枝|木料|木材|捡.*枝/.test(command)) return choose("gatherWood");
  if (/灯塔|立塔/.test(command)) return choose("buildLighthouse", "gatherWood");
  if (/桥/.test(command)) return choose("buildBridge", "gatherWood");
  if (/草帘|挡风|遮风/.test(command)) return choose("makeShade", "shade");
  if (/草绳|编绳/.test(command)) return choose("weave");
  if (/捡草|长草|采草/.test(command)) return choose("gather");
  if (/浇水|浇花/.test(command)) return choose("water", "grow");
  if (/播种|种下|种花/.test(command)) return choose("sow");
  if (/寄|画|拓印/.test(command))
    return choose(/松/.test(command) ? "pine" : /花/.test(command) ? "petal" : "bird", "bird", "pine", "petal");
  if (/看看|看一看|观察|检查|找找|去看|找一找/.test(command)) {
    if (/潮|池|水边|镜/.test(command)) return choose("inspect", "go_pool");
    for (const [word, id] of [
      ["灯", "home"],
      ["木屋", "home"],
      ["码头", "dock"],
      ["石台", "rock"],
      ["鸟", "nest"],
      ["钟", "bell"],
      ["松", "grove"],
      ["温室", "garden"],
    ])
      if (command.includes(word)) return choose("go_" + id);
  }
  if (/反射|镜片|镜子|反光/.test(command)) return choose("useMirror", "reflect", "inspect");
  if (/敲|鸣钟/.test(command)) return choose("ring");
  if (/哄|睡|安静|陪.*鸟/.test(command)) return choose("soothe");
  if (/夜光花|搬花/.test(command)) return choose("flower");
  if (/带回|拿回|送回|放回|搬回/.test(command)) return choose("lightBack", "return");
  if (/灯|照亮/.test(command)) return choose("lightBoat", "flash", "takeLamp", "flower");
  if (/潮|池/.test(command)) return choose("inspect", "go_pool");
  return "ask";
}
