import assert from "node:assert/strict";
import test from "node:test";
import { once } from "node:events";
import { setTimeout } from "node:timers/promises";
import { createPlaygroundServer } from "../src/server.ts";

test("loopback API serves a complete Pi-backed preview and same-origin ASR assets", async () => {
  const server = createPlaygroundServer();
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  try {
    const address = server.address();
    assert.ok(address && typeof address !== "string");
    const base = `http://127.0.0.1:${address.port}`;
    const post = (path: string, content: unknown, headers = {}) => fetch(`${base}${path}`, {
      method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify(content),
    });
    const home = await fetch(base);
    assert.equal(home.status, 200);
    assert.equal(home.headers.get("permissions-policy"), "microphone=(self), camera=()");
    assert.doesNotMatch(home.headers.get("content-security-policy") ?? "", /wasm-unsafe-eval/);
    assert.match(await home.text(), /AI 学习游乐场/);
    const worker = await fetch(`${base}/asr/worker.js`);
    assert.equal(worker.status, 200);
    assert.match(worker.headers.get("content-security-policy") ?? "", /'wasm-unsafe-eval'/);
    await worker.text();
    assert.equal((await fetch(`${base}/asr/model/unknown`)).status, 404);
    assert.equal((await fetch(`${base}/asr/worker.js`, { headers: { Origin: "https://elsewhere.example" } })).status, 403);
    for (const module of ["scene-palette", "scene-environment", "scene-objects"]) {
      const script = await fetch(`${base}/${module}.js`);
      assert.equal(script.status, 200);
      assert.match(script.headers.get("content-type") ?? "", /text\/javascript/);
      await script.text();
    }
    assert.equal((await post("/v1/sessions", {}, { Origin: "https://elsewhere.example" })).status, 403);
    const response = await post("/v1/sessions", {});
    assert.equal(response.status, 201);
    const session = await response.json();
    assert.equal(session.mode, "offline");
    const path = `/v1/sessions/${session.id}`;
    const send = (type: string, revision: number, payload?: unknown) =>
      post(`${path}/actions`, { type, revision, payload, actionId: type }).then(result => result.json());
    assert.equal((await send("select", 0, { intent: "share", group: 3, reserve: 1 })).state, "confirming");
    assert.equal((await send("confirm", 1)).state, "generating");
    let current;
    for (let attempt = 0; attempt < 40; attempt++) {
      current = await (await fetch(`${base}${path}`)).json();
      if (current.state !== "generating") break;
      await setTimeout(15);
    }
    assert.equal(current?.state, "preview");
    assert.equal(current.challenge.remaining, 7);
    assert.match(current.challenge.goal, /留 1 根/);
    assert.equal((await post(`${path}/stop`, {}).then(result => result.json())).state, "ended");
  } finally {
    server.close();
    await once(server, "close");
  }
});
