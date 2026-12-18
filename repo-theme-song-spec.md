# Spec: "Repo Anthem" (Your repo's theme song)

A demo that combines Transformers.js and Diffusers.js. The user pastes a GitHub repo and picks a genre. A small LLM running in the browser reads the README and writes a song: title, style tags and lyrics with section tags. ACE-Step 1.5 then turns that into a full track, and a text-to-image model makes the cover art. Everything runs locally on WebGPU. The only network request besides model downloads is fetching the public README.

**What the demo should show:** the two libraries working together (Transformers.js structured output feeding Diffusers.js), how fast ACE-Step is, and handing GPU memory from one model to the next in a single tab. The output has to be fun enough that people share their own repo's song.

---

## 1. Stack and constraints

- Vite + TypeScript + React (`pnpm create vite --template react-ts`), managed with pnpm.
- React notes:
  - Keep all pipelines, abort controllers and GPU-backed objects in a module-level stage runner (e.g. `src/lib/stages.ts`), never in React state. The runner exposes stage status through a small store (zustand or `useSyncExternalStore`).
  - Start loading only from click handlers, never from `useEffect`, so StrictMode can't trigger a second download.
  - Keep only plain data in state: lyrics JSON, WAV and cover blob URLs. Revoke a URL when a new one replaces it.
  - Throttle streamed LLM tokens into state (e.g. once per animation frame), so React doesn't re-render on every token.
  - Draw the waveform and the video-export canvas imperatively through refs.
- `@huggingface/diffusers`, pinned with `--save-exact` to the current `preview` version.
- `@huggingface/transformers` at `4.4.0-next.1` or later (needed for structured output and the response parser), also pinned exactly.
- Browser-only. Requires WebGPU and HTTPS or localhost.
- Follow Diffusers.js `AGENTS.md`:
  - Use repo IDs from `SUPPORTED_MODELS` only.
  - Call `checkAvailability` before downloading.
  - Load only after a user action, with progress shown.
  - Run one call at a time per pipeline.
  - Use Python argument names in one options object.
  - Call `dispose()` when done.
  - Never hard-code or store an HF token.

## 2. Verify before coding

Look these up and record the answers in `NOTES.md` before writing code:

1. **`AceStepPipeline` call options:** exact names for the style/tags prompt, lyrics, duration, vocal language, steps and guidance. Find the defaults for the XL Turbo checkpoint, and the supported section tags (`[verse]`, `[chorus]`, `[bridge]`, `[intro]`, `[outro]`, ...). Also check the return shape (`audios`) and how `RawAudio` exposes sample rate, channels and `toBlob()`.
2. **Transformers.js 4.4 structured output:** how to pass a JSON schema to `text-generation` or `generate`, how to turn thinking off for Gemma 4, and how streaming works together with structured output (`TextStreamer`).
3. **Freeing the LLM:** the right way to release its GPU memory (`generator.dispose()` or `model.dispose()`) so ACE-Step's ~10.8 GB fits afterwards.
4. **Cover model:** the `BonsaiImage` pipeline class name (or `DiffusionPipeline.from_pretrained` auto-dispatch) and good defaults for 4 steps.
5. **Gemma 4 E2B dtype** for WebGPU in that ONNX repo (likely `q4f16`).

If anything below contradicts what you find, the package wins. Note it in `NOTES.md`.

## 3. Models (loaded one after another, never all at once)

| Stage | Library | Repo ID | Size | License |
|---|---|---|---|---|
| Lyricist | Transformers.js | `onnx-community/gemma-4-E2B-it-ONNX` | small (check) | Gemma terms |
| Song | Diffusers.js `AceStepPipeline` | `ACE-Music/acestep-v15-xl-turbo-diffusers` | ~10.8 GB | MIT |
| Cover | Diffusers.js | `prism-ml/bonsai-image-ternary-4B-mlx-2bit` | ~3.9 GB | Apache 2.0 |
| Cover (optional, in-image typography) | Diffusers.js `Ideogram46Pipeline` | `ideogram-ai/Ideogram-4.6-dev-nf4` | ~9.7 GB | gated, non-commercial |

Fallback lyricist: `onnx-community/LFM3-1.7B-ONNX`, selectable in settings.

**Memory plan:**

```
LLM: load → generate → dispose
  ↓
ACE-Step: load → generate → dispose
  ↓
Cover: load → generate → dispose
```

Show the current stage in the UI. Keep finished outputs (lyrics JSON, WAV blob, cover blob) in memory as plain data, never as GPU objects. Browsers don't report GPU memory, so explain on the landing page that the demo needs a high-end GPU.

