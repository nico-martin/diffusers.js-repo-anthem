import {
  composers,
  GENRE_STYLES,
  MODELS,
  SONG_JSON_SCHEMA,
  VOCAL_LANGUAGES,
  type Precision,
} from "./constants";
import { extractWaveformPeaks, formatBytes } from "./audio";
import { prepareMusic } from "./composerCache";
import type { Track } from "./library";
import { sampleDominantColor } from "./coverOverlay";
import { fetchRepoAndReadme, GitHubFetchError, parseRepoInput } from "./github";
import { extractPartialSong, parseAndValidateSong } from "./partialJson";
import type { RepoInfo, RunOptions, SongSpec, StageId, StageRecord, StoreSnapshot } from "./types";

type DisposablePipe = { dispose: () => Promise<void> };

// Module-level pipeline & controller ownership (never stored in React state)
let llmPipe: (DisposablePipe & Record<string, unknown>) | null = null;
let aceStepPipe: import("ai-music-js").AceStepWebGpu | null = null;
type CoverPipeline = import("@huggingface/diffusers").Flux2KleinPipeline;
let coverPipe: CoverPipeline | null = null;

let activeAbortController: AbortController | null = null;
let activeInterruptCriteria: { interrupt: () => void } | null = null;

// RAF-throttled streaming buffer
let pendingStreamText: string | null = null;
let streamRafId: number | null = null;

const listeners = new Set<() => void>();

function makeInitialStages(precision: Precision = "INT4"): Record<StageId, StageRecord> {
  return {
    readme: {
      id: "readme",
      label: "Reading the README",
      sublabel: "api.github.com",
      status: "pending",
      progress: null,
      detail: "",
      elapsedMs: null,
    },
    lyrics: {
      id: "lyrics",
      label: "Writing lyrics",
      sublabel: MODELS.lfm3.id,
      status: "pending",
      progress: null,
      detail: "",
      elapsedMs: null,
    },
    song: {
      id: "song",
      label: "Composing",
      sublabel: composers[precision].id,
      status: "pending",
      progress: null,
      detail: "",
      elapsedMs: null,
    },
    cover: {
      id: "cover",
      label: "Painting the cover",
      sublabel: MODELS.coverDefault.id,
      status: "pending",
      progress: null,
      detail: "",
      elapsedMs: null,
    },
  };
}

let state: StoreSnapshot = {
  running: false,
  activeStage: null,
  hasStarted: false,
  stages: makeInitialStages(),
  notice: null,
  repoInfo: null,
  lyricsDraft: null,
  song: null,
  songSeed: null,
  audioUrl: null,
  audioBlob: null,
  audioDuration: 0,
  waveformPeaks: null,
  coverUrl: null,
  coverBlob: null,
  coverDominantColor: null,
  coverGenerating: false,
  lastOptions: null,
};

function emit() {
  for (const listener of listeners) {
    listener();
  }
}

function updateState(patch: Partial<StoreSnapshot>) {
  state = { ...state, ...patch };
  emit();
}

function updateStage(id: StageId, patch: Partial<StageRecord>) {
  state = {
    ...state,
    stages: {
      ...state.stages,
      [id]: { ...state.stages[id], ...patch },
    },
  };
  emit();
}

