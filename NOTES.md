# Implementation Notes (Pre-coding Verification)

**Current composer:** INT4 is the default. INT8 uses `audioQuality: "high"`
(7.79 GB). BF16 uses Diffusers.js `AceStepPipeline` (10.8 GB) with CPU
placement during parallel downloads and model offload during inference.
The default uses `ai-music-js@0.5.0` with `audioQuality: "standard"` and the direct
XL Turbo path. The INT4 text encoder, condition encoder and diffusion transformer
share a 5.42 GB download with the higher-precision support files and FP32 VAE.
The 5.63 GB package manifest includes a 211 MB semantic detokenizer skipped
by direct generation. The music preloader uses the pinned worker's OPFS and
Cache Storage layout. Recheck both stores when upgrading ai-music-js.
Tempo goes in the caption. The audio worker uses ONNX Runtime Web with WASM
fallback for compatible stages. The three 60-second examples use BF16.

Verified against the pinned packages installed in `node_modules`:
- `@huggingface/diffusers@0.0.1-preview.2`
- `@huggingface/transformers@4.4.0-next.1`

## 2.1 `AceStepPipeline` call options, defaults, section tags, and `RawAudio`

Checked in `node_modules/@huggingface/diffusers/index.d.ts` (`AceStepPipelineCallOptions`, `AceStepPipeline`, `RawAudio`) and `index.js`, plus upstream `ACE-Music/acestep-v15-xl-turbo-diffusers` and `ace-step/ACE-Step-1.5`.

- **Supported repo ID:** `"ACE-Music/acestep-v15-xl-turbo-diffusers"` (in `SUPPORTED_MODELS` with `pipeline: "AceStepPipeline"`, ~10.8 GB, MIT license).
- **Exact call options (`AceStepPipelineCallOptions`):**
  - `prompt: string` — style, genre, instruments, mood, vocal type description.
  - `lyrics?: string` — default `""`; structured with section tags on their own lines.
  - `audio_duration?: number` — seconds of audio; default `60` (non-positive values fall back to 60).
  - `vocal_language?: string` — lyrics language code; default `"en"`.
  - `num_inference_steps?: number` — default `8` for the XL Turbo checkpoint.
  - `guidance_scale?: number` — default `7`, **ignored** by XL Turbo because the turbo checkpoint is guidance-distilled.
  - `shift?: number` — schedule shift; default `3`.
  - `bpm?: number` — integer BPM metadata (note: `AceStepPipeline` takes `bpm` as an integer metadata field directly, and throws if `bpm` is not an integer! We pass `bpm: song.bpm` directly as well as including tempo/mood hints in `prompt`).
  - `keyscale?: string`, `timesignature?: string` — optional metadata fields (`"N/A"` when omitted).
  - `generator?: Generator` — e.g. `new Generator().manual_seed(seed)`.
  - `progress_callback?: (stage, step?, total?, detail?) => void` — reports stages (`"text_encoder"`, `"condition_encoder"`, `"transformer"`, `"denoise"`, `"vae"`) and denoising steps as `("denoise", step, total)`.
  - `signal?: AbortSignal` — cancels between stages and denoising steps, rejecting with the signal's reason.
- **Section tags supported by ACE-Step 1.5:**
  - Basic structure: `[Intro]`, `[Verse]`, `[Verse 1]`, `[Verse 2]`, `[Pre-Chorus]`, `[Chorus]`, `[Post-Chorus]`, `[Bridge]`, `[Outro]`, `[Fade Out]`, `[Instrumental]`.
  - Optional concise modifier form: `[Chorus - anthemic]`, `[Bridge - whispered]`. Keep tags short so the model does not sing them.
- **Supported `vocal_language` codes (from ACE-Step 1.5 `acestep/constants.py`):**
  - `en`, `es`, `fr`, `de`, `it`, `pt`, `ja`, `ko`, `zh`, `yue`, `ru`, `ar`, `hi`, `nl`, `pl`, `sv`, `tr`, `vi`, `id`, `th`, `uk`, `cs`, `da`, `fi`, `el`, `he`, `hu`, `no`, `ro`, `sk`, `bg`, `ca`, `hr`, `ht`, `is`, `la`, `lt`, `ms`, `ne`, `pa`, `sa`, `sr`, `sw`, `ta`, `te`, `tl`, `ur`, `az`, `bn`, `fa`, `unknown`.
  - In the UI we default to `"en"` (English) and expose the major supported vocal languages with their ISO codes.
