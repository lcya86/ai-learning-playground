import { createRecognition } from "/recognition.js";
import { createNarrator } from "/narrator.js";
import { showIsland, walk, onLandmark } from "/island-view.js";

const $ = (id) => document.getElementById(id);
const nav = document.querySelector("nav");
const key = "echo-island-save-v1";
const recognition = createRecognition();
const autoSpeak = $("auto-speak");
const bargeIn = $("barge-in");
autoSpeak.checked = localStorage.getItem("echo-auto-speak") !== "off";
bargeIn.disabled = !recognition.supported;
bargeIn.checked = recognition.supported && sessionStorage.getItem("echo-barge-in") === "on";
let speaking = "";
let monitoring = false;
let echo = "";
const narrator = createNarrator((text) => {
  $("narration").textContent = text;
}, (text) => {
  speaking = text;
  if (text) echo = (echo + clean(text)).slice(-180);
  syncMonitor();
  controls();
});
let snapshot,
  active,
  recording = false,
  expanded = false,
  confirmation;
let driver = "";

function controls() {
  const busy = !!active || recording;
  $("mic").disabled = !snapshot || !recognition.supported || recording;
  $("pause").disabled = $("more").disabled = !snapshot || busy || !!confirmation;
  $("listen").disabled = !snapshot || busy;
  $("erase").disabled = !snapshot || busy;
  $("stop").disabled = !snapshot || (!busy && !confirmation && !speaking);
  $("stop").textContent = recording ? "取消录音" : speaking && !active ? "停止朗读" : "停一下";
  $("pause").textContent = snapshot?.paused ? "继续心愿" : "自由探索";
  $("more").textContent = expanded ? "收起动作" : "更多动作";
  for (const button of nav.children) button.disabled = busy;
}
function button(label, click) {
  const b = document.createElement("button");
  b.textContent = label;
  b.onclick = click;
  nav.append(b);
}
function choices(place) {
  nav.replaceChildren();
  nav.classList.toggle("expanded", expanded);
  if (confirmation) {
    button("确认执行", () => play("confirm"));
    button("换个办法", () => stop());
  } else if (snapshot) {
    const list = place
      ? snapshot.choices.filter((c) => c.at === place)
      : expanded
      ? snapshot.choices
      : snapshot.choices.slice(0, 3);
    for (const item of list) button(item.label, () => play("plan", { choice: item.id }));
    if (!list.length) button("这里暂时没有动作，返回", () => choices());
  }
  controls();
}
const guidance = "点地标或按语音指挥，说完停一下会自动发送。";
function say(text) {
  if (autoSpeak.checked && !recording && !document.hidden) narrator.enqueue(text);
}

