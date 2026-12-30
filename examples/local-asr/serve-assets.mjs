import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { pipeline } from "node:stream/promises";

const files = new Map([
  ["worker.js", "web/worker.js"],
  ["pcm-worklet.js", "web/pcm-worklet.js"],
  ["model/model.int8.onnx", "models/model.int8.onnx"],
  ["model/tokens.txt", "models/tokens.txt"],
]);
const mime = {
  js: "text/javascript; charset=utf-8",
  txt: "text/plain; charset=utf-8",
  onnx: "application/octet-stream",
  wasm: "application/wasm",
};

export async function serveAsrAsset(pathname, response) {
  if (!pathname.startsWith("/asr/")) return false;
  const name = pathname.slice("/asr/".length);
  const vendor = /^vendor\/(asr|preloader)\/([a-zA-Z0-9_-]+\.js|prebuilt\/asr\.wasm)$/.exec(name);
  const file = files.get(name) ?? (vendor && `node_modules/@sherpaw/${vendor[1]}/dist/${vendor[2]}`);
  try {
    if (!file) {
      response.writeHead(404);
      response.end();
      return true;
    }
    const url = new URL(file, import.meta.url);
    const { size } = await stat(url);
    if (name === "worker.js") {
      response.setHeader("Content-Security-Policy", "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; connect-src 'self'");
    }
    response.writeHead(200, { "Content-Type": mime[file.split(".").at(-1)], "Content-Length": size });
    await pipeline(createReadStream(url), response);
  } catch (error) {
    if (response.headersSent) response.destroy();
    else {
      response.writeHead(error.code === "ENOENT" ? 404 : 500, { "Content-Type": "text/plain; charset=utf-8" });
      response.end("本地语音资源无法加载，请检查 npm run setup:asr。");
    }
  }
  return true;
}
