import { execFile } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { mkdir, mkdtemp, readFile, rename, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const release = "sherpa-onnx-streaming-zipformer-small-ctc-zh-int8-2025-04-01";
const url = `https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/${release}.tar.bz2`;
const archiveSize = 21_264_113;
const archiveSha256 = "b3b309f7ce4a737195fcc6963ea19b0653a7d3401580af5ae0d3e284cbb71f0b";
const files = [
  { name: "model.int8.onnx", size: 26_342_340, sha256: "68c9c943840f7d9cf3e8a4970ba50f404feb5277f611fa82b7e72267786fa84a" },
  { name: "tokens.txt", size: 13_366, sha256: "6fed8c6c248516f38e7faa19404b57413e8ce259f1cbc1fa4aebc86eac32fdfd" },
];
const root = fileURLToPath(new URL("./models/", import.meta.url));
const sha256 = bytes => createHash("sha256").update(bytes).digest("hex");
const matches = (bytes, size, hash) => bytes?.length === size && sha256(bytes) === hash;
const run = promisify(execFile);

async function download() {
  const response = await fetch(url, { signal: AbortSignal.timeout(90_000) });
  if (!response.ok || !response.body) {
    await response.body?.cancel();
    throw new Error(`无法下载 Zipformer 模型 (${response.status})`);
  }
  let length = 0;
  const chunks = [];
  for await (const chunk of response.body) {
    length += chunk.length;
    if (length > archiveSize) throw new Error("模型归档超过预期大小");
    chunks.push(chunk);
  }
  const bytes = Buffer.concat(chunks, length);
  if (!matches(bytes, archiveSize, archiveSha256)) throw new Error("模型归档校验失败");
  return bytes;
}

async function install() {
  const existing = await Promise.all(files.map(async ({ name, size, sha256: hash }) => {
    const bytes = await readFile(join(root, name)).catch(error => {
      if (error.code !== "ENOENT") throw error;
    });
    return matches(bytes, size, hash);
  }));
  if (existing.every(Boolean)) return;

  const staging = await mkdtemp(join(tmpdir(), "playground-zipformer-"));
  try {
    const archive = join(staging, "model.tar.bz2");
    await writeFile(archive, await download());
    await mkdir(root, { recursive: true });
    for (const { name, size, sha256: hash } of files) {
      // Extract only the known file to stdout. Archive paths never write to disk.
      const { stdout } = await run("tar", ["-xjOf", archive, `./${release}/${name}`], { encoding: "buffer", maxBuffer: size + 1024 });
      if (!matches(stdout, size, hash)) throw new Error(`模型文件校验失败 ${name}`);
      const dest = join(root, name);
      const temporary = `${dest}.tmp-${randomUUID()}`;
      try {
        await writeFile(temporary, stdout, { flag: "wx" });
        await rename(temporary, dest);
      } finally {
        await rm(temporary, { force: true });
      }
    }
  } finally {
    await rm(staging, { recursive: true, force: true });
  }
}

await install();
console.log("本地 ASR 模型已校验并就绪。");
