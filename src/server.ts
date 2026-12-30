import { createServer } from "node:http";
import type { IncomingMessage } from "node:http";
import { readFile } from "node:fs/promises";
import { fileURLToPath, pathToFileURL } from "node:url";
import { configurePi } from "./pi.ts";
import { createIslandService } from "./island-service.ts";
import { createPlayground, PlaygroundError } from "./playground.ts";
import { createArtService, openAIImages } from "./scene-art.ts";
import { serveAsrAsset } from "../examples/local-asr/serve-assets.mjs";
import mili from "./mili-assets.json" with { type: "json" };

const assets = new Map([
  ["/", ["index.html", "text/html; charset=utf-8"]],
  ["/island", ["island.html", "text/html; charset=utf-8"]],
  ["/island.css", ["island.css", "text/css; charset=utf-8"]],
  ["/island.js", ["island.js", "text/javascript; charset=utf-8"]],
  ["/island-view.js", ["island-view.js", "text/javascript; charset=utf-8"]],
  ["/island-hd.js", ["island-hd.js", "text/javascript; charset=utf-8"]],
  ["/island-models.js", ["island-models.js", "text/javascript; charset=utf-8"]],
  ["/island-effects.js", ["island-effects.js", "text/javascript; charset=utf-8"]],
  ["/three.module.min.js", ["../node_modules/three/build/three.module.min.js", "text/javascript; charset=utf-8"]],
  ["/three.core.min.js", ["../node_modules/three/build/three.core.min.js", "text/javascript; charset=utf-8"]],
  ["/app.js", ["app.js", "text/javascript; charset=utf-8"]],
  ["/scene.js", ["scene.js", "text/javascript; charset=utf-8"]],
  ["/scene-environment.js", ["scene-environment.js", "text/javascript; charset=utf-8"]],
  ["/scene-objects.js", ["scene-objects.js", "text/javascript; charset=utf-8"]],
  ["/scene-palette.js", ["scene-palette.js", "text/javascript; charset=utf-8"]],
  ["/narrator.js", ["narrator.js", "text/javascript; charset=utf-8"]],
  ["/recognition.js", ["recognition.js", "text/javascript; charset=utf-8"]],
  ["/project.js", ["project.js", "text/javascript; charset=utf-8"]],
  ["/styles.css", ["styles.css", "text/css; charset=utf-8"]],
]);

const appCsp = "default-src 'self'; script-src 'self'; style-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'";
const miliRoot = "/tts/mili/";
const miliAssets = new Set(Object.keys(mili.files));

async function readJSON(request: IncomingMessage) {
  if (request.headers["content-type"] !== "application/json") throw new PlaygroundError("INVALID_INPUT");
  const chunks: Buffer[] = [];
  let bytes = 0;
  for await (const chunk of request) {
    bytes += chunk.length;
    if (bytes > 4096) throw new PlaygroundError("BODY_LIMIT", 413);
    chunks.push(chunk);
  }
  try { return JSON.parse(Buffer.concat(chunks).toString()); }
  catch { throw new PlaygroundError("INVALID_INPUT"); }
}

