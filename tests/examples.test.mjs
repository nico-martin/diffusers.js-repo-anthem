import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import { GENRE_STYLES } from "../src/lib/constants.ts";

const examples = JSON.parse(
  await readFile(new URL("../src/lib/examples.json", import.meta.url), "utf8"),
);
for (const [repo, genre] of Object.entries({
  "transformers.js": "Musical theatre",
  "diffusers.js": "Eurodance",
  "tokenizers.js": "Punk",
})) {
  test(`${repo} uses its one-minute ${genre} recording metadata`, async () => {
    const { song, duration, seed, peaks } = examples[repo];
    assert.equal(duration, 60);
    assert.equal(examples[repo].precision, "BF16");
    assert.equal(song.genre, genre);
    assert.equal(song.bpm, GENRE_STYLES[genre].bpm);
    assert.match(song.lyrics, /\[chorus/i);
    assert.ok(Number.isInteger(seed));
    assert.equal(peaks.length, 96);
    assert.ok(peaks.every((value) => value >= 0 && value <= 1));
    for (const ext of ["mp3", "webp"]) {
      const file = await readFile(new URL(`../public/examples/${repo}.${ext}`, import.meta.url));
      assert.ok(file.length > 0);
    }
  });
}
