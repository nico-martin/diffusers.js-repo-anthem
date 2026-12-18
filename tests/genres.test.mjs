import assert from "node:assert/strict";
import test from "node:test";
import { GENRES, GENRE_STYLES } from "../src/lib/constants.ts";
import { parseAndValidateSong } from "../src/lib/partialJson.ts";

const response = JSON.stringify({
  song_title: "Zero deps",
  genre: "Waltz",
  tags: "Tokenizers.js, JS, TS, lightweight",
  bpm: 120,
  lyrics: "[Chorus]\nZero deps!",
  cover_prompt: "A dog tearing paper",
});

for (const genre of GENRES) {
  if (genre === "Surprise me") continue;
  test(`${genre} overrides conflicting model output`, () => {
    const song = parseAndValidateSong(response, genre);
    assert.equal(song.genre, genre);
    assert.equal(song.bpm, GENRE_STYLES[genre].bpm);
    assert.equal(song.tags, GENRE_STYLES[genre].tags);
    assert.doesNotMatch(song.tags, /Tokenizers|lightweight/);
  });
}

test("Punk supplies fast guitar and vocal directions to the composer", () => {
  const song = parseAndValidateSong(response, "Punk");
  assert.equal(song.bpm, 180);
  assert.match(song.tags, /punk rock.*distorted electric guitars.*shouted/i);
});

test("Surprise me includes the model's genre even if its tags omit it", () => {
  const song = parseAndValidateSong(response, "Surprise me");
  assert.equal(song.genre, "Waltz");
  assert.equal(song.bpm, 120);
  assert.match(song.tags, /^Waltz,/);
});
