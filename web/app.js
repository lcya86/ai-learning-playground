const title = document.querySelector("#title");
const message = document.querySelector("#message");
const controls = document.querySelector("#controls");
const stopButton = document.querySelector("#stop");
const mode = document.querySelector("#mode");

let session;
let interaction = 0;
let busy = false;
let pollTimer;
let draftIdea = "";
let draftDetail = "";
let pickedItem;

async function request(path, body) {
  const response = await fetch(path, body === undefined ? {} : {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
    keepalive: path.endsWith("/stop"),
  });
  const data = await response.json();
  if (!response.ok) throw Error(data.code);
  return data;
}

function make(tag, options = {}) {
  const node = document.createElement(tag);
  if (options.text) node.textContent = options.text;
  if (options.className) node.className = options.className;
  return node;
}

function button(parent, text, onClick, { className = "", icon = "", disabled = false } = {}) {
  const node = make("button", { text: icon ? "" : text, className });
  node.type = "button";
  node.disabled = disabled || busy;
  if (icon) {
    const glyph = make("span", { text: icon, className: "icon" });
    glyph.setAttribute("aria-hidden", "true");
    node.append(glyph, make("span", { text }));
  }
  node.addEventListener("click", onClick);
  parent.append(node);
  return node;
}

function group(className = "row") {
  const row = make("div", { className });
  controls.append(row);
  return row;
}

function silence() {
  window.speechSynthesis?.cancel();
}

function listen(text) {
  silence();
  const voice = window.speechSynthesis?.getVoices().find(item => item.localService && /^zh\b/i.test(item.lang));
  if (!voice) {
    message.textContent = "这台设备没有可用的本地中文语音。可以看图继续，或先退出。";
    return;
  }
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.voice = voice;
  utterance.lang = voice.lang;
  utterance.rate = 0.88;
  window.speechSynthesis.speak(utterance);
}

function accept(next, marker) {
  if (marker !== interaction || !session || session.id !== next.id || next.revision < session.revision) return;
  session = next;
  render();
  if (next.state === "generating" || next.state === "exploring") {
    clearTimeout(pollTimer);
    pollTimer = setTimeout(() => poll(marker, next.id), 300);
  }
}

async function poll(marker, id) {
  try { accept(await request(`/v1/sessions/${id}`), marker); }
  catch {
    if (marker === interaction) {
      render();
      message.textContent = "连接暂时中断。你可以再试，也可以退出。";
      button(group(), "再检查一次", () => poll(marker, id));
    }
  }
}

async function move(type, payload) {
  if (busy || !session || session.state === "ended") return;
  silence();
  clearTimeout(pollTimer);
  const marker = ++interaction;
  const { id, revision } = session;
  busy = true;
  for (const control of controls.querySelectorAll("button")) control.disabled = true;
  try {
    const next = await request(`/v1/sessions/${id}/actions`, { actionId: crypto.randomUUID(), revision, type, payload });
    if (marker !== interaction) return;
    busy = false;
    if (type === "change") { draftIdea = ""; draftDetail = ""; }
    accept(next, marker);
  } catch (error) {
    if (marker !== interaction) return;
    busy = false;
    if (error.message === "STATE_CHANGED") {
      await poll(marker, id);
      if (type === "change" && marker === interaction && session.state !== "ended") await move("change");
      return;
    }
    render();
    message.textContent = error.message === "INVALID_IDEA"
      ? "请用一句简短的虚构想法，不要写联系方式或其他个人信息。"
      : "刚才没能完成这一步。可以再试，也可以退出。";
  }
}

async function start() {
  const marker = ++interaction;
  draftIdea = "";
  draftDetail = "";
  pickedItem = undefined;
  try {
    const snapshot = await request("/v1/sessions", {});
    if (marker !== interaction) return;
    session = snapshot;
    mode.textContent = snapshot.mode === "live" ? "Pi · 在线模型演示" : "Pi · 离线模拟模型";
    render();
  } catch {
    if (marker !== interaction) return;
    title.textContent = "游乐场暂时没打开";
    controls.replaceChildren();
    button(group(), "再试一次", start, { className: "primary" });
  }
}

function stop() {
  if (!session || session.state === "ended") return;
  const id = session.id;
  ++interaction;
  busy = false;
  draftIdea = "";
  draftDetail = "";
  pickedItem = undefined;
  silence();
  clearTimeout(pollTimer);
  session = { id, state: "ended" };
  render();
  request(`/v1/sessions/${id}/stop`, {}).catch(() => {});
}

