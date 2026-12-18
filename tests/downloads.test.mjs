import assert from "node:assert/strict";
import test from "node:test";
import { getRequiredAssets } from "ai-music-js";
import { composers, downloadGB, downloadPlan } from "../src/lib/constants.ts";
import { composerCacheName, directAssets } from "../src/lib/composerCache.ts";

for (const [precision, quality, suffix, gb] of [
  ["INT4", "standard", "q4", "10.4"],
  ["INT8", "high", "q8", "12.8"],
]) {
  test(`ACE-Step download estimate includes all direct assets for ${precision}`, () => {
    assert.equal(composers[precision].quality, quality);
    const assets = directAssets(
      getRequiredAssets({ origin: "http://localhost", audioQuality: quality }),
    );
    assert.equal(composerCacheName(assets), "ai-music-js-bdabfb56");
    assert.ok(!assets.some((asset) => asset.group === "audio-code-detokenizer"));
    assert.ok(assets.some(({ fileName }) => fileName === `dit_decoder_xl_turbo_${suffix}.onnx`));
    const bytes = assets.reduce((sum, asset) => sum + asset.bytes, 0);
    assert.equal(downloadPlan(precision)[1].size, `${(bytes / 1e9).toFixed(2)} GB`);
    assert.equal(downloadGB(precision), gb);
  });
}
test("BF16 uses the Diffusers checkpoint and its own estimate", () => {
  assert.equal(downloadPlan("BF16")[1].id, "ACE-Music/acestep-v15-xl-turbo-diffusers");
  assert.equal(downloadGB("BF16"), "15.8");
});
