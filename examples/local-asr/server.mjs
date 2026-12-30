import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { createServer } from "node:http";
import { pipeline } from "node:stream/promises";
import { serveAsrAsset } from "./serve-assets.mjs";

const port = Number(process.env.PORT ?? 4181);
if (!Number.isInteger(port) || port < 1024 || port > 65535) throw new Error("Invalid PORT");
const headers = {
  "Cache-Control": "no-store",
  "Content-Security-Policy": "default-src 'self'; script-src 'self'; style-src 'self'; worker-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
  "Permissions-Policy": "microphone=(self), camera=()",
  "X-Content-Type-Options": "nosniff",
};
const types = { html: "text/html; charset=utf-8", css: "text/css; charset=utf-8", js: "text/javascript; charset=utf-8",
  wav: "audio/wav" };
const pages = new Set(["index.html", "preview.css", "page.js", "greenhouse.wav"]);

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
    if (await serveAsrAsset(path, response)) return;
    const page = path === "/" ? "index.html" : path.slice(1);
    if (!pages.has(page)) { fail(404, "Not found"); return; }
    const url = new URL(`web/${page}`, import.meta.url);
    const { size } = await stat(url);
    response.writeHead(200, { "Content-Type": types[page.split(".").at(-1)], "Content-Length": size });
    await pipeline(createReadStream(url), response);
  } catch (error) {
    if (!response.headersSent) fail(error.code === "ENOENT" ? 404 : 500, "资源无法加载，请先运行 npm run setup:asr。");
    else response.destroy();
  }
}).listen(port, "127.0.0.1", () => console.log(`本地 ASR 验证页 http://127.0.0.1:${port}/`));