export function subscribeStages(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getStagesSnapshot(): StoreSnapshot {
  return state;
}

function setAudioResult(blob: Blob, duration: number, peaks: Float32Array, seed: number) {
  const prevUrl = state.audioUrl;
  const nextUrl = URL.createObjectURL(blob);
  updateState({
    audioUrl: nextUrl,
    audioBlob: blob,
    audioDuration: duration,
    waveformPeaks: peaks,
    songSeed: seed,
  });
  if (prevUrl) URL.revokeObjectURL(prevUrl);
}

function setCoverResult(blob: Blob, dominantColor: [number, number, number] | null) {
  const prevUrl = state.coverUrl;
  const nextUrl = URL.createObjectURL(blob);
  updateState({
    coverUrl: nextUrl,
    coverBlob: blob,
    coverDominantColor: dominantColor,
    coverGenerating: false,
  });
  if (prevUrl) URL.revokeObjectURL(prevUrl);
}

function clearStreamScheduler() {
  if (streamRafId !== null) {
    cancelAnimationFrame(streamRafId);
    streamRafId = null;
  }
  pendingStreamText = null;
}

function scheduleLyricsDraft(rawText: string) {
  pendingStreamText = rawText;
  if (streamRafId !== null) return;
  streamRafId = requestAnimationFrame(() => {
    streamRafId = null;
    if (pendingStreamText !== null) {
      const text = pendingStreamText;
      pendingStreamText = null;
      updateState({ lyricsDraft: extractPartialSong(text) });
    }
  });
}

function isAbortError(err: unknown): boolean {
  if (!err) return false;
  if (err instanceof DOMException && err.name === "AbortError") return true;
  if (err instanceof Error && (err.name === "AbortError" || /abort|cancel|stopped/i.test(err.message))) {
    return true;
  }
  return false;
}

function isOomOrDeviceLostError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return /out of memory|oom|device lost|devicelost|allocation|createbuffer|storage buffer|maxbuffer|gpu memory|insufficient/i.test(
    msg,
  );
}

function randomSeed(): number {
  const buf = new Uint32Array(1);
  crypto.getRandomValues(buf);
  return buf[0] % 2_147_483_647;
}

async function disposeLlm(): Promise<void> {
  if (!llmPipe) return;
  const pipe = llmPipe;
  llmPipe = null;
  try {
    await pipe.dispose();
  } catch {
    // Best-effort GPU release
  }
}

async function disposeAceStep(): Promise<void> {
  if (!aceStepPipe) return;
  const pipe = aceStepPipe;
  aceStepPipe = null;
  try {
    await pipe.dispose();
  } catch {
    // Best-effort GPU release
  }
}

async function disposeCover(): Promise<void> {
  if (!coverPipe) return;
  const pipe = coverPipe;
  coverPipe = null;
  try {
    await pipe.dispose();
  } catch {
    // Best-effort GPU release
  }
}

export async function disposeAllPipelines(): Promise<void> {
  await Promise.allSettled([disposeLlm(), disposeAceStep(), disposeCover()]);
}

// Release all GPU resources if the tab is navigated away or closed
if (typeof window !== "undefined") {
  window.addEventListener("pagehide", () => {
    activeAbortController?.abort();
    activeInterruptCriteria?.interrupt();
    void disposeAllPipelines();
  });
}

function assertWebGpu(): void {
  if (typeof navigator === "undefined" || !("gpu" in navigator)) {
    throw new Error(
      "WebGPU is not available in this browser. Open Repo Anthem in Chrome or Edge on a WebGPU-capable device.",
    );
  }
}