## 4. User flow

1. **Input**
   - A text field that accepts `https://github.com/owner/repo` or `owner/repo`.
   - Preset chips for one-click tries: `huggingface/transformers.js`, `huggingface/diffusers.js`, `huggingface/tokenizers.js`, plus two popular non-HF repos.
2. **Options**
   - **Genre chips:** Synthwave, Punk, Sea shanty, 80s power ballad, Lo-fi, Country, Eurodance, Musical theatre, "Surprise me".
   - **Vocal language:** English by default, plus the languages ACE-Step supports (from section 2.1).
   - **Length:** 30, 60 or 90 s; 60 s by default.
3. **"Write my anthem"** (first click starts the downloads). Stages run in order, each with its own progress row:
   - **Reading the README:** fetch it.
   - **Writing lyrics:** the LLM streams the lyrics live into the lyrics panel.
   - **Composing:** ACE-Step runs, with step progress.
   - **Painting the cover:** the cover is generated. It can run while the song already plays.
4. **Result**
   - A player card: cover art with the song title and repo name as an HTML overlay, play/pause, a waveform with a progress line (drawn from the decoded PCM), and the lyrics next to it, grouped by section.
   - **Actions:** "Download WAV", "Download cover", "New take" (same lyrics, new seed, re-run ACE-Step only), "Rewrite lyrics" (re-run the LLM, then the song), "Try another repo".

## 5. Stage details

### 5.1 Fetching the README

- `GET https://api.github.com/repos/{owner}/{repo}` for the description, topics, primary language and star count (unauthenticated, CORS works, 60 requests per hour per IP).
- `GET https://api.github.com/repos/{owner}/{repo}/readme` with `Accept: application/vnd.github.raw` for the README text.
- **Clean the text before prompting:** strip badges, images, HTML tags, code blocks (keep only the first line of each as a hint), tables and link URLs (keep the link text). Truncate to about 6,000 characters.
- **Error states:** repo not found, rate limited ("GitHub says slow down, try again in a few minutes"), empty README (fall back to the description and topics).

### 5.2 Lyricist (Transformers.js)

- `pipeline("text-generation", "onnx-community/gemma-4-E2B-it-ONNX", { device: "webgpu", dtype: /* per 2.5 */ })`. Thinking off.
- Structured output with this JSON schema:

```json
{
  "type": "object",
  "properties": {
    "song_title": { "type": "string", "maxLength": 60 },
    "genre": { "type": "string" },
    "tags": { "type": "string", "description": "comma-separated ACE-Step style tags: genre, instruments, mood, vocal type, tempo" },
    "bpm": { "type": "integer", "minimum": 60, "maximum": 180 },
    "lyrics": { "type": "string", "description": "lyrics with section tags on their own lines" },
    "cover_prompt": { "type": "string", "description": "album cover scene, no text, no letters" }
  },
  "required": ["song_title", "genre", "tags", "lyrics", "cover_prompt"]
}
```

- **System prompt, in short:** You write funny, affectionate theme songs about software projects. Use concrete details from the README: what the project does, its features, its API names and its quirks. Lyrics must fit the chosen length: about 2 verses + chorus for 60 s, 1 verse + chorus for 30 s, and add a bridge for 90 s. Use only the section tags from section 2.1. Keep lines short and singable. The chorus mentions the project name. Lyrics are in `{vocal language}`.
- **User message:** the repo name, description, topics, language, genre (or "pick the funniest fitting genre" for Surprise me), length, and the cleaned README.
- **Streaming:** show the raw lyrics text appearing as it's generated (parse the partial JSON for the `lyrics` field, or show the raw stream in a monospace "draft" view and switch to the formatted view when done). Watching the lyrics get written is part of the fun.
- **Validation:** check that the lyrics have at least one chorus tag. If they don't, retry once with the same input. Then call dispose (section 2.3).

### 5.3 Song (Diffusers.js)

```ts
import { AceStepPipeline, Generator } from "@huggingface/diffusers";

const id = "ACE-Music/acestep-v15-xl-turbo-diffusers";
const avail = await AceStepPipeline.checkAvailability(id);
if (!avail.ok) return showError(avail.reason);

const pipe = await AceStepPipeline.from_pretrained(id, { progress_callback });
const { audios } = await pipe({
  prompt: `${song.tags}, ${song.bpm} bpm`,   // names per 2.1
  lyrics: song.lyrics,
  audio_duration: lengthSeconds,             // name per 2.1
  vocal_language: language,                  // name per 2.1
  generator: new Generator().manual_seed(seed),
  signal: controller.signal,
});
const wav = await audios[0].toBlob();
await pipe.dispose();
```

