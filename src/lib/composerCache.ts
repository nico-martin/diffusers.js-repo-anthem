import type { RequiredAsset } from "ai-music-js";
import { composers, type Precision } from "./constants.ts";

// ai-music-js 0.5.0 keys both stores by the shared text encoder revision.
// Its worker opens OPFS weights by filename and smaller files by request URL.
export function directAssets(assets: RequiredAsset[]) {
  // No semantic codes are supplied when semanticPlanning is disabled.
  return assets.filter((asset) => asset.group !== "audio-code-detokenizer");
}

export function composerCacheName(assets: RequiredAsset[]) {
  const encoder = assets.find((asset) => asset.group === "text-encoder");
  const revision = encoder?.url.match(/\/resolve\/([a-f0-9]{40})\//)?.[1];
  if (!revision) throw new Error("Missing ACE-Step cache revision");
  return `ai-music-js-${revision.slice(0, 8)}`;
}

export async function prepareMusic(
  precision: Precision,
  signal: AbortSignal,
  report: (loaded: number, total: number) => void,
) {
  if (precision === "BF16") {
    const { AceStepPipeline } = await import("@huggingface/diffusers");
    const { id, size } = composers.BF16;
    signal.throwIfAborted();
    const availability = await AceStepPipeline.checkAvailability(id);
    signal.throwIfAborted();
    if (!availability.ok) throw new Error(availability.reason || "Cannot load ACE-Step BF16.");
    const components = new Map<string, number>();
    const total = parseFloat(size) * 1e9;
    return AceStepPipeline.from_pretrained(id, {
      device_map: "cpu",
      signal,
      progress_callback(event) {
        if (signal.aborted || event.phase !== "download" || event.loaded == null) return;
        components.set(event.component ?? "weights", event.loaded);
        report(
          Math.min(
            total,
            [...components.values()].reduce((a, b) => a + b, 0),
          ),
          total,
        );
      },
    });
  }
  const { getRequiredAssets } = await import("ai-music-js");
  const assets = directAssets(getRequiredAssets({ audioQuality: composers[precision].quality }));
  const name = composerCacheName(assets);
  const total = assets.reduce((sum, asset) => sum + asset.bytes, 0);
  const root = await navigator.storage.getDirectory();
  const dir = await root.getDirectoryHandle(name, { create: true });
  const cache = await caches.open(name);
  let loaded = 0;

  // One streaming request at a time for music, alongside the other two models.
  for (const asset of assets) {
    signal.throwIfAborted();
    const { fileName, bytes } = asset;
    const request = new Request(asset.url, { credentials: "omit", signal });
    if (asset.role === "weights") {
      const handle = await dir.getFileHandle(fileName, { create: true });
      if ((await handle.getFile()).size !== bytes) {
        const response = await fetch(request);
        if (!response.ok || !response.body) throw new Error(`Cannot download ${fileName}`);
        let received = 0;
        let lastReport = 0;
        const meter = new TransformStream<Uint8Array, Uint8Array>({
          transform(chunk, controller) {
            received += chunk.byteLength;
            if (received > bytes) throw new Error(`Unexpected size for ${fileName}`);
            if (performance.now() - lastReport > 100) {
              lastReport = performance.now();
              report(loaded + received, total);
            }
            controller.enqueue(chunk);
          },
          flush() {
            if (received !== bytes) throw new Error(`Incomplete download for ${fileName}`);
          },
        });
        // pipeTo aborts the temporary write on cancellation or a size mismatch.
        await response.body.pipeThrough(meter).pipeTo(await handle.createWritable(), { signal });
      }
    } else {
      const cached = await cache.match(request);
      if (!cached || (await cached.blob()).size !== bytes) {
        const response = await fetch(request);
        if (!response.ok) throw new Error(`Cannot download ${fileName}`);
        const blob = await response.blob();
        if (blob.size !== bytes) throw new Error(`Incomplete download for ${fileName}`);
        await cache.put(request, new Response(blob));
      }
    }
    loaded += bytes;
    report(loaded, total);
  }
}