- **Return shape & `RawAudio`:**
  - `await pipe(...)` returns `AudioPipelineOutput` with `{ audios: RawAudio[] }` (`audios[0]` is 48 kHz stereo).
  - `RawAudio` exposes:
    - `audio: Float32Array` (interleaved samples in `[-1, 1]`; also aliased as `data: Float32Array`)
    - `sampling_rate: number` (48000 for ACE-Step 1.5)
    - `channels: number` (2 for ACE-Step 1.5)
    - `toBlob(): Blob` — **synchronous**, returns a 32-bit float WAV `Blob` (note: spec pseudo-code had `await audios[0].toBlob()`, which still works in JS on a non-Promise, but calling `audios[0].toBlob()` synchronously matches the actual type signature).
    - `save(path: string): Promise<void>` — downloads as WAV.

## 2.2 Transformers.js 4.4 structured output, Gemma 4 thinking toggle, streaming & abort

Checked in `node_modules/@huggingface/transformers/src/pipelines/text-generation.js`, `src/generation/logits_process.js`, `src/generation/stopping_criteria.js`, `src/generation/streamers.js`, `src/utils/chat_parsing/response_parser.js`, and `onnx-community/gemma-4-E2B-it-ONNX/tokenizer_config.json`.

- **Contradiction / package reality for structured output:**
  - `@huggingface/transformers@4.4.0-next.1` does **not** implement a constrained-decoding `response_format` / JSON-schema logits processor in `TextGenerationPipeline` or `model.generate()`.
  - What `4.4.0-next.1` adds is automatic `tokenizer.parse_response` / `ResponseParser` support when a tokenizer defines `response_template` (which both `gemma-4-E2B-it-ONNX` and `LFM3-1.7B-ONNX` do). `TextGenerationPipeline` automatically parses the generated assistant message into `{ role, content, reasoning_content?, tool_calls? }`.
  - **How we implement structured JSON output reliably:**
    - Embed the exact JSON schema and strict "respond with valid JSON only, no markdown fences or extra text" instructions in the system prompt.
    - Parse the resulting `content` with a defensive JSON extractor (handles raw JSON or fenced JSON blocks, repairs trailing commas/newlines inside strings if needed), validate all required fields (`song_title`, `genre`, `tags`, `lyrics`, `cover_prompt`), clamp `bpm` to integer `60..180`, and validate that `lyrics` contains at least one chorus tag (`[Chorus]` / `[chorus]`). Retry once if validation fails.
- **Turning thinking off for Gemma 4 (and LFM3):**
  - Both `onnx-community/gemma-4-E2B-it-ONNX` and `onnx-community/LFM3-1.7B-ONNX` check `enable_thinking` inside their Jinja `chat_template`.
  - Pass `tokenizer_encode_kwargs: { enable_thinking: false }` to the `text-generation` pipeline call. `TextGenerationPipeline` forwards `tokenizer_encode_kwargs` directly to `tokenizer.apply_chat_template(messages, chat_template_kwargs)`.
- **Streaming:**
  - Pass `streamer: new TextStreamer(generator.tokenizer, { skip_prompt: true, skip_special_tokens: true, callback_function })` to the pipeline call.
  - Tokens arrive incrementally in `callback_function(text)`. We accumulate the raw stream, throttle UI updates to once per `requestAnimationFrame`, and extract partial fields (title, tags, lyrics) live as the JSON streams in.
- **Abort / stopping during LLM generation:**
  - `Transformers.js` does not take an `AbortSignal` on `generate()`; instead it provides `InterruptableStoppingCriteria` (exported from `@huggingface/transformers`).
  - Pass `stopping_criteria: [stoppingCriteria]` and call `stoppingCriteria.interrupt()` when the user clicks "Stop".

## 2.3 Freeing the LLM GPU memory

