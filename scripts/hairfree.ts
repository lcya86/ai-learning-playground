import { execFileSync, spawn } from "node:child_process";
import { homedir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

function readProfile() {
  const query = "SELECT settings_config FROM providers WHERE app_type = 'codex' AND lower(name) = 'hairfree' LIMIT 2";
  const rows = JSON.parse(execFileSync("/usr/bin/sqlite3", [
    "-readonly", "-json", join(homedir(), ".cc-switch", "cc-switch.db"), query,
  ], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }) || "[]");
  if (rows.length !== 1) throw new Error("Expected one Hairfree Codex profile.");
  const profile = JSON.parse(rows[0].settings_config);
  const key = profile.auth?.OPENAI_API_KEY;
  const config = typeof profile.config === "string" ? profile.config : "";
  const model = /^\s*model\s*=\s*"([\w.-]+)"\s*$/m.exec(config)?.[1];
  const provider = /^\s*model_provider\s*=\s*"([\w.-]+)"\s*$/m.exec(config)?.[1];
  if (!provider || !model || typeof key !== "string" || !key.trim()) throw new Error("Incomplete Hairfree profile.");
  const block = config.split(/^\s*\[[^\]\r\n]+\]\s*$/m);
  const headers = [...config.matchAll(/^\s*\[([^\]\r\n]+)\]\s*$/gm)];
  const sectionIndex = headers.findIndex(match => match[1] === `model_providers.${provider}`);
  const section = sectionIndex < 0 ? undefined : block[sectionIndex + 1];
  const endpoint = section && /^\s*base_url\s*=\s*"([^"\r\n]+)"\s*$/m.exec(section)?.[1];
  const wire = section && /^\s*wire_api\s*=\s*"([^"\r\n]+)"\s*$/m.exec(section)?.[1];
  if (!endpoint || wire !== "responses") throw new Error("Expected a Hairfree Responses endpoint.");
  const url = new URL(endpoint);
  if (url.origin !== "https://api.deepseek.com" || url.pathname !== "/" || url.username || url.password || url.search || url.hash) {
    throw new Error("Hairfree endpoint differs from the expected DeepSeek endpoint.");
  }
  return { key, model, endpoint: url.origin };
}

try {
  const { key, model, endpoint } = readProfile();
  const child = spawn(process.execPath, [fileURLToPath(new URL("../src/server.ts", import.meta.url))], {
    env: { ...process.env, PORT: process.env.PORT || "4174", OPENAI_API_KEY: key, PLAYGROUND_OPENAI_MODEL: model, PLAYGROUND_OPENAI_BASE_URL: endpoint },
    stdio: "inherit",
  });
  child.on("error", () => { console.error("Could not start the Hairfree prototype."); process.exitCode = 1; });
  child.on("exit", code => { process.exitCode = code ?? 1; });
  process.on("SIGINT", () => child.kill("SIGINT"));
  process.on("SIGTERM", () => child.kill("SIGTERM"));
} catch {
  console.error("Could not load the local Hairfree Codex profile. Verify the selected model, key and DeepSeek Responses endpoint in CC Switch.");
  process.exitCode = 1;
}
