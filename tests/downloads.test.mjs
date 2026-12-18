import assert from "node:assert/strict";
import test from "node:test";
import { downloadGB, downloadPlan, MODELS } from "../src/lib/constants.ts";

test("The only composer is the BF16 Diffusers.js checkpoint", () => {
  const music = downloadPlan.filter(({ stage }) => stage === "song");
  assert.equal(music.length, 1);
  assert.equal(music[0].id, "ACE-Music/acestep-v15-xl-turbo-diffusers");
  assert.match(music[0].label, /BF16/);
  assert.equal(music[0].size, "10.8 GB");
});

test("First download includes lyrics, music and artwork", () => {
  assert.deepEqual(
    downloadPlan.map(({ id }) => id),
    [MODELS.lfm3.id, MODELS.composer.id, MODELS.coverDefault.id],
  );
  assert.equal(downloadGB, "15.8");
});
