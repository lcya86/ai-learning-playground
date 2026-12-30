import { createRecognition } from "/recognition.js";
import { createNarrator } from "/narrator.js";
import { showIsland, walk, onLandmark, drawAtlas } from "/island-view.js";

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
const narrator = createNarrator(
  (text) => {
    $("narration").textContent = text;
  },
  (text) => {
    speaking = text;
    if (text) echo = (echo + clean(text)).slice(-180);
    syncMonitor();
    controls();
  }
);
let snapshot,
  active,
  recording = false,
  expanded = false,
  confirmation;
let driver = "";
let shownLongWish = "";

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
  $("status").classList.toggle("busy",busy);
  $("status").classList.toggle("guidance",$("status").textContent===guidance);
  $("busy").hidden = !busy;
  if (busy && !$("busy").textContent) $("busy").textContent = recording ? "正在听你说话…" : "A 正在想…";
  for (const button of document.querySelectorAll("#actions button, #sites button,#rules button"))
    button.disabled = busy || !!confirmation;
  for (const button of document.querySelectorAll(".quick-say button")) button.disabled = busy || !!confirmation;
  for(const b of $("trail").children) b.disabled=busy;
  for (const button of nav.children) button.disabled = busy;
  for (const button of $("lw-actions").children) button.disabled = busy;
  markNext();
}
function button(label, click) {
  const b = document.createElement("button");
  b.textContent = label;
  b.onclick = click;
  nav.append(b);
  return b;
}
function choices(place) {
  nav.replaceChildren();
  nav.classList.toggle("expanded", expanded);
  nav.classList.toggle("confirming",!!confirmation);
  if (confirmation) {
    button("确认执行", () => play("confirm"));
    button("换个办法", () => stop());
  } else if (snapshot && (snapshot.choices.length || place)) {
    const list = place
      ? snapshot.choices.filter((c) => c.at === place)
      : expanded
      ? snapshot.choices
      : snapshot.choices.slice(0, 3);
    for (const [index, item] of list.entries()) {
      const b = button(item.label, () => play("plan", { choice: item.id }));
      if (!place && !expanded && index === 0) b.classList.add("lead");
    }
    if (!list.length) button("这里暂时没有动作，返回", () => choices());
  }
  controls();
}
const guidance = "点地面走动，点地标查看动作。";
function markNext() {
  const previous = document.querySelector(".next");
  if (previous) previous.classList.remove("next");
  if (!snapshot || active || recording || confirmation) return;
  const labels = [...document.querySelectorAll("#actions button, #lw-actions button, .trail button")]
    .filter((b) => !b.disabled);
  const notice = $("result").textContent.trim();
  const text = notice || [$("hint").textContent, $("line").textContent].join(" ");
  let pick;
  for (const match of text.matchAll(/「([^」]+)」/g)) {
    const want = match[1].replace(/\s+/g, "");
    pick = labels.find((b) => b.textContent.replace(/\s+/g, "").includes(want));
    if (pick) break;
  }
  if (!pick) {
    if (!notice && nav.querySelector("button.lead")) return;
    const hints = [
      [/沿溪|水声|上游/, /循水声/],
      [/蝴蝶/, /追蝴蝶/],
      [/回家|木屋/, /沿路回家/],
      [/水渠/, /水渠/],
      [/[向往]南走一格/, /向南走一格/],
      [/休息/, /休息/],
    ];
    for (const [seen, want] of hints) {
      if (!seen.test(text)) continue;
      pick = labels.find((b) => want.test(b.textContent));
      if (pick) break;
    }
  }
  if (pick) pick.classList.add("next");
}
function say(text) {
  if (autoSpeak.checked && !recording && !document.hidden) narrator.enqueue(text);
}
new MutationObserver(() => {
  $("busy").textContent = $("status").textContent;
}).observe($("status"), { childList: true, characterData: true, subtree: true });
function listItem(text, ...extra) {
  const item = document.createElement("li");
  item.textContent = text;
  item.append(...extra);
  return item;
}
function renderLongWish(data) {
  const card = $("longwish");
  const lw = data.longWish;
  card.hidden = !lw;
  if (!lw) return;
  const proposed = lw.state === "proposed";
  $("lw-head").textContent = proposed
    ? "A 的新念头 · 长期心愿"
    : lw.state === "accepted"
    ? "长期心愿 · 进行中"
    : "长期心愿 · 已完成";
  $("lw-text").textContent = lw.blocked ? "路上的情况有变化。先去看看，也可以把这件事放进手帐。" : lw.text;
  $("lw-reason").textContent =
    (lw.constraint ? "限制：" + lw.constraint + "　·　" : "") + "因为：" + (lw.evidence || []).join("；");
  $("lw-progress").replaceChildren(
    ...(lw.progress || []).map((item) => {
      const row = listItem((item.done ? "✓ " : "○ ") + item.label);
      row.className = item.done ? "done" : "";
      return row;
    })
  );
  const actions = $("lw-actions");
  actions.replaceChildren();
  if (lw.guide) {
    $("lw-progress").append(
      listItem(lw.guide.label + (lw.guide.remaining ? "　还差 " + lw.guide.remaining + " 段。" : ""))
    );
    const guide = lw.guide;
    const atGap = guide.cell === data.field.pos;
    const dig = async () => {
      if (!atGap) {
        await play("walk", { cell: guide.cell });
        if (
          !snapshot ||
          snapshot.field.pos !== snapshot.longWish?.guide?.cell ||
          !snapshot.field.options.includes("水渠")
        )
          return;
      }
      await play("field", { key: "水渠", delay: 520, waitText: "A 正在挖开这一段水渠…" });
    };
    actionButton("lw-actions", atGap ? "挖开这里" : "走去挖开这一段", () => void dig());
  }
  if (proposed) {
    for (const [label, response] of [
      ["一起建", "accept"],
      ["先放着", "defer"],
      ["不想要", "refuse"],
    ]) {
      const item = document.createElement("button");
      item.textContent = label;
      item.onclick = () => play("longWish", { response, wishId: lw.id });
      actions.append(item);
    }
  }
  const key = lw.id + ":" + lw.state + ":" + lw.text;
  if (proposed && key !== shownLongWish) {
    shownLongWish = key;
    say(lw.text);
  }
}