const choices = { enter: "入口", exit: "出口" };

function renderAsking() {
  title.textContent = "今天你想做什么？";
  message.textContent = "说一个想探索的故事或地方，我们从你的想法出发。";
  const label = make("label", { text: "输入一个虚构想法（成人演示）", className: "caption" });
  label.htmlFor = "idea";
  const input = make("input", { className: "idea-input" });
  input.id = "idea";
  input.maxLength = 72;
  input.placeholder = "例如：我想帮宇航员修好太空站";
  input.value = draftIdea;
  input.addEventListener("input", () => { draftIdea = input.value; });
  input.addEventListener("keydown", event => {
    if (event.key === "Enter" && !event.isComposing) move("explore", draftIdea);
  });
  controls.append(label, input);
  const row = group();
  button(row, "从这个想法开始", () => move("explore", draftIdea), { className: "primary" });
  button(row, "还没想好，给我点灵感", () => move("explore", ""));
  button(row, "听一听", () => listen("今天你想做什么？如果还没想好，也可以请我给你一点灵感。"));
}

function renderDirections() {
  const directions = session.directions;
  title.textContent = directions.question;
  message.textContent = directions.options.length
    ? "选一件想试的事，也可以补充你的想法。"
    : "这次我没找到合适的玩法。可以说说你想先处理哪件事。";
  const row = group("options");
  directions.options.forEach((option, index) => {
    button(row, option, () => move("pick", index), { className: "option", icon: index === 0 ? "✦" : "✧" });
  });
  const actions = group();
  if (directions.options.length) button(actions, "都不是，再想一组", () => move("another"));
  button(actions, "我想说个新想法", () => move("change"));
  button(actions, "听问题和选项", () => listen(`${directions.question}${directions.options.join("。")}。`));
  const input = make("input", { className: "idea-input" });
  input.id = "detail";
  input.setAttribute("aria-label", "补充一个虚构线索");
  input.placeholder = "可以补充一句，例如：是灯不亮了";
  input.value = draftDetail;
  input.maxLength = 72;
  input.addEventListener("input", () => { draftDetail = input.value; });
  const clarify = () => {
    if (!draftDetail.trim()) { input.focus(); return; }
    move("clarify", draftDetail);
  };
  input.addEventListener("keydown", event => {
    if (event.key === "Enter" && !event.isComposing) clarify();
  });
  controls.append(input);
  button(group(), "用这个线索再想想", clarify);
}

function renderActivity(task) {
  const activity = task.activity;
  title.textContent = activity.title;
  if (activity.kind === "world") {
    const { facts, actions, invariants, goals } = activity.view;
    const resources = group("state-grid");
    for (const fact of facts) {
      const card = make("div", { className: "state-card" });
      card.append(make("span", { text: fact.label, className: "caption" }),
        make("strong", { text: fact.value === null ? "还没观察" : `${fact.value} / ${fact.max}` }));
      resources.append(card);
    }
    const rules = make("ul", { className: "task-rules" });
    rules.append(make("li", { text: `目标：${goals.join("；或者 ")}` }));
    for (const invariant of invariants) rules.append(make("li", { text: `一直要遵守：${invariant}` }));
    controls.append(rules);
    const row = group("options");
    actions.forEach((action, index) => {
      const previews = [...action.effects, ...action.observes.map(label => `可观察：${label}`)];
      button(row, [action.label, ...previews].join(" · "), () => move("world_action", index), { className: "option" });
    });
  } else if (activity.kind === "sequence") {
    const rules = make("ul", { className: "task-rules" });
    for (const { before, after } of activity.dependencies) {
      rules.append(make("li", { text: `先「${activity.steps[before]}」，才能「${activity.steps[after]}」。` }));
    }
    controls.append(rules);
    const row = group("options");
    for (let index = activity.steps.length - 1; index >= 0; index--) {
      const done = task.stepsDone.includes(index);
      button(row, `${activity.steps[index]}${done ? " · 已完成" : ""}`, () => move("step", index),
        { className: "option", disabled: done });
    }
  } else {
    controls.append(make("p", { text: "先选一个物品，再选它要去的位置。", className: "caption" }));
    const items = group("options");
    activity.items.forEach((card, item) => {
      const matched = task.matches.some(pair => pair.item === item);
      const node = button(items, `${card.label} · ${card.trait}${matched ? " · 已放好" : ""}`, () => {
        pickedItem = item;
        render();
      }, { className: pickedItem === item ? "option primary" : "option", disabled: matched });
      node.setAttribute("aria-pressed", String(pickedItem === item));
    });
    const targets = group("options");
    activity.targets.forEach((card, target) => {
      const pair = task.matches.find(match => match.target === target);
      button(targets, `${card.label} · ${card.trait}${pair ? ` · 已放${activity.items[pair.item].label}` : ""}`, () => {
        const item = pickedItem;
        pickedItem = undefined;
        move("pair", { item, target });
      }, { className: "option", disabled: pickedItem === undefined || Boolean(pair) });
    });
  }
  button(group(), "撤销一步", () => { pickedItem = undefined; move("undo"); });
}

