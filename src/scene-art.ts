import type { ArtSpec } from "./scene.ts";

export type GenerateImage = (spec: ArtSpec, signal: AbortSignal) => Promise<Buffer>;
type Reason = "offline" | "basic" | "timeout" | "failed" | "capacity";
type Asset = { id: string; state: "pending" | "generated" | "fallback"; bytes?: Buffer; reason?: Reason; reserved: number };
const mib = 1024 * 1024;
const pngSignature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

function dimensions(purpose: ArtSpec["purpose"]) {
  return purpose === "background" ? [1536, 1024] : [1024, 1024];
}

function validImage(bytes: Buffer, spec: ArtSpec, limit: number) {
  if (bytes.length < 45 || bytes.length > limit || !bytes.subarray(0, 8).equals(pngSignature)) return false;
  const [width, height] = dimensions(spec.purpose);
  return bytes.readUInt32BE(8) === 13 && bytes.toString("ascii", 12, 16) === "IHDR" &&
    bytes.readUInt32BE(16) === width && bytes.readUInt32BE(20) === height &&
    bytes.toString("ascii", bytes.length - 8, bytes.length - 4) === "IEND";
}

export function openAIImages(model?: string, apiKey?: string): GenerateImage | undefined {
  if (!model || !apiKey) return undefined;
  return async (spec, signal) => {
    const response = await fetch("https://api.openai.com/v1/images/generations", {
      method: "POST", redirect: "error", signal,
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ model, prompt: spec.prompt, n: 1, size: dimensions(spec.purpose).join("x"), output_format: "png",
        background: spec.purpose === "background" ? "opaque" : "transparent", quality: "medium" }),
    });
    if (!response.ok || !response.body) {
      await response.body?.cancel();
      throw new Error("Image request failed");
    }
    const reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    let size = 0;
    try {
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        size += value.length;
        if (size > 8 * mib) throw new Error("Image response too large");
        chunks.push(value);
      }
    } finally {
      await reader.cancel();
    }
    const result = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    const image = result.data?.[0]?.b64_json;
    if (typeof image !== "string" || image.length > Math.ceil(5 * mib / 3) * 4 || !/^[A-Za-z0-9+/]+={0,2}$/.test(image)) {
      throw new Error("Invalid image response");
    }
    return Buffer.from(image, "base64");
  };
}

export function createArtService(generate?: GenerateImage, { timeoutMs = 60_000, limit = 96 * mib, perAsset = 5 * mib } = {}) {
  type Job = { signal: AbortSignal; run: () => Promise<void> };
  let occupied = 0;
  let active = 0;
  let queue: Job[] = [];
  function pump() {
    while (active < 2 && queue.length) {
      const job = queue.shift()!;
      if (job.signal.aborted) continue;
      active++;
      void job.run().finally(() => { active--; pump(); });
    }
  }

  return {
    begin(sceneId: string, specs: ArtSpec[]) {
      const controller = new AbortController();
      const { signal } = controller;
      const assets = new Map<string, Asset>(specs.map(({ id }) => [id, { id, state: "pending", reserved: 0 }]));
      let phase: "preparing" | "settled" | "locked" = "preparing";
      let manifestVersion = 0;
      let disposed = false;
      let timer: ReturnType<typeof setTimeout> | undefined;
      function release(asset: Asset) {
        occupied -= asset.reserved + (asset.bytes?.length ?? 0);
        asset.reserved = 0;
        asset.bytes = undefined;
      }
      function fallback(asset: Asset, reason: Reason) {
        release(asset);
        asset.state = "fallback";
        asset.reason = reason;
      }
      function settleIfDone() {
        if (Array.from(assets.values()).some(asset => asset.state === "pending")) return;
        phase = "settled";
        clearTimeout(timer);
      }
      function cancel() {
        clearTimeout(timer);
        controller.abort();
        queue = queue.filter(job => job.signal !== signal);
      }
      function snapshot() {
        return { sceneId, manifestVersion, phase, assets: Array.from(assets.values(), asset => ({
          assetId: asset.id, state: asset.state, reason: asset.reason,
        })) };
      }
      if (generate) {
        timer = setTimeout(() => {
          if (phase !== "preparing") return;
          cancel();
          for (const asset of assets.values()) if (asset.state === "pending") fallback(asset, "timeout");
          manifestVersion++;
          settleIfDone();
        }, timeoutMs);
        timer.unref();
        for (const spec of specs) {
          const asset = assets.get(spec.id)!;
          queue.push({ signal, async run() {
            if (phase !== "preparing" || signal.aborted) return;
            if (occupied + perAsset > limit) {
              fallback(asset, "capacity");
              manifestVersion++;
              settleIfDone();
              return;
            }
            asset.reserved = perAsset;
            occupied += perAsset;
            try {
              const bytes = await generate(spec, signal);
              if (signal.aborted || disposed || phase !== "preparing") return;
              if (!validImage(bytes, spec, perAsset)) fallback(asset, "failed");
              else {
                release(asset);
                asset.state = "generated";
                asset.bytes = bytes;
                occupied += bytes.length;
              }
            } catch {
              if (signal.aborted || disposed || phase !== "preparing") return;
              fallback(asset, "failed");
            }
            manifestVersion++;
            settleIfDone();
          } });
        }
        pump();
      } else {
        for (const asset of assets.values()) fallback(asset, "offline");
        settleIfDone();
      }
      return {
        snapshot,
        lock(mode: "basic" | "generated", version?: number) {
          if (disposed || phase === "locked" || (mode === "generated" && (phase !== "settled" || manifestVersion !== version))) return false;
          cancel();
          if (mode === "basic") for (const asset of assets.values()) fallback(asset, asset.reason === "offline" ? "offline" : "basic");
          phase = "locked";
          manifestVersion++;
          return true;
        },
        image(id: string, version: number) {
          if (!disposed && phase === "locked" && manifestVersion === version) return assets.get(id)?.bytes;
        },
        dispose() {
          if (disposed) return;
          disposed = true;
          cancel();
          for (const asset of assets.values()) release(asset);
        },
      };
    },
  };
}
export type ArtJob = ReturnType<ReturnType<typeof createArtService>["begin"]>;
