import type { PartialSongDraft, SongSpec } from "./types";
import { GENRE_STYLES, type GenreOption } from "./constants.ts";

/**
 * Unescape a partial JSON string value safely as tokens stream in.
 */
function extractPartialJsonStringField(raw: string, key: string): string | undefined {
  const keyPattern = new RegExp(`"${key}"\\s*:\\s*"`);
  const match = keyPattern.exec(raw);
  if (!match) return undefined;

  let i = match.index + match[0].length;
  let out = "";

  while (i < raw.length) {
    const ch = raw[i];
    if (ch === "\\") {
      if (i + 1 >= raw.length) break;
      const next = raw[i + 1];
      if (next === "n") out += "\n";
      else if (next === "r") out += "\r";
      else if (next === "t") out += "\t";
      else if (next === '"') out += '"';
      else if (next === "\\") out += "\\";
      else if (next === "/") out += "/";
      else if (next === "u" && i + 5 < raw.length) {
        const hex = raw.slice(i + 2, i + 6);
        const code = Number.parseInt(hex, 16);
        if (!Number.isNaN(code)) {
          out += String.fromCharCode(code);
          i += 4;
        }
      } else {
        out += next;
      }
      i += 2;
      continue;
    }
    if (ch === '"') break;
    out += ch;
    i++;
  }

  return out;
}

export function extractPartialSong(rawStream: string): PartialSongDraft {
  return {
    raw: rawStream,
    song_title: extractPartialJsonStringField(rawStream, "song_title"),
    genre: extractPartialJsonStringField(rawStream, "genre"),
    tags: extractPartialJsonStringField(rawStream, "tags"),
    lyrics: extractPartialJsonStringField(rawStream, "lyrics"),
  };
}

function extractJsonObjectString(text: string): string | null {
  const trimmed = text.trim();

  // Prefer fenced JSON block if present
  const fenceMatch = /```(?:json)?\s*([\s\S]*?)```/i.exec(trimmed);
  const candidate = fenceMatch ? fenceMatch[1].trim() : trimmed;

  const firstBrace = candidate.indexOf("{");
  const lastBrace = candidate.lastIndexOf("}");
  if (firstBrace === -1 || lastBrace === -1 || lastBrace <= firstBrace) {
    return null;
  }
  return candidate.slice(firstBrace, lastBrace + 1);
}

export function hasChorusTag(lyrics: string): boolean {
  return /^\s*\[chorus(?:\s+\d+)?(?:\s*-\s*[^\]\n]+)?\]/im.test(lyrics);
}

export function hasAnySectionTag(lyrics: string): boolean {
  return /^\s*\[[A-Za-z][^\]]{1,40}\]/m.test(lyrics);
}

export function parseAndValidateSong(raw: string, selection: GenreOption): SongSpec | null {
  const jsonStr = extractJsonObjectString(raw);
  if (!jsonStr) return null;

  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(jsonStr) as Record<string, unknown>;
  } catch {
    // Attempt minor repair for trailing commas
    try {
      const repaired = jsonStr.replace(/,\s*([}\]])/g, "$1");
      parsed = JSON.parse(repaired) as Record<string, unknown>;
    } catch {
      return null;
    }
  }

  const song_title = typeof parsed.song_title === "string" ? parsed.song_title.trim().slice(0, 60) : "";
  const generatedGenre = typeof parsed.genre === "string" ? parsed.genre.trim() : "";
  const genre = selection === "Surprise me" ? generatedGenre || "Synthwave" : selection;
  const preset = selection === "Surprise me" ? null : GENRE_STYLES[selection];
  const generatedTags = typeof parsed.tags === "string" ? parsed.tags.trim() : "";
  const tags = preset?.tags ?? [genre, generatedTags].filter(Boolean).join(", ");
  // LFM3 sometimes appends its art direction as a final song section.
  const lyrics = typeof parsed.lyrics === "string"
    ? parsed.lyrics.replace(/\r\n/g, "\n").split(/^\s*\[cover[ _]prompt\]/im, 1)[0].trim()
    : "";
  const cover_prompt = typeof parsed.cover_prompt === "string" ? parsed.cover_prompt.trim() : "";

  const rawBpm = typeof parsed.bpm === "number" ? parsed.bpm : Number(parsed.bpm);
  const bpm = preset?.bpm ?? (Number.isFinite(rawBpm) ? Math.max(60, Math.min(180, Math.round(rawBpm))) : 118);

  if (!song_title || (!preset && !generatedTags) || !lyrics || !cover_prompt) {
    return null;
  }

  // Validation rule from spec 5.2 & 8: must have at least one chorus tag
  if (!hasChorusTag(lyrics)) {
    return null;
  }

  return {
    song_title,
    genre,
    tags,
    bpm,
    lyrics,
    cover_prompt,
  };
}

export interface LyricSection {
  tag: string | null;
  lines: string[];
}

export function parseLyricsSections(lyrics: string): LyricSection[] {
  const rawLines = lyrics.replace(/\r\n/g, "\n").split("\n");
  const sections: LyricSection[] = [];
  let current: LyricSection | null = null;

  for (const rawLine of rawLines) {
    const line = rawLine.trim();
    if (!line) continue;

    const tagMatch = /^(\[[^\]]+\])$/.exec(line);
    if (tagMatch) {
      current = { tag: tagMatch[1], lines: [] };
      sections.push(current);
      continue;
    }

    if (!current) {
      current = { tag: null, lines: [] };
      sections.push(current);
    }
    current.lines.push(line);
  }

  return sections.filter((s) => s.tag !== null || s.lines.length > 0);
}
