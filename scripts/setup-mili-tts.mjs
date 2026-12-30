import { createHash, randomUUID } from "node:crypto";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import manifest from "../src/mili-assets.json" with { type: "json" };

const root = new URL("../.mili-tts/", import.meta.url);
const checksum = bytes => createHash("sha256").update(bytes).digest("hex");
const matches = (bytes, entry) => bytes.length === entry.size && checksum(bytes) === entry.sha256;

for (const [name, entry] of Object.entries(manifest.files)) {
  const destination = fileURLToPath(new URL(name, root));
  const existing = await readFile(destination).catch(error => {
    if (error.code !== "ENOENT") throw error;
  });
  if (existing && matches(existing, entry)) continue;
  const response = await fetch(entry.url, { redirect: "error", signal: AbortSignal.timeout(90_000) });
  if (!response.ok || !response.body) {
    await response.body?.cancel();
    throw new Error(`无法下载 ${name} (${response.status})`);
  }
  const reader = response.body.getReader();
  const chunks = [];
  let length = 0;
  try {
    for (;;) {
      const part = await reader.read();
      if (part.done) break;
      length += part.value.length;
      if (length > entry.size) throw new Error(`文件大小不匹配 ${name}`);
      chunks.push(part.value);
    }
  } finally {
    await reader.cancel();
  }
  const bytes = Buffer.concat(chunks, length);
  if (!matches(bytes, entry)) throw new Error(`文件校验失败 ${name}`);
  await mkdir(dirname(destination), { recursive: true });
  const temporary = `${destination}.tmp-${randomUUID()}`;
  try {
    await writeFile(temporary, bytes, { flag: "wx" });
    await rename(temporary, destination);
  } finally {
    await rm(temporary, { force: true });
  }
  console.log(`已下载并校验 ${name}`);
}
console.log("Mili TTS 苏晴音色和普通话前端已就绪。");