Checked in `node_modules/@huggingface/transformers/src/pipelines/_base.js` and `src/models/modeling_utils.js`.

- `await generator.dispose()` calls `await this.model.dispose()`, which iterates `Object.values(this.sessions)` and awaits `session.release?.()` on every ONNX Runtime WebGPU session (`embed_tokens` and `decoder_model_merged` for Gemma 4 text-only; `model` for LFM3).
- Always call `await generator.dispose()` and null out the module-level reference before loading ACE-Step so the ~3.1 GB (Gemma 4) or ~1.1 GB (LFM3) WebGPU memory is released before ACE-Step (~10.8 GB) loads.

## 2.4 Cover model (`BonsaiImage` / `Flux2KleinPipeline` & optional `Ideogram46Pipeline`)

Checked in `node_modules/@huggingface/diffusers/index.d.ts` and `AGENTS.md`.

- **Bonsai Image pipeline class:** `Flux2KleinPipeline` (also auto-dispatched by `DiffusionPipeline.from_pretrained("prism-ml/bonsai-image-ternary-4B-mlx-2bit")`).
  - Repo ID in `SUPPORTED_MODELS`: `"prism-ml/bonsai-image-ternary-4B-mlx-2bit"` (~3.9 GB, Apache 2.0).
  - Good defaults for 4 steps: `height: 1024`, `width: 1024`, `num_inference_steps: 4` (default is already 4; `guidance_scale` is ignored because it is guidance-free).
  - Supports `release_transformer_before_decode: true` (frees the transformer before VAE decode to lower peak VRAM when doing a single cover generation before `dispose()`!) and `device_map: "cpu"` + `enable_model_cpu_offload()` for OOM recovery.
  - `checkAvailability` reads weight headers to verify GPU buffer limits before downloading.
  - Returns `{ images: RawImage[] }`, where `await images[0].toBlob()` returns a PNG `Blob`.
- **Optional Ideogram 4.6 cover:**
  - Pipeline class: `Ideogram46Pipeline` (repo ID `"ideogram-ai/Ideogram-4.6-dev-nf4"`, ~9.7 GB, gated, non-commercial).
  - DMD2 2-step LoRA **is** in `SUPPORTED_MODELS`: `"linoyts/Ideogram-4.6-dev-DMD2-2steps"` (`kind: "lora"`, `pipeline: "Ideogram46Pipeline"`, `weight_names: ["pytorch_lora_weights.safetensors"]`).
  - Load with `{ token }` (user-supplied runtime password field, memory-only), then `await pipe.load_lora_weights("linoyts/Ideogram-4.6-dev-DMD2-2steps")`, and call with `{ prompt, height: 1024, width: 1024, num_inference_steps: 2, generator, signal }`.

## 2.5 Gemma 4 E2B dtype and text-only loading

Checked `onnx-community/gemma-4-E2B-it-ONNX/onnx` file tree and `node_modules/@huggingface/transformers/src/models/session_config.js`.

- Available dtypes in `onnx-community/gemma-4-E2B-it-ONNX`: `fp32` (default), `fp16`, `q4`, `q4f16`, `quantized` (q8).
- Recommended WebGPU dtype: **`"q4f16"`**.
- Because `pipeline("text-generation", ...)` instantiates `Gemma4ForCausalLM`, `Transformers.js` sets `textOnly = true` in `MODEL_SESSION_CONFIG[MODEL_TYPES.ImageAudioTextToText]`, loading only:
  - `onnx/embed_tokens_q4f16.onnx` + `_data` (~1.59 GB)
  - `onnx/decoder_model_merged_q4f16.onnx` + `_data` (~1.52 GB)
  - Total download: ~3.11 GB (skips `vision_encoder` and `audio_encoder`).
- The only lyricist is `onnx-community/LFM3-1.7B-ONNX`, using `dtype: "q4f16"` (`onnx/model_q4f16.onnx_data`, ~1.09 GB). Gemma 4 details above are historical verification for the original spec.
- Note on license: `onnx-community/gemma-4-E2B-it-ONNX` model card lists Apache 2.0 (Gemma 4 license).