function buildLyricistMessages(
  repoInfo: RepoInfo,
  genre: RunOptions["genre"],
  vocalLanguageCode: string,
  lengthSeconds: number,
) {
  const langLabel =
    VOCAL_LANGUAGES.find((l) => l.code === vocalLanguageCode)?.label ?? vocalLanguageCode;

  const structureGuide =
    lengthSeconds <= 30
      ? "1 short verse + 1 catchy chorus (around 8 to 12 lines total)."
      : lengthSeconds >= 90
        ? "2 verses + 2 choruses + 1 bridge + short outro (around 24 to 32 lines total)."
        : "2 short verses + 2 choruses (around 16 to 22 lines total).";

  const systemPrompt = [
    "You write funny, affectionate theme songs about open-source software repositories.",
    "Use concrete details from the README: what the project does, its features, its real API or command names, and its quirks.",
    `Lyrics must fit a ${lengthSeconds}-second song: ${structureGuide}`,
    "Use ONLY standard ACE-Step section tags on their own lines: [Intro], [Verse 1], [Verse 2], [Pre-Chorus], [Chorus], [Bridge], [Outro].",
    "Always include at least one [Chorus] section that mentions the project name.",
    "Keep lines short, rhythmic, and singable. No markdown formatting inside lyrics.",
    "For cover_prompt, describe one vivid physical scene that turns a project feature into a visual metaphor. Include the subject, setting, colors and lighting. Avoid computer screens, code, websites, logos, signs, titles and lettering. Do not mention the project by name in cover_prompt.",
    `Write all lyrics in ${langLabel}.`,
    "Return ONLY a single valid JSON object matching this exact JSON Schema, with no markdown code fences and no commentary before or after:",
    JSON.stringify(SONG_JSON_SCHEMA),
  ].join("\n");

  const genreInstruction =
    genre === "Surprise me"
      ? "Pick the funniest, most fitting musical genre for this repository. Use only musical instruments, vocal style, rhythm and mood in tags, never repository keywords."
      : `Genre: ${genre}. Fit the phrasing to ${GENRE_STYLES[genre].bpm} BPM and this arrangement: ${GENRE_STYLES[genre].tags}.`;

  const userPrompt = [
    `Repository: ${repoInfo.fullName}`,
    repoInfo.description ? `Description: ${repoInfo.description}` : "",
    repoInfo.language ? `Primary language: ${repoInfo.language}` : "",
    repoInfo.topics.length > 0 ? `Topics: ${repoInfo.topics.join(", ")}` : "",
    genreInstruction,
    `Target length: ${lengthSeconds} seconds`,
    `Vocal language: ${langLabel}`,
    "",
    "Cleaned README:",
    repoInfo.readmeClean,
  ]
    .filter(Boolean)
    .join("\n");

  return [
    { role: "system", content: systemPrompt },
    { role: "user", content: userPrompt },
  ];
}

async function runReadmeStage(repoInput: string, signal: AbortSignal): Promise<RepoInfo> {
  const started = performance.now();
  const parsed = parseRepoInput(repoInput);
  if (!parsed) {
    throw new GitHubFetchError(
      "invalid",
      'Enter a GitHub repo like "owner/repo" or "https://github.com/owner/repo".',
    );
  }

  updateState({ activeStage: "readme" });
  updateStage("readme", {
    status: "running",
    sublabel: `${parsed.owner}/${parsed.repo}`,
    progress: null,
    detail: "Fetching metadata and README",
    errorMessage: undefined,
  });

  const info = await fetchRepoAndReadme(parsed.owner, parsed.repo, signal);
  if (signal.aborted) throw new DOMException("Stopped", "AbortError");

  updateState({ repoInfo: info });
  updateStage("readme", {
    status: "done",
    progress: 1,
    detail: info.readmeFallbackUsed ? "Used description" : "Ready",
    elapsedMs: performance.now() - started,
  });
  return info;
}

