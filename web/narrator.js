const workerUrl = "/tts/mili/worker.js";
const waitMs = 8_000;

export function createNarrator(showStatus) {
  let worker;
  let sampleRate;
  let context;
  let current;
  let serial = 0;

  function disposeWorker() {
    worker?.terminate();
    worker = undefined;
    sampleRate = undefined;
  }

  function stop() {
    const run = current;
    current = undefined;
    clearTimeout(run?.timer);
    for (const source of run?.sources ?? []) {
      source.onended = null;
      source.stop();
      source.disconnect();
    }
    if (run?.sent) worker?.postMessage({ type: "stop" });
    window.speechSynthesis?.cancel();
    showStatus("");
  }

  function fallback(run) {
    if (current !== run) return;
    const alreadyStarted = run.started;
    stop();
    if (alreadyStarted) {
      showStatus("朗读中断了，可以再点一次。");
      return;
    }
    const voice = window.speechSynthesis?.getVoices().find(item => item.localService && /^zh(?:[-_]|$)/i.test(item.lang));
    if (!voice || !window.SpeechSynthesisUtterance) {
      showStatus("本地语音暂时不可用，可以阅读屏幕上的文字。");
      return;
    }
    const utterance = new SpeechSynthesisUtterance(run.text);
    utterance.voice = voice;
    utterance.lang = voice.lang;
    utterance.rate = 0.88;
    current = run;
    run.sent = false;
    const valid = () => current === run;
    utterance.onend = () => { if (valid()) stop(); };
    utterance.onerror = () => {
      if (!valid()) return;
      stop();
      showStatus("本地语音暂时不可用，可以阅读屏幕上的文字。");
    };
    showStatus("正在用系统语音朗读…");
    window.speechSynthesis.speak(utterance);
  }

  function fail(run, restartWorker = false) {
    if (!run || run !== current) return;
    if (restartWorker) disposeWorker();
    fallback(run);
  }

  function setDeadline(run) {
    clearTimeout(run.timer);
    run.timer = setTimeout(() => fail(run, true), waitMs);
  }

  function sendWhenReady(run) {
    if (!run || current !== run || !run.unlocked || !sampleRate || !worker || run.sent) return;
    run.sent = true;
    setDeadline(run);
    worker.postMessage({ type: "speak", id: run.id, text: run.text, voice: 0, speed: 0.95, pitch: 0 });
  }

  function finishIfEnded(run) {
    if (current === run && run.done && !run.sources.size) {
      current = undefined;
      showStatus("");
    }
  }

  function play(run, pcm) {
    if (!(pcm instanceof Float32Array) || !pcm.length || pcm.length > sampleRate * 45) throw new Error("Invalid speech buffer");
    const buffer = context.createBuffer(1, pcm.length, sampleRate);
    buffer.copyToChannel(pcm, 0);
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.connect(context.destination);
    const at = Math.max(context.currentTime + 0.035, run.end + (run.started ? 0.12 : 0));
    source.start(at);
    run.end = at + buffer.duration;
    run.started = true;
    run.sources.add(source);
    source.onended = () => {
      run.sources.delete(source);
      source.disconnect();
      finishIfEnded(run);
    };
    setDeadline(run);
    showStatus("正在朗读…");
  }

  function ensureWorker() {
    if (worker) return;
    const instance = new Worker(workerUrl, { type: "module", name: "mili-tts" });
    worker = instance;
    instance.onmessage = ({ data }) => {
      if (worker !== instance) return;
      const run = current;
      if (data.type === "ready") {
        if (data.sampleRate !== 24_000 || data.voices?.[0] !== "suqing") { fail(run, true); return; }
        sampleRate = data.sampleRate;
        sendWhenReady(run);
      } else if (data.type === "error" && data.id === 0) {
        if (run) fail(run, true);
        else disposeWorker();
      } else if (run?.sent && data.id === run.id) {
        if (data.type === "error") fail(run);
        if (data.type === "audio") {
          try { play(run, data.audio); } catch { fail(run, true); }
        }
        if (data.type === "done") {
          clearTimeout(run.timer);
          if (!run.started) { fallback(run); return; }
          run.done = true;
          finishIfEnded(run);
        }
      }
    };
    instance.onerror = () => {
      if (worker !== instance) return;
      if (current) fail(current, true);
      else disposeWorker();
    };
  }

  function listen(text) {
    stop();
    if (!text?.trim()) return;
    const run = { id: ++serial, text: text.trim(), sources: new Set(), end: 0 };
    current = run;
    if (!window.Worker || !window.AudioContext || !window.WebAssembly) { fallback(run); return; }
    showStatus("正在准备朗读…");
    setDeadline(run);
    try {
      context ??= new AudioContext();
      // Unlock audio inside the click handler, before waiting for model initialization.
      void context.resume().then(() => { run.unlocked = true; sendWhenReady(run); }, () => fail(run));
      ensureWorker();
    } catch { fail(run, true); }
  }

  return { listen, stop };
}