Treat this as pseudo-code for the flagged names. Keep the seed so "New take" can change it on purpose. ACE-Step is fast once loaded, so on a "New take" don't dispose the pipeline: keep it alive until the cover stage needs the memory, or until the user clicks "Rewrite lyrics".

### 5.4 Cover

- **Default:** Bonsai Image (Apache 2.0), 1024×1024, 4 steps. Prompt: `{cover_prompt}, album cover art, {genre} aesthetic, bold composition, no text, no letters`.
- **Typography is not done by the model.** The song title and `owner/repo` go on top as HTML/CSS text, so the spelling is always correct. Use a genre-specific type treatment (8 presets: a chrome gradient for synthwave, a ransom-note collage for punk, a weathered serif for sea shanty, and so on).
- **Optional "Ideogram cover" toggle** in settings: asks the user for their HF token at runtime (password field, kept in memory only, never in localStorage) and generates the cover with the title rendered in the image (1024×1024, 2 steps with the DMD2 LoRA if `SUPPORTED_MODELS` has it). Label it non-commercial.
- **Export the cover with the overlay:** draw the image plus the text onto a canvas for "Download cover".

## 6. Layout and visual design

- A single page that reads top to bottom: input → stage list → result card.
- **Result card:** a large square cover on the left; the right side has the title, repo and genre, the player and the lyrics. On mobile it's stacked.
- **Stage list:** four rows with an icon, a label and a progress bar. Finished rows collapse to a checkmark with the elapsed time (internal display only, not marketing copy).
- **Look:** playful but clean, like a record-store sleeve. Dark background, and the cover's dominant color sampled to tint the card. One display font for titles and the system font for UI.

## 7. Social / sharing features

- **"Export video"** (nice-to-have, build last): a 1080×1080 canvas showing the cover, the title overlay and an animated waveform/progress bar, recorded with `MediaRecorder` together with the audio (through a WebAudio `MediaStreamDestination`), and downloaded as WebM. Name the file `{repo}-anthem.webm`.
- **"Copy lyrics"** button.
- **Demo mode** (`?demo=1&repo=owner/repo&genre=synthwave`): prefills the form and starts after one click, for clean screen recordings.

## 8. Errors and edge cases

- **WebGPU missing:** clear message.
- **`checkAvailability` not ok:** show `reason`.
- **OOM or lost device at any stage:** dispose everything, reload that stage with `enable_model_cpu_offload()` (Diffusers.js stages), and if it fails again, suggest a 30 s song.
- **Abort:** a "Stop" button during any stage cancels it (`AbortSignal` for Diffusers.js; the stopping criteria or abort signal for Transformers.js, per 2.2) and returns to the input state, keeping finished outputs.
- **Bad lyrics** (empty, or no section tags): retry once, then show "The lyricist got stage fright, try again".
- Call `dispose()` on all live pipelines on `pagehide`.

## 9. Copy rules

- No em-dashes anywhere in UI copy.
- No speed numbers or speedup claims in the UI.
- Friendly and a bit cheeky. Examples: "Write my anthem", "Reading the README", "Writing lyrics", "Composing", "Painting the cover", "New take", "Rewrite lyrics".
- Privacy line under the input: "Runs in your browser. Only the public README is fetched from GitHub."
- Footer: "Made with Transformers.js and Diffusers.js on WebGPU. Models: Gemma 4, ACE-Step 1.5 (MIT), Bonsai Image (Apache 2.0)." Link to both repos.

## 10. Deliverable checklist

- [ ] `NOTES.md` answering every item in section 2
- [ ] Nothing loads before the first click; `checkAvailability` before each Diffusers.js download
- [ ] README fetch + cleaning, with error states for not found, rate limit and empty README
- [ ] Structured lyrics JSON from Gemma 4 E2B, streamed visibly, validated and retried once
- [ ] LLM disposed before ACE-Step loads; only one large model on the GPU at a time
- [ ] ACE-Step song with genre tags, lyrics, length and vocal language; WAV download
- [ ] "New take" re-runs ACE-Step only, with a new seed
- [ ] Bonsai cover + HTML title overlay; cover download includes the overlay
- [ ] Optional Ideogram toggle with a runtime-only token
- [ ] Player with waveform, lyrics grouped by section
- [ ] Stop/abort at every stage
- [ ] OOM recovery with CPU offload
- [ ] `?demo=1` prefill mode
- [ ] (Nice-to-have) WebM export
- [ ] Copy follows section 9; licenses in the footer
- [ ] Tested in Chrome stable with the three HF preset repos