export function createPlaygroundServer(runtime = configurePi(), art = createArtService(), islandFile=":memory:") {
  const app = createPlayground(runtime.generate, 8000, runtime.discover, { art });
  const island = createIslandService(runtime.island, runtime.mode, islandFile);
  const reaper = setInterval(() => { app.reap(); island.reap(); }, 60_000);
  reaper.unref();
  const server = createServer(async (request, response) => {
    response.setHeader("Cache-Control", "no-store");
    response.setHeader("X-Content-Type-Options", "nosniff");
    response.setHeader("Content-Security-Policy", appCsp);
    response.setHeader("Permissions-Policy", "microphone=(self), camera=()");
    const send = (status: number, body: unknown) => {
      response.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
      response.end(JSON.stringify(body));
    };
    const host = request.headers.host ?? "";
    try {
      if (!/^(127\.0\.0\.1|localhost):\d+$/.test(host) || (request.headers.origin && request.headers.origin !== `http://${host}`)) {
        throw new PlaygroundError("FORBIDDEN", 403);
      }
      const url = new URL(request.url ?? "/", `http://${host}`);
      const { pathname } = url;
      if (request.method === "GET" && pathname === "/favicon.ico") {
        response.writeHead(204);
        response.end();
        return;
      }
      if (request.method === "GET" && await serveAsrAsset(pathname, response)) return;
      if (request.method === "GET" && pathname.startsWith(miliRoot)) {
        const name = pathname.slice(miliRoot.length);
        if (name === "files.json") { send(200, mili.catalog); return; }
        if (!miliAssets.has(name)) { send(404, { code: "NOT_FOUND" }); return; }
        const content = await readFile(new URL(`../.mili-tts/${name}`, import.meta.url)).catch(error => {
          if (error.code !== "ENOENT") throw error;
        });
        if (!content) { send(404, { code: "MILI_ASSET_MISSING" }); return; }
        if (name === "worker.js") {
          response.setHeader("Content-Security-Policy", "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; connect-src 'self'");
        }
        if (name.startsWith("bin/")) response.setHeader("Cache-Control", "private, max-age=31536000, immutable");
        const mime = name.endsWith(".wasm") ? "application/wasm" : name.endsWith(".js") ? "text/javascript; charset=utf-8" :
          name.endsWith(".gguf") ? "application/octet-stream" : "text/plain; charset=utf-8";
        response.writeHead(200, { "Content-Type": mime, "Content-Length": content.length });
        response.end(content);
        return;
      }
      const asset = assets.get(pathname);
      if (request.method === "GET" && asset) {
        const content = await readFile(new URL(`../web/${asset[0]}`, import.meta.url));
        response.writeHead(200, { "Content-Type": asset[1] });
        response.end(content);
        return;
      }
      if (request.method === "POST" && pathname === "/v1/island") {
        send(200, await island.handle(await readJSON(request)));
        return;
      }
      if (request.method === "POST" && pathname === "/v1/sessions") {
        send(201, { ...app.open(), mode: runtime.mode });
        return;
      }
      const sceneRoute = /^\/v1\/sessions\/([a-f0-9-]{36})\/scenes\/([a-f0-9-]{36})\/(art|assets\/([a-z0-9-]{1,40}))$/.exec(pathname);
      if (request.method === "GET" && sceneRoute) {
        const [, id, sceneId, kind, assetId] = sceneRoute;
        if (kind === "art") { send(200, app.art(id, sceneId)); return; }
        const version = url.searchParams.get("v");
        const image = version && /^[0-9]+$/.test(version) ? app.image(id, sceneId, assetId, Number(version)) : undefined;
        if (!image) { send(404, { code: "NOT_FOUND" }); return; }
        response.writeHead(200, { "Content-Type": "image/png", "Content-Length": image.length });
        response.end(image);
        return;
      }
      const route = /^\/v1\/sessions\/([a-f0-9-]{36})(?:\/(actions|stop|walk))?$/.exec(pathname);
      if (route) {
        const [, id, kind] = route;
        if (request.method === "GET" && !kind) { send(200, app.read(id)); return; }
        if (request.method === "POST" && kind === "actions") { send(200, app.action(id, await readJSON(request))); return; }
        if (request.method === "POST" && kind === "walk") { send(200, app.walk(id, await readJSON(request))); return; }
        if (request.method === "POST" && kind === "stop") { send(200, app.stop(id)); return; }
      }
      send(404, { code: "NOT_FOUND" });
    } catch (error) {
      if (error instanceof PlaygroundError) send(error.status, { code: error.code });
      else send(500, { code: "UNAVAILABLE" });
    }
  });
  server.once("close", () => { clearInterval(reaper); app.close(); island.close(); });
  return server;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.env.PORT ?? "4173");
  if (!Number.isInteger(port) || port < 1024 || port > 65535) throw new Error("Invalid port");
  const art = createArtService(openAIImages(process.env.PLAYGROUND_IMAGE_MODEL, process.env.PLAYGROUND_IMAGE_API_KEY));
  const islandFile = process.env.ISLAND_DB ?? fileURLToPath(new URL("../.echo-island.sqlite", import.meta.url));
  createPlaygroundServer(configurePi(process.env.PLAYGROUND_OPENAI_MODEL, process.env.PLAYGROUND_OPENAI_BASE_URL), art, islandFile).listen(port, "127.0.0.1", () => {
    console.log(`AI 学习游乐场（本地原型） http://127.0.0.1:${port}`);
  });
}
