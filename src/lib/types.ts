import type { StageStatus } from "@webai-demos/ui";
import type { GenreOption, Precision, SongLength } from "./constants";

export interface RepoInfo {
  owner: string;
  repo: string;
  fullName: string;
  description: string;
  topics: string[];
  language: string;
  stars: number;
  readmeClean: string;
  readmeFallbackUsed: boolean;
}

export interface SongSpec {
  song_title: string;
  genre: string;
  tags: string;
  bpm: number;
  lyrics: string;
  cover_prompt: string;
}

export interface PartialSongDraft {
  raw: string;
  song_title?: string;
  genre?: string;
  tags?: string;
  lyrics?: string;
}

export type StageId = "readme" | "lyrics" | "song" | "cover";

export interface StageRecord {
  id: StageId;
  label: string;
  sublabel: string;
  status: StageStatus;
  /** 0..1 or null for indeterminate */
  progress: number | null;
  detail: string;
  elapsedMs: number | null;
  errorMessage?: string;
}

export interface RunOptions {
  precision: Precision;
  repoInput: string;
  genre: GenreOption;
  vocalLanguage: string;
  lengthSeconds: SongLength;
}

export interface StoreSnapshot {
  running: boolean;
  activeStage: StageId | null;
  hasStarted: boolean;
  stages: Record<StageId, StageRecord>;
  notice: { tone: "info" | "warning" | "error"; message: string } | null;
  repoInfo: RepoInfo | null;
  lyricsDraft: PartialSongDraft | null;
  song: SongSpec | null;
  songSeed: number | null;
  audioUrl: string | null;
  audioBlob: Blob | null;
  audioDuration: number;
  waveformPeaks: Float32Array | null;
  coverUrl: string | null;
  coverBlob: Blob | null;
  coverDominantColor: [number, number, number] | null;
  coverGenerating: boolean;
  lastOptions: RunOptions | null;
}