async function runLyricistStage(
  repoInfo: RepoInfo,
  options: RunOptions,
  signal: AbortSignal,
): Promise<SongSpec> {
  assertWebGpu();
  const started = performance.now();
  const modelMeta = MODELS.lfm3;

  updateState({ activeStage: "lyrics", lyricsDraft: null });
  updateStage("lyrics", {
    status: "running",
    label: "Loading lyricist",
    sublabel: modelMeta.id,
    progress: null,
    detail: "Loading lyricist",
    errorMessage: undefined,
  });

  // Ensure no other large pipeline is holding GPU memory before loading the LLM
  await Promise.all([disposeAceStep(), disposeCover()]);

  const transformers = await import("@huggingface/transformers");
  const { pipeline, TextStreamer, InterruptableStoppingCriteria } = transformers;

  if (signal.aborted) throw new DOMException("Stopped", "AbortError");

  const fileTotals = new Map<string, { loaded: number; total: number }>();

  const generator = await pipeline("text-generation", modelMeta.id, {
    env: { fetch: (input, init) => fetch(input, { ...init, signal }) },
    device: "webgpu",
    dtype: modelMeta.dtype,
    progress_callback: (info: {
      status?: string;
      file?: string;
      loaded?: number;
      total?: number;
      progress?: number;
    }) => {
      if (signal.aborted) return;
      if (info.file && typeof info.total === "number" && info.total > 0) {
        fileTotals.set(info.file, {
          loaded: typeof info.loaded === "number" ? info.loaded : 0,
          total: info.total,
        });
        let loadedSum = 0;
        let totalSum = 0;
        for (const entry of fileTotals.values()) {
          loadedSum += entry.loaded;
          totalSum += entry.total;
        }
        if (totalSum > 0) {
          updateStage("lyrics", {
            progress: Math.min(0.99, loadedSum / totalSum),
            detail: `${formatBytes(loadedSum)} / ${formatBytes(totalSum)}`,
          });
        }
      } else if (info.status === "initiate") {
        updateStage("lyrics", { progress: null, detail: "Preparing weights" });
      }
    },
  });

  llmPipe = generator as unknown as DisposablePipe & Record<string, unknown>;

  if (signal.aborted) {
    await disposeLlm();
    throw new DOMException("Stopped", "AbortError");
  }

  const messages = buildLyricistMessages(
    repoInfo,
    options.genre,
    options.vocalLanguage,
    options.lengthSeconds,
  );

  const generateOnce = async (attempt: number): Promise<SongSpec | null> => {
    let streamedRaw = "";
    const stoppingCriteria = new InterruptableStoppingCriteria();
    activeInterruptCriteria = stoppingCriteria;

    const onAbort = () => stoppingCriteria.interrupt();
    signal.addEventListener("abort", onAbort, { once: true });

    updateStage("lyrics", {
      label: "Writing lyrics",
      progress: null,
      detail: attempt === 1 ? "Writing verse and chorus" : "Taking another pass at the lyrics",
    });

    try {
      const streamer = new TextStreamer(generator.tokenizer, {
        skip_prompt: true,
        skip_special_tokens: true,
        callback_function: (chunk: string) => {
          streamedRaw += chunk;
          scheduleLyricsDraft(streamedRaw);
        },
      });

      const output = await generator(messages, {
        max_new_tokens: 900,
        do_sample: true,
        temperature: attempt === 1 ? 0.85 : 0.65,
        top_p: 0.92,
        streamer,
        stopping_criteria: [stoppingCriteria],
        tokenizer_encode_kwargs: { enable_thinking: false },
      });

      clearStreamScheduler();

      if (signal.aborted) {
        throw new DOMException("Stopped", "AbortError");
      }

      const first = Array.isArray(output) ? output[0] : output;
      const generatedChat = (first as { generated_text?: Array<{ content?: string }> } | undefined)
        ?.generated_text;
      const lastMessage = Array.isArray(generatedChat) ? generatedChat[generatedChat.length - 1] : null;
      const finalText =
        typeof lastMessage?.content === "string" && lastMessage.content.trim().length > 0
          ? lastMessage.content
          : streamedRaw;

      updateState({ lyricsDraft: extractPartialSong(finalText) });
      return parseAndValidateSong(finalText, options.genre);
    } finally {
      signal.removeEventListener("abort", onAbort);
      activeInterruptCriteria = null;
      clearStreamScheduler();
    }
  };

  try {
    let song = await generateOnce(1);
    if (!song && !signal.aborted) {
      song = await generateOnce(2);
    }
    if (!song) {
      throw new Error("The lyricist got stage fright, try again.");
    }

    updateState({ song });
    updateStage("lyrics", {
      status: "done",
      progress: 1,
      detail: song.song_title,
      elapsedMs: performance.now() - started,
    });
    return song;
  } finally {
    // Always free LLM GPU memory before ACE-Step loads
    await disposeLlm();
  }
}

