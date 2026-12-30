import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { createServer } from "node:http";
import { pipeline } from "node:stream/promises";

const port = Number(process.env.PORT ?? 4181);
if (!Number.isInteger(port) || port < 1024 || port > 65535) throw new Error("Invalid PORT");
const headers = {
  "Cache-Control": "no-store",
  "Content-Security-Policy": "default-src 'self'; script-src 'self'; style-src 'self'; worker-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
  "Permissions-Policy": "microphone=(self), camera=()",
  "X-Content-Type-Options": "nosniff",
};
const workerCsp = "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; connect-src 'self'";
const types = { html: "text/html; charset=utf-8", css: "text/css; charset=utf-8", js: "text/javascript; charset=utf-8",
  wav: "audio/wav", wasm: "application/wasm", txt: "text/plain; charset=utf-8", onnx: "application/octet-stream" };
const pages = new Set(["index.html", "preview.css", "page.js", "worker.js", "pcm-worklet.js", "greenhouse.wav"]);
const model = new Set(["model.int8.onnx", "tokens.txt"]);

function fileFor(path) {
  const page = path === "/" ? "index.html" : path.slice(1);
  if (pages.has(page)) return `web/${page}`;
  if (path.startsWith("/model/") && model.has(path.slice(7))) return `models/${path.slice(7)}`;
  const vendor = /^\/vendor\/(asr|preloader)\/([a-zA-Z0-9_-]+\.js|prebuilt\/asr\.wasm)$/.exec(path);
  if (vendor) return `node_modules/@sherpaw/${vendor[1]}/dist/${vendor[2]}`;
}

createServer(async (request, response) => {
  for (const [name, value] of Object.entries(headers)) response.setHeader(name, value);
  function fail(code, text) {
    response.writeHead(code, { "Content-Type": "text/plain; charset=utf-8" });
    response.end(text);
  }
  const host = request.headers.host;
  if (host !== `127.0.0.1:${port}` && host !== `localhost:${port}`) { fail(403, "Forbidden"); return; }
  const origin = `http://${host}`;
  if (request.headers.origin && request.headers.origin !== origin) { fail(403, "Forbidden"); return; }
  if (request.method !== "GET") { fail(405, "Method not allowed"); return; }
  try {
    const path = new URL(request.url ?? "/", origin).pathname;
    const asset = fileFor(path);
    if (!asset) { fail(404, "Not found"); return; }
    const url = new URL(asset, import.meta.url);
    const { size } = await stat(url);
    if (asset === "web/worker.js") response.setHeader("Content-Security-Policy", workerCsp);
    response.writeHead(200, { "Content-Type": types[asset.split(".").at(-1)], "Content-Length": size });
    await pipeline(createReadStream(url), response);
  } catch (error) {
    if (!response.headersSent) fail(error.code === "ENOENT" ? 404 : 500, "资源无法加载，请先运行 npm run setup:asr。");
    else response.destroy();
  }
}).listen(port, "127.0.0.1", () => console.log(`本地 ASR 验证页 http://127.0.0.1:${port}/`));
