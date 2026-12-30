import { mountScene } from "/scene.js";
import { createNarrator } from "/narrator.js";
import { createRecognition } from "/recognition.js";

const title = document.querySelector("#title");
const message = document.querySelector("#message");
const controls = document.querySelector("#controls");
const sceneHost = document.querySelector("#scene");
const stopButton = document.querySelector("#stop");
const mode = document.querySelector("#mode");
const speechStatus = document.querySelector("#speech-status");
const voiceTranscript = document.querySelector("#voice-transcript");
const recognition = createRecognition();
const { listen, stop: silence } = createNarrator(text => {
  if (speechStatus.textContent !== text) speechStatus.textContent = text;
});

let session;
let interaction = 0;
let busy = false;
let pollTimer;
let submittedVoice = "";
let pickedItem;
let sceneUI;
let sceneUIId;
let previewTimer;
let previewRead = 0;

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

async function move(type, payload, binding = {}) {
  if (busy || !session || session.state === "ended") return;
  recognition.cancel();
  submittedVoice = type === "explore" || type === "clarify" ? payload : "";
  showVoice(submittedVoice);
  silence();
  clearTimeout(pollTimer);
  const marker = ++interaction;
  const { id, revision } = session;
  busy = true;
  for (const control of controls.querySelectorAll("button")) control.disabled = true;
  try {
    const action = { actionId: crypto.randomUUID(), revision, type, payload, ...binding };
    const path = `/v1/sessions/${id}/actions`;
    const next = await request(path, action).catch(error => {
      if (!(error instanceof TypeError) || marker !== interaction) throw error;
      return request(path, action);
    });
    if (marker !== interaction) return;
    busy = false;
    accept(next, marker);
  } catch (error) {
    if (marker !== interaction) return;
    busy = false;
    if (["STATE_CHANGED", "MOVE_CHANGED", "SCENE_CHANGED", "ART_CHANGED"].includes(error.message)) {
      await poll(marker, id);
      if (type === "change" && marker === interaction && session.state !== "ended") await move("change");
      return;
    }
    render();
    message.textContent = {
      INVALID_IDEA: "请说一句简短的虚构想法，避免透露联系方式或其他个人信息。",
      MOVE_CLOSER: "先走到道具旁，等角色停下再操作。",
      ACTION_LIMIT: "这次体验的操作额度已用完。可以退出后重新开始。",
    }[error.message] ?? "刚才没能完成这一步。可以再试，也可以退出。";
  }
}

async function start() {
  const marker = ++interaction;
  submittedVoice = "";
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
  submittedVoice = "";
  pickedItem = undefined;
  silence();
  clearTimeout(pollTimer);
  session = { id, state: "ended" };
  render();
  request(`/v1/sessions/${id}/stop`, {}).catch(() => {});
}

const choices = { enter: "入口", exit: "出口" };

function showVoice(text) {
  voiceTranscript.textContent = text;
  voiceTranscript.hidden = !text;
}

function addVoiceInput(action) {
  const row = group();
  const status = make("p", {
    className: "caption voice-status",
    text: recognition.supported ? "说完停一下，文字会自动发送。" : "此浏览器无法使用本地语音输入。",
  });
  status.setAttribute("role", "status");
  const start = button(row, "语音输入", () => {
    silence();
    showVoice("");
    start.disabled = true;
    cancel.hidden = false;
    void recognition.record(({ type, text }) => {
      if (type === "partial") { showVoice(text); return; }
      status.textContent = {
        loading: "正在载入本地语音模型…",
        permission: "等待麦克风授权…",
        recording: "正在听…说完停一下就会发送。",
        text: text ? "正在发送…" : "没有听到可识别的文字，请再试一次。",
        unavailable: "本地语音模型无法加载，请检查安装。",
        microphone: "麦克风不可用，请检查浏览器权限。",
        error: "转写失败，请再试一次。",
        limit: "这段录音已到 15 秒，请试着说短一点。",
      }[type];
      if (["loading", "permission", "recording"].includes(type)) return;
      cancel.hidden = true;
      if (type === "text" && text) {
        void move(action, text);
      } else {
        showVoice("");
        start.disabled = false;
      }
    });
  }, { className: "primary", disabled: !recognition.supported });
  function cancelRecording() {
    if (!recognition.cancel()) return;
    showVoice(submittedVoice);
    status.textContent = "已取消录音。";
    cancel.hidden = true;
    start.disabled = false;
  }
  const cancel = button(row, "取消录音", cancelRecording);
  cancel.hidden = true;
  controls.append(status);
  return cancelRecording;
}