async function runComposerStage(
  song: SongSpec,
  options: RunOptions,
  signal: AbortSignal,
  prepared?: import("@huggingface/diffusers").AceStepPipeline,
): Promise<void> {
  assertWebGpu();
  const started = performance.now();
  const modelId = composers[options.precision].id;

  updateState({ activeStage: "song" });
  updateStage("song", {
    status: "running",
    label: "Composing",
    sublabel: modelId,
    progress: null,
    detail: "Checking WebGPU support",
    errorMessage: undefined,
  });

  // Free other large pipelines before loading ACE-Step
  await Promise.all([disposeLlm(), disposeCover()]);

  signal.throwIfAborted();
  const seed = randomSeed();
  const prompt = `${song.tags}, ${song.bpm} BPM, lead vocals`;
  try {
    if (options.precision === "BF16") {
      const { Generator } = await import("@huggingface/diffusers");
      const pipe = prepared;
      if (!pipe) throw new Error("ACE-Step BF16 could not load.");
      signal.throwIfAborted();
      pipe.enable_model_cpu_offload();
      const {
        audios: [audio],
      } = await pipe({
        prompt,
        lyrics: song.lyrics,
        audio_duration: options.lengthSeconds,
        vocal_language: options.vocalLanguage,
        num_inference_steps: 8,
        generator: new Generator().manual_seed(seed),
        signal,
        progress_callback(stage, step, total) {
          if (signal.aborted) return;
          const sampling = stage === "denoise" && step !== undefined && total;
          updateStage("song", {
            progress: sampling ? step / total : null,
            detail: sampling ? `Step ${step} of ${total}` : stage.replace(/_/g, " "),
          });
        },
      });
      signal.throwIfAborted();
      setAudioResult(
        audio.toBlob(),
        audio.audio.length / audio.channels / audio.sampling_rate,
        extractWaveformPeaks(audio.audio, audio.channels),
        seed,
      );
    } else {
      const { AceStepWebGpu } = await import("ai-music-js");
      signal.throwIfAborted();
      aceStepPipe ??= new AceStepWebGpu({
        onUpdate(event) {
          if (event.type === "progress") {
            updateStage("song", { progress: event.progress, detail: event.detail || event.stage });
          }
        },
      });
      const { wav, channels, audioBuffer } = await aceStepPipe.generate({
        audioQuality: composers[options.precision].quality,
        plannerQuality: "turbo",
        semanticPlanning: false,
        sampler: "euler",
        prompt,
        lyrics: song.lyrics,
        durationSeconds: options.lengthSeconds,
        vocalLanguage: options.vocalLanguage,
        seed,
        signal,
      });
      signal.throwIfAborted();
      const peaks = extractWaveformPeaks(channels[0], 1, 96);
      const right = extractWaveformPeaks(channels[1], 1, 96);
      for (let i = 0; i < peaks.length; i++) peaks[i] = Math.max(peaks[i], right[i]);
      setAudioResult(wav, audioBuffer.duration, peaks, seed);
    }

    updateStage("song", {
      status: "done",
      progress: 1,
      detail: "Ready to play",
      elapsedMs: performance.now() - started,
    });
  } finally {
    await disposeAceStep();
  }
}

async function prepareCover(signal: AbortSignal): Promise<CoverPipeline> {
  const { Flux2KleinPipeline } = await import("@huggingface/diffusers");
  const id = MODELS.coverDefault.id;
  signal.throwIfAborted();
  const avail = await Flux2KleinPipeline.checkAvailability(id);
  if (!avail.ok) throw new Error(avail.reason || "Cannot load Bonsai Image.");
  signal.throwIfAborted();
  const components = new Map<string, number>();
  const total = parseFloat(MODELS.coverDefault.size) * 1e9;
  return Flux2KleinPipeline.from_pretrained(id, {
    device_map: "cpu", // Populate the browser cache; defer GPU uploads to cover generation.
    signal,
    progress_callback(event) {
      if (signal.aborted || state.activeStage === "cover" || event.phase !== "download") return;
      if (event.loaded == null) return;
      components.set(event.component ?? "weights", event.loaded);
      const loaded = Array.from(components.values()).reduce((sum, n) => sum + n, 0);
      updateStage("cover", {
        progress: Math.min(0.99, loaded / total),
        detail: `${formatBytes(loaded)} / ${MODELS.coverDefault.size}`,
      });
    },
  });
}