function display(data) {
  const previous = snapshot;
  snapshot = data;
  showIsland(data);
  const live = data.mode === "live";
  $("mode").textContent = live ? "Pi Agent · 在线模型" : "Pi Agent · 离线规则模型";
  $("privacy").textContent =
    "成人演示 · 浏览器本地识别，不保存录音。" +
    (live ? "指令文字与游戏事实会发送给在线模型，请只说虚构内容。" : "当前不访问在线模型。");
  $("speaker").textContent = data.paused
    ? "A　/　自由探索"
    : data.wish
    ? "A　/　此刻的心愿" + (data.wishSource === "fallback" ? " · 本地备用" : "")
    : "A　/　回声岛";
  $("line").textContent = data.paused
    ? "这会儿我们随便逛逛吧。"
    : data.wish?.text ?? (data.needsWish ? "让我想想，接下来想做什么…" : "今天的心愿都实现啦。我们再去岛上走走吧！");
  if (data.wish && !data.paused &&
      (previous?.paused || previous?.wish?.goal !== data.wish.goal || previous?.wish?.text !== data.wish.text)) {
    say(data.wish.text);
  }
  $("facts").textContent = data.facts.join("　·　");
  $("saved").textContent = "已保存 · 第 " + data.revision + " 次记录";
  $("count").textContent = data.finished.length;
  $("memories").replaceChildren(
    ...data.memories.map((text) => {
      const item = document.createElement("li");
      item.textContent = text;
      return item;
    })
  );
  choices();
}
async function post(type, extra, signal) {
  const response = await fetch("/v1/island", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ type, id: snapshot?.id, revision: snapshot?.revision, ...extra }),
    signal,
    keepalive: type === "stop",
  });
  const data = await response.json();
  if (!response.ok) throw Error(data.code);
  return data;
}
function renderNotice(text, complete = false) {
  $("result").classList.toggle("complete", complete);
  $("result").textContent = text;
}
async function play(type, extra = {}) {
  if (active || recording) return;
  narrator.stop();
  const turn = (active = new AbortController());
  const signal = turn.signal;
  expanded = false;
  controls();
  if (type !== "confirm") {
    confirmation = undefined;
    if (type !== "plan" || !extra.command) $("transcript").textContent = "";
    renderNotice("");
    driver = "";
  }
  try {
    if (type === "delete") {
      await post("delete", {}, signal);
      localStorage.removeItem(key);
      location.replace("/");
      return;
    }
    let data;
    if (type === "confirm") {
      confirmation = undefined;
      data = snapshot;
    } else {
      $("status").textContent = type === "plan" ? "A 正在想怎么做…" : "正在同步小岛…";
      data = await post(type, extra, signal);
      signal.throwIfAborted();
      if (type === "create") localStorage.setItem(key, data.id);
    }
    while (true) {
      signal.throwIfAborted();
      display(data);
      if (data.source)
        driver = {
          live: "在线 Pi 已处理",
          offline: "离线 Pi 已处理",
          direct: "点选动作",
          fallback: "在线模型暂不可用",
        }[data.source];
      if (data.notice && type !== "confirm") {
        renderNotice((data.completed ? "心愿达成！" : "") + data.notice, !!data.completed);
        if (type !== "stop") say($("result").textContent);
      }
      if (!data.plan) break;
      const { token, label, path, caution, remaining } = data.plan;
      if (caution && type !== "confirm") {
        confirmation = token;
        renderNotice(caution + " 要继续「" + label + "」吗？");
        say($("result").textContent);
        $("status").textContent = "请点确认执行，或说“确认执行”。";
        choices();
        return;
      }
      $("status").textContent = "A 正在" + label + (remaining > 1 ? " · 还有 " + (remaining - 1) + " 步" : "…");
      await walk(path, signal);
      signal.throwIfAborted();
      data = await post("step", { token, confirm: type === "confirm" }, signal);
      type = "step";
    }
    if (data.needsWish && type !== "stop") {
      $("status").textContent = "A 正在回想刚才发生的事…";
      const next = await post("wish", {}, signal);
      signal.throwIfAborted();
      display(next);
    } else if (data.needsWish) {
      $("line").textContent = "我们先逛逛吧，等你准备好了再听我的心愿。";
      nav.replaceChildren();
      button("听听新心愿", () => play("wish"));
    }
    if (!recording) $("status").textContent = (driver ? driver + " · " : "") + guidance;
  } catch (error) {
    if (signal.aborted) return;
    confirmation = undefined;
    const missing = error.message === "SAVE_NOT_FOUND";
    if (missing) localStorage.removeItem(key);
    if (snapshot && !missing) {
      try {
        const latest = await post("load", {}, signal);
        if (!signal.aborted) display(latest);
      } catch {
        /* keep last known state */
      }
    }
    if (signal.aborted) return;
    $("status").textContent =
      {
        STATE_CHANGED: "岛上的情况有变化，已重新读取。请再试一次。",
        INVALID_INPUT: "请用简短的虚构指令，避免个人信息。",
        SAVE_NOT_FOUND: "找不到之前的小岛，可以重新进入。",
      }[error.message] ?? "同步失败，请检查本地服务和浏览器存储后重试。";
    nav.replaceChildren();
    button("重新进入", () => location.reload());
  } finally {
    if (active === turn) {
      active = undefined;
      controls();
    }
  }
}
async function stop() {
  inputEpoch++;
  const wasRecording = recording;
  recording = false;
  recognition.cancel();
  narrator.stop();
  if (wasRecording) {
    $("transcript").textContent = "";
    $("status").textContent = "录音已取消。";
    controls();
    return;
  }
  active?.abort();
  active = confirmation = undefined;
  if (snapshot) await play("stop");
}
const clean = text => text.replace(/[\p{P}\s]/gu, "");
let inputEpoch = 0;
let interruptedText = "";
let syncTurn;

function syncMonitor() {
  const wanted = speaking && bargeIn.checked && !recording && !document.hidden;
  if (!wanted && monitoring) {
    recognition.cancel();
    monitoring = false;
  }
  if (!speaking) echo = "";
  $("mic-state").classList.toggle("live", !!wanted || recording);
  if (wanted && !monitoring) {
    monitoring = true;
    void recognition.record(voiceUpdate, {
      detectSpeech: text => {
        const words = clean(text);
        return !!words && !echo.includes(words);
      },
    });
  } else if (!wanted) {
    $("mic-state").textContent = recording ? "正在接收指令" :
      !recognition.supported ? "此浏览器不支持语音输入" :
      bargeIn.checked ? "朗读时可直接说话" : "开启后，仅在朗读时监听打断";
  }
}

