import { createServer } from "node:http";
import type { IncomingMessage } from "node:http";
import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { configurePi } from "./pi.ts";
import { createPlayground, PlaygroundError } from "./playground.ts";

const assets = new Map([
  ["/", ["index.html", "text/html; charset=utf-8"]],
  ["/app.js", ["app.js", "text/javascript; charset=utf-8"]],
  ["/styles.css", ["styles.css", "text/css; charset=utf-8"]],
]);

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

export function createPlaygroundServer(runtime = configurePi()) {
  const app = createPlayground(runtime.generate, 8000, runtime.discover);
  return createServer(async (request, response) => {
    response.setHeader("Cache-Control", "no-store");
    response.setHeader("X-Content-Type-Options", "nosniff");
    response.setHeader("Content-Security-Policy", "default-src 'self'; script-src 'self'; style-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
    response.setHeader("Permissions-Policy", "microphone=(), camera=()");
    const send = (status: number, body: unknown) => {
      response.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
      response.end(JSON.stringify(body));
    };
    const host = request.headers.host ?? "";
    try {
      if (!/^(127\.0\.0\.1|localhost):\d+$/.test(host) || (request.headers.origin && request.headers.origin !== `http://${host}`)) {
        throw new PlaygroundError("FORBIDDEN", 403);
      }
      const pathname = new URL(request.url ?? "/", `http://${host}`).pathname;
      const asset = assets.get(pathname);
      if (request.method === "GET" && asset) {
        const content = await readFile(new URL(`../web/${asset[0]}`, import.meta.url));
        response.writeHead(200, { "Content-Type": asset[1] });
        response.end(content);
        return;
      }
      if (request.method === "POST" && pathname === "/v1/sessions") {
        send(201, { ...app.open(), mode: runtime.mode });
        return;
      }
      const route = /^\/v1\/sessions\/([a-f0-9-]{36})(?:\/(actions|stop))?$/.exec(pathname);
      if (route) {
        const [, id, kind] = route;
        if (request.method === "GET" && !kind) { send(200, app.read(id)); return; }
        if (request.method === "POST" && kind === "actions") { send(200, app.action(id, await readJSON(request))); return; }
        if (request.method === "POST" && kind === "stop") { send(200, app.stop(id)); return; }
      }
      send(404, { code: "NOT_FOUND" });
    } catch (error) {
      if (error instanceof PlaygroundError) send(error.status, { code: error.code });
      else send(500, { code: "UNAVAILABLE" });
    }
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.env.PORT ?? "4173");
  if (!Number.isInteger(port) || port < 1024 || port > 65535) throw new Error("Invalid port");
  createPlaygroundServer(configurePi(process.env.PLAYGROUND_OPENAI_MODEL, process.env.PLAYGROUND_OPENAI_BASE_URL)).listen(port, "127.0.0.1", () => {
    console.log(`AI 学习游乐场（本地原型） http://127.0.0.1:${port}`);
  });
}