async function runCoverStage(
  song: SongSpec,
  signal: AbortSignal,
  prepared?: CoverPipeline,
): Promise<void> {
  assertWebGpu();
  const started = performance.now();
  const modelId = MODELS.coverDefault.id;

  updateState({ activeStage: "cover", coverGenerating: true });
  updateStage("cover", {
    status: "running",
    label: "Painting the cover",
    sublabel: modelId,
    progress: null,
    detail: "Checking WebGPU support",
    errorMessage: undefined,
  });

  // Ensure LLM and ACE-Step are freed before loading the cover model
  await Promise.all([disposeLlm(), disposeAceStep()]);

  const { Flux2KleinPipeline, Generator } = await import("@huggingface/diffusers");
  if (!prepared) {
    const avail = await Flux2KleinPipeline.checkAvailability(modelId);
    if (!avail.ok) {
      throw new Error(avail.reason || "This device cannot run the cover image model on WebGPU.");
    }
  }

  const executeCover = async (useCpuOffload: boolean) => {
    if (signal.aborted) throw new DOMException("Stopped", "AbortError");
    await disposeCover();

    const compBytes = new Map<string, { loaded: number; total: number }>();
    const onLoadProgress = (ev: {
      phase: string;
      component?: string;
      loaded?: number;
      total?: number | null;
      processed?: number;
    }) => {
      if (signal.aborted) return;
      const comp = ev.component ?? "weights";
      if (
        ev.phase === "download" &&
        typeof ev.loaded === "number" &&
        typeof ev.total === "number" &&
        ev.total > 0
      ) {
        compBytes.set(comp, { loaded: ev.loaded, total: ev.total });
        let loaded = 0;
        let total = 0;
        for (const c of compBytes.values()) {
          loaded += c.loaded;
          total += c.total;
        }
        if (total > 0) {
          updateStage("cover", {
            progress: Math.min(0.99, loaded / total),
            detail: `${formatBytes(loaded)} / ${formatBytes(total)}`,
          });
        }
      } else if (ev.phase === "open") {
        updateStage("cover", {
          progress: null,
          detail: `Loading ${comp.replace(/_/g, " ")}`,
        });
      }
    };

    const seed = randomSeed();

    updateStage("cover", {
      progress: null,
      detail: useCpuOffload ? "Reloading Bonsai with CPU offload" : "Loading Bonsai Image",
    });

    const pipe =
      prepared ??
      (await Flux2KleinPipeline.from_pretrained(modelId, {
        ...(useCpuOffload ? { device_map: "cpu" as const } : {}),
        signal,
        progress_callback: onLoadProgress,
      }));
    prepared = undefined;
    coverPipe = pipe;

    if (useCpuOffload) {
      pipe.enable_model_cpu_offload();
    }

    const prompt = `A full-bleed square illustration in a ${song.genre} aesthetic. ${song.cover_prompt}. Bold composition, a single focal point, detailed lighting, entirely pictorial, no text, no letters.`;

    updateStage("cover", { progress: 0, detail: "Step 0 of 4" });
    const { images } = await pipe({
      prompt,
      height: 1024,
      width: 1024,
      num_inference_steps: 4,
      release_transformer_before_decode: !useCpuOffload,
      generator: new Generator().manual_seed(seed),
      signal,
      progress_callback: (stage, step, total) => {
        if (signal.aborted) return;
        if (stage === "denoise" && typeof step === "number" && typeof total === "number" && total > 0) {
          updateStage("cover", {
            progress: step / total,
            detail: `Step ${step} of ${total}`,
          });
        } else if (stage === "vae") {
          updateStage("cover", { progress: null, detail: "Decoding cover" });
        }
      },
    });

    const blob = await images[0].toBlob();
    const dominant = await sampleDominantColor(blob);
    setCoverResult(blob, dominant);
  };

  try {
    try {
      await executeCover(false);
    } catch (err) {
      if (isAbortError(err) || signal.aborted) throw err;
      if (isOomOrDeviceLostError(err)) {
        await disposeAllPipelines();
        updateState({
          notice: {
            tone: "warning",
            message: "GPU memory got tight while painting the cover. Retrying with CPU offload.",
          },
        });
        try {
          await executeCover(true);
        } catch (retryErr) {
          if (isAbortError(retryErr) || signal.aborted) throw retryErr;
          throw new Error(
            "Ran out of GPU memory while painting the cover. Your song is still ready to play and download.",
          );
        }
      } else {
        throw err;
      }
    }

    updateStage("cover", {
      status: "done",
      progress: 1,
      detail: "Cover ready",
      elapsedMs: performance.now() - started,
    });
  } finally {
    updateState({ coverGenerating: false });
    await disposeCover();
  }
}

