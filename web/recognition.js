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
          const run = active;
          if (run.detectSpeech && (data.type === "partial" || data.type === "text")) {
            // While A speaks, ignore silence and speaker echo. Keep the same ASR
            // stream for a real interruption so the first words aren't clipped.
            if (!data.text || !run.detectSpeech(data.text)) {
              if (data.type === "text") startStream(run);
              return;
            }
            run.detectSpeech = undefined;
            limit(run);
            run.onUpdate({ type: "speech" });
            if (active !== run) return;
          }
          if (data.type === "partial") run.onUpdate(data);
          if (data.type === "text" || data.type === "error") end(run, data);
        }
      };
    });
    return ready;
  }

  function startStream(run) {
    worker.postMessage({ type: "start", id: run.id, rate: run.context.sampleRate, automatic: true });
  }

  function limit(run) {
    run.timer = setTimeout(() => {
      if (active !== run) return;
      cancel();
      run.onUpdate({ type: "limit" });
    }, 15000);
  }

  async function record(onUpdate, { detectSpeech } = {}) {
    cancel();
    const run = active = { id: ++serial, onUpdate, detectSpeech };
    onUpdate({ type: "loading" });
    try {
      run.context = new AudioContext({ sampleRate: 16000 });
      const resumed = run.context.resume();
      void resumed.catch(() => {});
      if (!await prepare() || active !== run) return;
      onUpdate({ type: "permission" });
      run.media = await navigator.mediaDevices.getUserMedia({
        audio: { channelCount: 1, echoCancellation: !!detectSpeech, noiseSuppression: !!detectSpeech, autoGainControl: false },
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
      startStream(run);
      run.capture.port.onmessage = ({ data: pcm }) => {
        if (active === run && run.capturing) worker.postMessage({ type: "chunk", id: run.id, pcm }, [pcm.buffer]);
      };
      run.source.connect(run.capture);
      run.capturing = true;
      if (!detectSpeech) limit(run);
      onUpdate({ type: "recording" });
    } catch {
      if (active !== run) return;
      cancel();
      onUpdate({ type: "microphone" });
    }
  }

  return { supported, record, cancel };
}
