import { createOnlineRecognizer, initASRModule } from "/vendor/asr/index.js";
import { loadVirtualData } from "/vendor/preloader/index.js";

let active;
const ready = Promise.all([
  initASRModule(),
  asset("/model/model.int8.onnx").then(response => response.arrayBuffer()),
  asset("/model/tokens.txt").then(response => response.text()),
]).then(([module, model, tokens]) => {
  loadVirtualData({ module, virtualData: { "model.onnx": model, "tokens.txt": tokens } });
  const recognizer = createOnlineRecognizer(module, {
    type: 2,
    featConfig: { sampleRate: 16000, featureDim: 80 },
    modelConfig: { zipformer2Ctc: { model: "/model.onnx" }, tokens: "/tokens.txt", numThreads: 1, debug: 0 },
    decodingMethod: "greedy_search",
    enableEndpoint: 0,
  });
  postMessage({ type: "ready" });
  return recognizer;
});
ready.catch(() => postMessage({ type: "unavailable" }));

async function asset(path) {
  const response = await fetch(path);
  if (!response.ok) throw new Error(`Asset unavailable: ${path}`);
  return response;
}

function feed(recognizer, run, samples) {
  run.stream.acceptWaveform(run.rate, samples);
  while (recognizer.isReady(run.stream)) recognizer.decode(run.stream);
}

function finish(recognizer, run) {
  // Supply the model's right context immediately when capture stops.
  feed(recognizer, run, new Float32Array(Math.round(run.rate * 0.8)));
  run.stream.inputFinished();
  while (recognizer.isReady(run.stream)) recognizer.decode(run.stream);
  return recognizer.getResult(run.stream).text.trim();
}

function readPcm(bytes) {
  const view = new DataView(bytes);
  if (view.getUint16(22, true) !== 1 || view.getUint16(34, true) !== 16 ||
      view.getUint32(24, true) !== 16000 || view.getUint32(36) !== 0x64617461) {
    throw new Error("Unsupported sample format");
  }
  return Float32Array.from(new Int16Array(bytes, 44), sample => sample / 32768);
}

self.onmessage = async ({ data: message }) => {
  const { type, id } = message;
  try {
    const recognizer = await ready;
    if (type === "sample") {
      const audio = readPcm(await asset("/greenhouse.wav").then(response => response.arrayBuffer()));
      const run = { rate: 16000, stream: recognizer.createStream() };
      try {
        for (let offset = 0; offset < audio.length; offset += 640) {
          feed(recognizer, run, audio.subarray(offset, offset + 640));
        }
        postMessage({ type: "text", id, text: finish(recognizer, run) });
      } finally {
        run.stream.free();
      }
    } else if (type === "start") {
      active?.stream.free();
      active = { id, rate: message.rate, stream: recognizer.createStream() };
    } else if (active?.id === id) {
      if (type === "chunk") feed(recognizer, active, message.pcm);
      if (type === "finish" || type === "cancel") {
        const run = active;
        active = undefined;
        try {
          if (type === "finish") postMessage({ type: "text", id, text: finish(recognizer, run) });
        } finally {
          run.stream.free();
        }
      }
    }
  } catch {
    if (active?.id === id) {
      active.stream.free();
      active = undefined;
    }
    postMessage({ type: "error", id });
  }
};