function markRemainingCancelled() {
  const order: StageId[] = ["readme", "lyrics", "song", "cover"];
  for (const id of order) {
    if (state.stages[id].status === "running" || state.stages[id].status === "pending") {
      updateStage(id, {
        status: "cancelled",
        progress: null,
        detail: "Stopped",
      });
    }
  }
}

// Attach error handlers immediately: a later stage may finish before the
// lyricist. If preloading fails, let the native loader retry when needed.
async function preload<T>(
  id: "song" | "cover",
  signal: AbortSignal,
  prepare: () => Promise<T>,
): Promise<T | undefined> {
  updateStage(id, {
    status: "running",
    label: "Downloading model",
    progress: 0,
    detail: "Checking cache",
  });
  try {
    const result = await prepare();
    if (!signal.aborted) {
      updateStage(id, { status: "pending", label: "Model ready", progress: 1, detail: "" });
    }
    return result;
  } catch (error) {
    if (!signal.aborted) {
      console.warn(`Could not preload ${id} model`, error);
      updateStage(id, { status: "pending", label: "Will retry loading", progress: null, detail: "" });
    }
    return undefined;
  }
}

export async function startFullRun(
  options: RunOptions,
  variation?: { source: Track; rewrite: boolean },
): Promise<void> {
  if (state.running) return;

  const controller = new AbortController();
  activeAbortController = controller;

  // Revoke prior output URLs when starting a fresh run
  const prevAudio = state.audioUrl;
  const prevCover = state.coverUrl;

  updateState({
    running: true,
    hasStarted: true,
    activeStage: "readme",
    stages: makeInitialStages(options.precision),
    notice: null,
    repoInfo: null,
    lyricsDraft: null,
    song: null,
    songSeed: null,
    audioUrl: null,
    audioBlob: null,
    audioDuration: 0,
    waveformPeaks: null,
    coverUrl: null,
    coverBlob: null,
    coverDominantColor: null,
    coverGenerating: false,
    lastOptions: options,
  });

  if (prevAudio) URL.revokeObjectURL(prevAudio);
  if (prevCover) URL.revokeObjectURL(prevCover);

  let currentStage: StageId = "readme";
  let musicDownload: ReturnType<typeof prepareMusic> | undefined;
  let coverDownload: Promise<CoverPipeline | undefined> | undefined;

  try {
    const { signal } = controller;
    const repoInfo =
      variation && (!variation.rewrite || variation.source.repo.readmeClean)
        ? variation.source.repo
        : await runReadmeStage(options.repoInput, signal);
    signal.throwIfAborted();
    updateState({ repoInfo });
    updateStage("readme", { status: "done", detail: repoInfo.fullName, progress: 1 });

    const loadMusic = () =>
      prepareMusic(options.precision, signal, (loaded, total) => {
        if (signal.aborted) return;
        updateStage("song", {
          progress: loaded / total,
          detail: `${formatBytes(loaded)} / ${composers[options.precision].size}`,
        });
      });
    musicDownload = preload("song", signal, loadMusic);
    if (variation) {
      const { source } = variation;
      currentStage = "cover";
      const cover =
        typeof source.cover === "string"
          ? await fetch(source.cover, { signal: controller.signal }).then((response) => {
              if (!response.ok) throw new Error("Couldn’t load the example artwork.");
              return response.blob();
            })
          : source.cover;
      if (cover) setCoverResult(cover, null);
      updateStage("cover", {
        status: "done",
        label: cover ? "Original artwork" : "No artwork",
        progress: 1,
      });
    } else {
      coverDownload = preload("cover", signal, () => prepareCover(signal));
    }

    currentStage = "lyrics";
    signal.throwIfAborted();
    const song =
      variation && !variation.rewrite
        ? variation.source.song
        : await runLyricistStage(repoInfo, options, signal);
    if (variation && !variation.rewrite) {
      updateState({ song });
      updateStage("lyrics", { status: "done", label: "Original lyrics", progress: 1 });
    }

    currentStage = "song";
    updateState({ activeStage: "song" });
    let music = await musicDownload;
    signal.throwIfAborted();
    musicDownload = undefined;
    if (options.precision === "BF16" && !music) {
      updateStage("song", { status: "running", label: "Loading BF16" });
      music = await loadMusic();
    }
    try {
      await runComposerStage(song, options, signal, music);
    } finally {
      await music?.dispose();
    }
    if (variation) return;

    currentStage = "cover";
    const prepared = await coverDownload;
    signal.throwIfAborted();
    coverDownload = undefined;
    await runCoverStage(song, signal, prepared);
  } catch (err) {
    if (!isAbortError(err) && !controller.signal.aborted) {
      const message = err instanceof Error ? err.message : String(err);
      updateStage(currentStage, {
        status: "error",
        progress: null,
        errorMessage: message,
      });
      updateState({
        notice: { tone: "error", message },
      });
    }
    markRemainingCancelled();
  } finally {
    controller.abort();
    const unusedMusic = await musicDownload;
    if (unusedMusic) await unusedMusic.dispose().catch(() => {});
    const unusedCover = await coverDownload;
    if (unusedCover) await unusedCover.dispose().catch(() => {});
    if (activeAbortController === controller) {
      activeAbortController = null;
    }
    updateState({ running: false, activeStage: null, coverGenerating: false });
  }
}

export function stopCurrentRun(): void {
  activeInterruptCriteria?.interrupt();
  activeAbortController?.abort(new DOMException("Stopped by user", "AbortError"));
}

export async function resetToInput(): Promise<void> {
  stopCurrentRun();
  await disposeAllPipelines();

  const prevAudio = state.audioUrl;
  const prevCover = state.coverUrl;

  updateState({
    running: false,
    activeStage: null,
    hasStarted: false,
    stages: makeInitialStages(),
    notice: null,
    repoInfo: null,
    lyricsDraft: null,
    song: null,
    songSeed: null,
    audioUrl: null,
    audioBlob: null,
    audioDuration: 0,
    waveformPeaks: null,
    coverUrl: null,
    coverBlob: null,
    coverDominantColor: null,
    coverGenerating: false,
  });

  if (prevAudio) URL.revokeObjectURL(prevAudio);
  if (prevCover) URL.revokeObjectURL(prevCover);
}

export function clearNotice(): void {
  updateState({ notice: null });
}