// Promote the live ASR stream without dropping the syllables that interrupted A.
// Synchronise a cancelled movement before submitting the new command.
function beginInput(interrupted) {
  inputEpoch++;
  interruptedText = interrupted ? echo : "";
  if (interrupted) monitoring = false;
  narrator.stop();
  syncTurn = undefined;
  if (active) {
    active.abort();
    active = undefined;
    syncTurn = play("stop");
  }
  recording = true;
  syncMonitor();
  controls();
  $("transcript").textContent = "";
}

async function voiceUpdate({type, text}) {
  if (monitoring) {
    if (type === "speech") {
      beginInput(true);
      $("status").textContent = "正在听…说完停一下就会发送。";
    } else if (["loading","permission","recording"].includes(type)) {
      $("mic-state").textContent = {
        loading:"正在准备本地识别…", permission:"等待麦克风授权…", recording:"麦克风已开启 · 可直接说话",
      }[type];
    } else {
      monitoring = false;
      bargeIn.checked = false;
      sessionStorage.removeItem("echo-barge-in");
      syncMonitor();
      $("mic-state").textContent = "暂时无法监听，请检查语音模型或麦克风权限。";
    }
    return;
  }
  if (!recording) return;
  if (type === "partial") {
    $("transcript").textContent = text;
    return;
  }
  $("status").textContent = {
    loading: "正在载入本地语音模型…",
    permission: "等待麦克风授权…",
    recording: "正在听…说完停一下就会发送。",
    text: text ? "正在发送…" : "没听清，再试一次吧。",
    unavailable: "请先安装本地语音模型，或直接点选。",
    microphone: "麦克风不可用，请检查浏览器权限。",
    error: "没有听清，请再试一次。",
    limit: "录音达到 15 秒，未发送。",
  }[type];
  if (["loading", "permission", "recording"].includes(type)) return;
  const epoch = inputEpoch;
  await syncTurn;
  if (epoch !== inputEpoch) return;
  recording = false;
  syncMonitor();
  controls();
  $("transcript").textContent = "";
  if (type !== "text" || !text) return;
  const words = clean(text);
  if (!words || interruptedText.includes(words)) {
    $("status").textContent = "没有听清新指令，未发送。";
    return;
  }
  $("transcript").textContent = "你说　" + text;
  if (/^(停|停止|停一下|别动|等一下|等等|取消|换个办法)$/.test(words)) void stop();
  else if (confirmation && /^(确认执行|确认|继续执行)$/.test(words)) void play("confirm");
  else void play("plan", { command: text });
}

$("mic").onclick = () => {
  if (recording) return;
  beginInput(false);
  void recognition.record(voiceUpdate);
};
$("stop").onclick = () => {
  if (speaking && !active && !recording) narrator.stop();
  else void stop();
};
$("pause").onclick = () => play("pause");
function replay() {
  const result = $("result").textContent;
  narrator.listen(confirmation ? result : [result, $("line").textContent].filter(Boolean).join(" "));
}
$("listen").onclick = replay;
autoSpeak.onchange = () => {
  localStorage.setItem("echo-auto-speak", autoSpeak.checked ? "on" : "off");
  if (!autoSpeak.checked) narrator.stop();
  else if (snapshot && !recording && !active) replay();
};
bargeIn.onchange = () => {
  sessionStorage.setItem("echo-barge-in", bargeIn.checked ? "on" : "off");
  syncMonitor();
};
syncMonitor();
document.addEventListener("click", narrator.unlock, true);
document.addEventListener("keydown", narrator.unlock, true);
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) return;
  if (recording) void stop();
  else narrator.stop();
});
$("more").onclick = () => {
  expanded = !expanded;
  choices();
};
$("erase").onclick = () => {
  if (confirm("删除这座岛的存档、手帐和心愿记录？删除后无法恢复。")) void play("delete");
};
onLandmark((place) => {
  if (active || recording || confirmation) return;
  expanded = true;
  choices(place);
});
window.addEventListener("pagehide", () => {
  inputEpoch++;
  active?.abort();
  recognition.cancel();
  narrator.stop();
  if (snapshot && (active || confirmation)) void post("stop", {}).catch(() => {});
});
window.addEventListener("pageshow", (e) => {
  if (e.persisted) location.reload();
});
const id = localStorage.getItem(key);
void (id ? play("load", { id }) : play("create"));