function renderAsking() {
  title.textContent = "今天你想做什么？";
  message.textContent = "说一个想探索的故事或地方，我们从你的想法出发。";
  const cancelRecording = addVoiceInput("explore");
  const row = group();
  button(row, "还没想好，给我点灵感", () => move("explore", ""));
  button(row, "听一听", () => {
    cancelRecording();
    listen("今天你想做什么？如果还没想好，也可以请我给你一点灵感。");
  });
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
  const cancelRecording = addVoiceInput("clarify");
  const actions = group();
  if (directions.options.length) button(actions, "都不是，再想一组", () => move("another"));
  button(actions, "我想说个新想法", () => move("change"));
  button(actions, "听问题和选项", () => {
    cancelRecording();
    listen(`${directions.question}${directions.options.join("。")}。`);
  });
}

function renderScenePreview(task) {
  const { scene } = task;
  const url = `/v1/sessions/${session.id}/scenes/${scene.sceneId}`;
  const row = group();
  const enter = button(row, "开始", () => {
    const art = scene.art;
    const generated = art.phase === "settled" && art.assets.some(asset => asset.state === "generated");
    move("start", { sceneId: scene.sceneId, mode: generated ? "generated" : "basic", manifestVersion: art.manifestVersion });
  }, { className: "primary" });
  const basic = button(row, "用基础场景开始", () => move("start", { sceneId: scene.sceneId, mode: "basic" }));
  button(row, "换个方向", () => move("change"));
  button(row, "听一听", () => listen(task.goal));
  const detail = make("p", { className: "caption" });
  detail.setAttribute("role", "status");
  controls.append(detail);
  function display() {
    const art = scene.art;
    const waiting = art.phase === "preparing";
    const ready = art.assets.filter(asset => asset.state === "generated").length;
    const done = art.assets.filter(asset => asset.state !== "pending").length;
    enter.disabled = waiting || busy;
    enter.hidden = waiting;
    enter.textContent = ready ? "进入专属场景" : "开始游戏";
    basic.hidden = !waiting;
    detail.textContent = waiting ? `正在绘制背景与道具 · ${done} / ${art.assets.length}` :
      ready && ready !== art.assets.length ? "部分道具采用基础画面。" : "";
  }
  const token = previewRead;
  async function pollArt() {
    if (token !== previewRead || session?.state !== "preview" || busy) return;
    try {
      const next = await request(`${url}/art`);
      if (token !== previewRead || busy || next.sceneId !== scene.sceneId) return;
      if (next.manifestVersion >= scene.art.manifestVersion) scene.art = next;
      display();
    } catch {
      if (token !== previewRead || busy) return;
      detail.textContent = "暂时无法查看生图进度，仍可用基础场景开始。";
    }
    if (scene.art.phase === "preparing") previewTimer = setTimeout(pollArt, 1000);
  }
  display();
  if (scene.art.phase === "preparing") previewTimer = setTimeout(pollArt, 1000);
}

function renderScene() {
  const scene = session?.challenge?.scene;
  const playing = session?.state === "playing";
  if (!scene || (!playing && session.state !== "completed" && session.state !== "explanation")) {
    sceneUI?.destroy();
    sceneUI = undefined;
    sceneUIId = undefined;
    return;
  }
  if (sceneUIId !== scene.sceneId) {
    sceneUI?.destroy();
    sceneUIId = scene.sceneId;
    const id = session.id;
    sceneUI = mountScene(sceneHost, {
      busy: () => busy,
      walk: (sceneId, seq, to) => {
        silence();
        return request(`/v1/sessions/${id}/walk`, { sceneId, seq, to });
      },
      resync: () => poll(interaction, id),
      act: (index, sceneId, expectedMoveSeq) => move("world_action", index, { sceneId, expectedMoveSeq }),
    });
  }
  sceneUI.update(scene, session.challenge.activity, playing, `/v1/sessions/${session.id}/scenes/${scene.sceneId}/assets`);
}

function renderActivity(task) {
  const activity = task.activity;
  title.textContent = activity.title;
  if (activity.kind === "world") {
    const { facts, invariants, goals } = activity.view;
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
  recognition.cancel();
  showVoice(submittedVoice);
  previewRead++;
  clearTimeout(previewTimer);
  renderScene();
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
      message.textContent = session.feedback ?? "";
      const row = group();
      button(row, "再试一次", () => move("retry"), { className: "primary" });
      button(row, "换个方向", () => move("change"));
      break;
    }
    case "preview": {
      title.textContent = "想不想试试？";
      message.textContent = session.challenge.goal;
      if (session.challenge.scene) { renderScenePreview(session.challenge); break; }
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
