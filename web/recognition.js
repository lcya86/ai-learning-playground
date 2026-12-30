export function createRecognition() {
  const supported = window.isSecureContext && Boolean(navigator.mediaDevices?.getUserMedia &&
    window.AudioContext && window.AudioWorkletNode && window.Worker);
  let worker;
  let ready;
  let active;
  let serial = 0;

  function release(run) {
    clearTimeout(run.timer);
    run.capturing = false;
    if (run.capture) {
      run.capture.port.onmessage = null;
      run.capture.disconnect();
    }
    run.source?.disconnect();
    for (const track of run.media?.getTracks() ?? []) {
      track.onended = null;
      track.stop();
    }
    if (run.context && run.context.state !== "closed") void run.context.close().catch(() => {});
  }

  function end(run, update) {
    active = undefined;
    release(run);
    if (update) run.onUpdate(update);
  }

  function cancel() {
    if (!active) return false;
    worker?.postMessage({ type: "cancel", id: active.id });
    end(active);
    return true;
  }

  function prepare() {
    if (worker) return ready;
    const local = worker = new Worker("/asr/worker.js", { type: "module", name: "local-asr" });
    ready = new Promise(resolve => {
      const timeout = setTimeout(unavailable, 20000);
      function unavailable() {
        clearTimeout(timeout);
        local.terminate();
        if (worker === local) {
          worker = undefined;
          if (active) end(active, { type: "unavailable" });
        }
        resolve(false);
      }
      local.onerror = unavailable;
      local.onmessage = ({ data }) => {
        if (data.type === "ready") {
          clearTimeout(timeout);
          resolve(true);
        } else if (data.type === "unavailable") {
          unavailable();
        } else if (active?.id === data.id) {
          if (data.type === "partial") active.onUpdate(data);
          if (data.type === "text" || data.type === "error") end(active, data);
        }
      };
    });
    return ready;
  }

  async function record(onUpdate) {
    cancel();
    const run = active = { id: ++serial, onUpdate };
    onUpdate({ type: "loading" });
    try {
      run.context = new AudioContext({ sampleRate: 16000 });
      const resumed = run.context.resume();
      void resumed.catch(() => {});
      if (!await prepare() || active !== run) return;
      onUpdate({ type: "permission" });
      run.media = await navigator.mediaDevices.getUserMedia({
        audio: { channelCount: 1, echoCancellation: false, noiseSuppression: false, autoGainControl: false },
      });
      if (active !== run) { release(run); return; }
      await run.context.audioWorklet.addModule("/asr/pcm-worklet.js");
      await resumed;
      if (active !== run) return;
      for (const track of run.media.getAudioTracks()) {
        track.onended = () => {
          if (active !== run) return;
          cancel();
          onUpdate({ type: "microphone" });
        };
      }
      run.source = run.context.createMediaStreamSource(run.media);
      run.capture = new AudioWorkletNode(run.context, "capture");
      const mute = run.context.createGain();
      mute.gain.value = 0;
      run.capture.connect(mute).connect(run.context.destination);
      worker.postMessage({ type: "start", id: run.id, rate: run.context.sampleRate, automatic: true });
      run.capture.port.onmessage = ({ data: pcm }) => {
        if (active === run && run.capturing) worker.postMessage({ type: "chunk", id: run.id, pcm }, [pcm.buffer]);
      };
      run.source.connect(run.capture);
      run.capturing = true;
      run.timer = setTimeout(() => {
        cancel();
        onUpdate({ type: "limit" });
      }, 15000);
      onUpdate({ type: "recording" });
    } catch {
      if (active !== run) return;
      cancel();
      onUpdate({ type: "microphone" });
    }
  }

  return { supported, record, cancel };
}
