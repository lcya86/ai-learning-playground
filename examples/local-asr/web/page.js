const status = document.querySelector("#status");
const mic = document.querySelector("#mic");
const transcript = document.querySelector("#transcript");
const sample = document.querySelector("#sample");
const start = document.querySelector("#start");
const finish = document.querySelector("#finish");
const cancel = document.querySelector("#cancel");
const canRecord = window.isSecureContext && !!navigator.mediaDevices?.getUserMedia && !!window.AudioWorkletNode;
const maxCaptureMs = 8000;
const worker = new Worker("/asr/worker.js", { type: "module", name: "local-asr" });
let ready = false;
let active;
let serial = 0;

function buttons() {
  sample.disabled = !ready || !!active;
  start.disabled = !ready || !!active || !canRecord;
  finish.disabled = !active?.capturing;
  cancel.disabled = !active;
}

function release(run) {
  clearTimeout(run.timer);
  run.capturing = false;
  run.capture?.disconnect();
  run.source?.disconnect();
  run.media?.getTracks().forEach(track => track.stop());
  if (run.context && run.context.state !== "closed") void run.context.close().catch(() => {});
}

function cancelRun(text = "已取消") {
  if (!active) return;
  const run = active;
  active = undefined;
  release(run);
  worker.postMessage({ type: "cancel", id: run.id });
  status.textContent = text;
  buttons();
}

function stopRecording() {
  if (!active?.capturing) return;
  release(active);
  worker.postMessage({ type: "finish", id: active.id });
  status.textContent = "正在完成转写…";
  buttons();
}

async function record() {
  const run = active = { id: ++serial };
  status.textContent = "等待麦克风授权…";
  buttons();
  try {
    run.context = new AudioContext({ sampleRate: 16000 });
    // Ask the audio context to resume while the click is still active.
    const resumed = run.context.resume();
    void resumed.catch(() => {});
    run.media = await navigator.mediaDevices.getUserMedia({
      audio: { channelCount: 1, echoCancellation: false, noiseSuppression: false, autoGainControl: false },
    });
    if (active !== run) { release(run); return; }
    await run.context.audioWorklet.addModule("/asr/pcm-worklet.js");
    await resumed;
    if (active !== run) { release(run); return; }

    run.source = run.context.createMediaStreamSource(run.media);
    run.capture = new AudioWorkletNode(run.context, "capture");
    const mute = run.context.createGain();
    mute.gain.value = 0;
    run.capture.connect(mute).connect(run.context.destination);
    worker.postMessage({ type: "start", id: run.id, rate: run.context.sampleRate });
    run.capture.port.onmessage = ({ data: pcm }) => {
      if (active === run && run.capturing) worker.postMessage({ type: "chunk", id: run.id, pcm }, [pcm.buffer]);
    };
    run.source.connect(run.capture);
    run.capturing = true;
    run.timer = setTimeout(stopRecording, maxCaptureMs);
    status.textContent = "正在录音";
    buttons();
  } catch {
    if (active === run) cancelRun("麦克风不可用，可以试合成样本或直接输入文字。");
  }
}

sample.addEventListener("click", () => {
  active = { id: ++serial };
  status.textContent = "正在识别合成样本…";
  worker.postMessage({ type: "sample", id: active.id });
  buttons();
});
start.addEventListener("click", () => { void record(); });
finish.addEventListener("click", stopRecording);
cancel.addEventListener("click", () => cancelRun());
window.addEventListener("pagehide", event => {
  cancelRun();
  if (!event.persisted) worker.terminate();
});

function unavailable() {
  ready = false;
  cancelRun();
  status.textContent = "本地模型暂时无法加载，请检查安装后刷新页面。";
  buttons();
}
worker.onerror = unavailable;
worker.onmessage = ({ data }) => {
  if (data.type === "ready") {
    ready = true;
    status.textContent = "本地模型已就绪";
    buttons();
  } else if (data.type === "unavailable") unavailable();
  else if (active?.id === data.id) {
    if (data.type === "error") cancelRun("转写失败，可以重试或直接输入文字。");
    if (data.type === "text") {
      if (data.text) transcript.value = data.text;
      active = undefined;
      status.textContent = data.text ? "转写完成" : "没有识别到语音";
      buttons();
    }
  }
};

mic.textContent = canRecord ? "点击录音时，浏览器会检查麦克风权限。" : "此浏览器无法申请麦克风权限，可以试合成样本。";
if (canRecord && navigator.permissions) {
  navigator.permissions.query({ name: "microphone" }).then(permission => {
    const describe = { granted: "已授权", prompt: "点击录音时申请", denied: "已拒绝" };
    const show = () => { mic.textContent = `麦克风权限 · ${describe[permission.state]}`; };
    show();
    permission.onchange = show;
  }).catch(() => {});
}