function actionButton(parent, text, fn) {
  const b = document.createElement("button");
  b.textContent = text;
  b.onclick = fn;
  $(parent).append(b);
}
function fieldAction(key, name) {
  return play("field", { key, name });
}
function nameSite() {
  $("actions").replaceChildren();
  for (const name of snapshot.field.names) actionButton("actions", name, () => fieldAction("命名", name));
  actionButton("actions", "取消", () => renderField(snapshot.field));
}
function renderField(f) {
  $("time").textContent = [f.season + "日" + f.phase, f.high ? "涨潮" : "退潮", f.rain ? "小雨" : f.wind + "风"].join(" · ");
  $("local").textContent = f.nearby
    ? [f.nearby, f.relative].filter(Boolean).join(" · ")
    : snapshot.choices.length
    ? "回声岬"
    : "旷野";
  $("hint").textContent = f.clue;
  $("gear").hidden = !snapshot.world.rope;
  $("gear").textContent =
    "随身草绳 × " + snapshot.world.rope + "　·　" + (f.bag.漂木 ? "走到溪边就能搭木桥" : "再找一块漂木，到溪边搭桥");
  $("actions").replaceChildren();
  if(f.atSpring) actionButton("actions","向南走一格",()=>go("南"));
  for (const key of f.options)
    actionButton(
      "actions",
      key === "命名" ? "命名 · " + f.nearby : key,
      key === "命名" ? nameSite : () => fieldAction(key)
    );
  if (!f.options.length) actionButton("actions", "查看周围", () => fieldAction("查看"));
  actionButton("actions", "背篓 " + Object.keys(f.bag).length + "/4", () => {
    $("actions").replaceChildren();
    if (!Object.keys(f.bag).length) $("actions").append("背篓空着，拾取的材料会放在这里。");
    for (const [name, n] of Object.entries(f.bag))
      actionButton("actions", "放下" + name + " ×" + n, () => fieldAction("放下" + name));
    actionButton("actions", "返回", () => renderField(f));
  });
  $("sites").replaceChildren();
  for (const [p, name] of f.sites) actionButton("sites", name, () => play("walk", { cell: p }));
  $("rules").textContent = f.rules.join("、") || "可以告诉我「别踩花坡」或「别吵醒鸟」。";
  if (f.rules.length) actionButton("rules", "取消约定", () => fieldAction("取消约定"));
}
function display(data) {
  const previous = snapshot;
  snapshot = data;
  showIsland(data);
  renderField(data.field);
  const live = data.mode === "live";
  $("mode").textContent = live ? "在线模型" : "离线规则";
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
  if (!data.choices.length || data.paused) {
    $("speaker").textContent = "A　/　一起探索";
    $("line").textContent = data.field.clue;
    $("hint").textContent = data.field.rules[0] || "点地面就能继续走";
  }
  if (
    data.wish &&
    !data.paused &&
    data.choices.length &&
    (previous?.paused || previous?.wish?.goal !== data.wish.goal || previous?.wish?.text !== data.wish.text)
  ) {
    say(data.wish.text);
  }
  $("facts").textContent = [
    ...Object.entries(data.field.bag).map(([name, n]) => name + " ×" + n),
    ...(data.choices.length ? data.facts : []),
  ].join("　·　");
  $("saved").textContent = "进度已保存";
  $("count").textContent = data.finished.length + data.longWishes.filter((w) => w.state === "completed").length;
  $("shared-count").textContent = (data.shared || []).length;
  renderLongWish(data);
  $("longwishes").replaceChildren(
    ...((data.longWishes || []).length
      ? data.longWishes.map((lw) => {
          const states = {
            proposed: "等待你回应",
            accepted: "进行中",
            deferred: "先放着",
            refused: "暂时不想做",
            completed: "已完成",
          };
          const row = document.createElement("p");
          row.textContent =
            lw.text + "（" + (states[lw.state] ?? lw.state) + "）" + (lw.constraint ? " · 限制：" + lw.constraint : "");
          if (lw.state === "accepted") {
            const later = document.createElement("button");
            later.textContent = "先放着";
            later.onclick = () => play("longWish", { wishId: lw.id, response: "defer" });
            row.append(later);
          }
          if (lw.state === "deferred" || lw.state === "refused") {
            const again = document.createElement("button");
            again.textContent = "再想想";
            again.onclick = () => play("longWish", { response: "reopen", wishId: lw.id });
            row.append(again);
          }
          return row;
        })
      : [Object.assign(document.createElement("p"), { textContent: "还没有长期心愿。" })])
  );
  $("shared").replaceChildren(
    ...((data.shared || []).length ? data.shared.map((item) => listItem(item.label)) : [listItem("还没有共同经历。")])
  );
  const methodStatus = { candidate: "候选", learned: "已学会", needsConfirm: "下次先问" };
  $("methods").replaceChildren(
    ...((data.methods || []).length
      ? data.methods.map((method) => {
          const forget = document.createElement("button");
          forget.textContent = "忘掉";
          forget.onclick = () => play("forget", { method: method.id });
          return listItem(
            method.label + " · " + (methodStatus[method.status] ?? method.status) + " · 用过 " + method.uses + " 次",
            forget
          );
        })
      : [listItem("还没有教过 A 做法。")])
  );
  $("habits").replaceChildren(
    ...((data.habits || []).length
      ? data.habits.map((habit) => listItem(habit.label + (habit.source ? " · " + habit.source : "")))
      : [listItem("还没有形成习惯。")])
  );
  $("memories").replaceChildren(
    ...data.memories.map((text) => {
      const item = document.createElement("li");
      item.textContent = text;
      return item;
    })
  );
  const wishSay = $("say-wish");
  const sayLabels = {
    greet: "打招呼",
    light: "点亮窗边",
    sleep: "哄小鸟睡",
    letter: "寄一幅画",
    bloom: "种花",
    protect: "挂草帘",
    welcome: "请船上岛",
  };
  const showWish =
    !!data.wish && !data.paused && data.choices.length > 0 && data.wish.goal in sayLabels
      ? sayLabels[data.wish.goal]
      : data.wish?.goal?.startsWith("visit_") && !data.paused && data.choices.length > 0
      ? "带客人逛"
      : "";
  wishSay.hidden = !showWish;
  if (showWish) {
    wishSay.textContent = showWish;
    wishSay.dataset.choice = data.choices[0].id;
  }
  $("say-river").hidden = !!showWish;
  choices();
}
async function post(type, extra, signal) {
  const response = await fetch("/v1/island", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      type,
      delta: !["stop", "create", "load"].includes(type),
      stride: true,
      id: snapshot?.id,
      revision: snapshot?.revision,
      ...extra,
    }),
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
  markNext();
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
      const delay = Number(extra.delay) || 0;
      const waitText = extra.waitText;
      delete extra.delay;
      delete extra.waitText;
      $("status").textContent =
        delay && waitText ? waitText : type === "plan" ? "A 正在想怎么做…" : "正在同步…";
      if (delay) {
        await new Promise((resolve) => {
          const timer = setTimeout(resolve, delay);
          signal.addEventListener(
            "abort",
            () => {
              clearTimeout(timer);
              resolve();
            },
            { once: true }
          );
        });
        signal.throwIfAborted();
      }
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
          direct: "本地行动",
          fallback: "在线模型暂不可用",
        }[data.source];
      if (data.notice && type !== "confirm" && (data.longCompleted || data.notice !== data.field.clue)) {
        const achieved = data.completed || data.longCompleted;
        const message = data.longCompleted && data.notice === $("line").textContent ? "已记入回声手帐。" : data.notice;
        renderNotice((achieved ? (data.longCompleted ? "长期心愿达成！" : "心愿达成！") : "") + message, !!achieved);
        if (type !== "stop") say($("result").textContent);
      }
      if (!data.plan) break;
      const { token, label, next, fast, caution, remaining } = data.plan;
      if (caution && type !== "confirm") {
        confirmation = token;
        renderNotice(caution.endsWith("？") ? caution : caution + " 要继续「" + label + "」吗？");
        say($("result").textContent);
        $("status").textContent = "等你确认。换个办法或按 Esc 可取消。";
        choices();
        nav.querySelector("button:last-child").focus({preventScroll:true});
        nav.scrollIntoView({block:"nearest"});
        return;
      }
      $("status").textContent = "A 正在" + label + (remaining > 1 ? " · 还有 " + (remaining - 1) + " 步" : "…");
      await walk(next, signal, fast);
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
    if (!recording) $("status").textContent = driver || guidance;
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
const clean = (text) => text.replace(/[\p{P}\s]/gu, "");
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
      detectSpeech: (text) => {
        const words = clean(text);
        return !!words && !echo.includes(words);
      },
    });
  } else if (!wanted) {
    $("mic-state").textContent = recording
      ? "正在接收指令"
      : !recognition.supported
      ? "此浏览器不支持语音输入"
      : bargeIn.checked
      ? "朗读时可直接说话"
      : "开启后，仅在朗读时监听打断";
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

async function voiceUpdate({ type, text }) {
  if (monitoring) {
    if (type === "speech") {
      beginInput(true);
      $("status").textContent = "正在听…说完停一下就会发送。";
    } else if (["loading", "permission", "recording"].includes(type)) {
      $("mic-state").textContent = {
        loading: "正在准备本地识别…",
        permission: "等待麦克风授权…",
        recording: "麦克风已开启 · 可直接说话",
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
$("journal").ontoggle = () => {
  if ($("journal").open) drawAtlas();
};
async function steer(type, args) {
  if (!snapshot || recording) return;
  if (active || confirmation) await stop();
  await play(type, args);
}
$("talk").onsubmit = (e) => {
  e.preventDefault();
  const command = $("command").value.trim();
  if (!command) return;
  $("command").value = "";
  if (/^(停|停一下|停止|等等|取消|换个办法)$/.test(command)) void stop();
  else if(confirmation && /^(确认执行|确认|继续执行)$/.test(command)) void play("confirm");
  else void steer("plan", { command });
};
for (const b of document.querySelectorAll("[data-say]"))
  b.onclick = () => {
    if (!snapshot || recording) return;
    void steer("plan", { command: b.dataset.say });
  };
$("say-wish").onclick = () => {
  const choice = $("say-wish").dataset.choice;
  if (!choice || !snapshot || recording) return;
  void steer("plan", { choice });
};
for (const b of document.querySelectorAll("[data-trip]")) b.onclick = () => play("plan", { command: b.dataset.trip });
$("rest").onclick = () => fieldAction("休息");
$("open-journal").onclick = () => {
  $("journal").open = true;
  $("journal").querySelector("summary").focus();
  $("journal").scrollIntoView();
};
$("back-to-map").onclick = () => {
  $("journal").open = false;
  $("open-journal").focus({ preventScroll: true });
  window.scrollTo(0, 0);
};

const keys = { ArrowUp: "北", ArrowLeft: "西", ArrowDown: "南", ArrowRight: "东" };
function go(dir) {
  if (!snapshot || recording || confirmation) return;
  const { size, pos } = snapshot.field;
  const cell = pos + { 北: -size, 西: -1, 南: size, 东: 1 }[dir];
  if (snapshot.field.tiles.some(([p]) => p === cell)) void steer("walk", { cell });
}
for (const b of document.querySelectorAll("[data-dir]")) b.onclick = () => go(b.dataset.dir);
window.addEventListener("keydown", (e) => {
  if (e.target instanceof HTMLInputElement || e.metaKey || e.altKey || e.ctrlKey) return;
  if (e.key === "Escape") {
    void stop();
    return;
  }
  if (!keys[e.key]) return;
  e.preventDefault();
  if (!active || !e.repeat) go(keys[e.key]);
});
onLandmark(
  (place) => {
    if (active || recording || confirmation) return;
    expanded = true;
    choices(place);
  },
  (cell) => steer("walk", { cell })
);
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