function renderPlaying() {
  const task = session.challenge;
  title.textContent = task.family === "sign" ? "选一扇门" : `还剩 ${task.remaining} ${task.unit}${task.item}`;
  message.textContent = session.feedback || task.goal;
  if (task.family === "activity") {
    renderActivity(task);
  } else if (task.family === "sign") {
    const row = group("options");
    task.doors.forEach(door => button(row, choices[door], () => move("choose", door), { className: "option", icon: "🚪" }));
  } else {
    const row = group("options");
    task.counts.forEach((count, index) => button(row, `第 ${index + 1} 位 · ${count} ${task.unit}`, () => move("give", index), { className: "option", icon: "○", disabled: task.remaining === 0 }));
    const actions = group();
    button(actions, "检查分得对不对", () => move("check"), { className: "primary" });
    button(actions, "撤销一步", () => move("undo"));
  }
  if (session.hint) controls.append(make("p", { text: session.hint, className: "hint" }));
  const actions = group();
  button(actions, "给我一点提示", () => move("hint"));
  button(actions, "听一听", () => listen(session.hint || session.feedback || task.goal));
  button(actions, "结束本题并看讲解", () => move("explain"));
  button(actions, "换个方向", () => { pickedItem = undefined; move("change"); });
}

function render() {
  controls.replaceChildren();
  message.textContent = "";
  stopButton.disabled = !session || session.state === "ended";
  if (!session) return;
  switch (session.state) {
    case "asking": renderAsking(); break;
    case "directions": renderDirections(); break;
    case "confirming": {
      title.textContent = "我听懂了吗？";
      message.textContent = session.intent;
      const row = group();
      button(row, "对", () => move("confirm"), { className: "primary" });
      button(row, "不是，再选一次", () => move("reconsider"));
      button(row, "听一听", () => listen(session.intent));
      break;
    }
    case "exploring":
    case "generating":
      title.textContent = session.state === "exploring" ? "正在想可以做些什么…" : "正在准备一个小挑战…";
      button(group(), "不等了，换个方向", () => move("change"));
      break;
    case "explore_failed": {
      title.textContent = "还没想出合适的方向";
      const row = group();
      button(row, "再想一次", () => move("retry_explore"), { className: "primary" });
      button(row, "换个想法", () => move("change"));
      break;
    }
    case "recoverable": {
      title.textContent = "这次没找到合适的挑战";
      const row = group();
      button(row, "再试一次", () => move("retry"), { className: "primary" });
      button(row, "换个方向", () => move("change"));
      break;
    }
    case "preview": {
      title.textContent = "想不想试试？";
      message.textContent = session.challenge.goal;
      const row = group();
      button(row, "开始", () => move("start"), { className: "primary" });
      button(row, "换个方向", () => move("change"));
      button(row, "听一听", () => listen(session.challenge.goal));
      break;
    }
    case "playing": renderPlaying(); break;
    case "completed":
    case "explanation": {
      const completed = session.state === "completed";
      title.textContent = completed ? "这一题完成了" : "来看看一种做法";
      message.textContent = completed ? session.feedback : session.explanation;
      const row = group();
      button(row, "再选一件想做的事", () => move("change"), { className: "primary" });
      button(row, "听一听", () => listen(message.textContent));
      break;
    }
    case "ended":
      title.textContent = "这次体验结束了";
      button(group(), "重新开始", start, { className: "primary" });
      break;
  }
}

stopButton.addEventListener("click", stop);
window.addEventListener("pagehide", stop);
start();
