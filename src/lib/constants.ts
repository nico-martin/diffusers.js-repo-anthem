export const MODELS = {
  lfm3: {
    id: "onnx-community/LFM3-1.7B-ONNX",
    label: "LFM3 1.7B",
    size: "1.1 GB",
    license: "LFM 1.0",
    dtype: "q4f16" as const,
  },
  composer: {
    id: "emb1ter/ACE-Step-v1.5-XL-Turbo-ONNX-WebGPU",
    label: "ACE-Step 1.5 XL Turbo",
    size: "5.42 GB",
    license: "MIT",
  },
  coverDefault: {
    id: "prism-ml/bonsai-image-ternary-4B-mlx-2bit",
    label: "Bonsai Image 2-bit",
    size: "3.9 GB",
    license: "Apache 2.0",
  },
} as const;

export const composers = {
  INT4: { ...MODELS.composer, precision: "4-bit", quality: "standard" },
  INT8: { ...MODELS.composer, precision: "8-bit", size: "7.79 GB", quality: "high" },
  BF16: {
    ...MODELS.composer,
    id: "ACE-Music/acestep-v15-xl-turbo-diffusers",
    precision: "BF16",
    size: "10.8 GB",
  },
} as const;
export type Precision = keyof typeof composers;

export const downloadPlan = (precision: Precision) =>
  [
    { ...MODELS.lfm3, stage: "lyrics", purpose: "Writes lyrics from the README" },
    {
      ...composers[precision],
      stage: "song",
      purpose: `Composes music and vocals · ${composers[precision].precision}`,
    },
    { ...MODELS.coverDefault, stage: "cover", purpose: "Creates the album cover" },
  ] as const;
export const downloadGB = (precision: Precision) =>
  downloadPlan(precision)
    .reduce((sum, row) => sum + parseFloat(row.size), 0)
    .toFixed(1);

export const PRESET_REPOS = [
  "huggingface/transformers.js",
  "huggingface/diffusers.js",
  "huggingface/tokenizers.js",
  "vitejs/vite",
  "torvalds/linux",
] as const;

export const GENRES = [
  "Synthwave",
  "Punk",
  "Sea shanty",
  "80s power ballad",
  "Lo-fi",
  "Country",
  "Eurodance",
  "Musical theatre",
  "Surprise me",
] as const;

export type GenreOption = (typeof GENRES)[number];

// The direct XL Turbo path takes style and tempo in the music caption.
// Keep project keywords in the lyrics.
export const GENRE_STYLES = {
  Synthwave: {
    bpm: 100,
    tags: "retro synthwave, pulsing analog synth bass, shimmering arpeggios, gated snare, lush 1980s pads, dreamy melodic vocals",
  },
  Punk: {
    bpm: 180,
    tags: "fast raw punk rock, hardcore punk, loud heavily distorted electric guitars playing rapid downstroke power chords, gritty electric bass, frantic live drums with a fast skank beat and crashing cymbals, raspy shouted lead vocals, gang shouts on the chorus, sweaty garage band energy",
  },
  "Sea shanty": {
    bpm: 96,
    tags: "traditional maritime sea shanty, unaccompanied call and response, weathered solo voice, boisterous crew singing in unison, stomping feet and handclaps",
  },
  "80s power ballad": {
    bpm: 76,
    tags: "1980s arena rock power ballad, tender piano verses, soaring belted vocals, huge electric guitar chorus, reverberant drums, melodic guitar solo",
  },
  "Lo-fi": {
    bpm: 78,
    tags: "lo-fi hip hop, dusty swung drum loop, mellow Rhodes jazz chords, warm tape saturation, vinyl crackle, intimate laid-back vocals",
  },
  Country: {
    bpm: 112,
    tags: "classic country, acoustic guitar strumming, twangy pedal steel, fiddle fills, train beat, storytelling vocals with a country drawl",
  },
  Eurodance: {
    bpm: 140,
    tags: "1990s eurodance, pounding four-on-the-floor kick, offbeat synth bass, bright rave piano stabs, euphoric saw synth hook, rhythmic rap verses and soaring sung chorus",
  },
  "Musical theatre": {
    bpm: 124,
    tags: "Broadway musical theatre show tune, animated theatrical vocals with crisp diction, lively pit orchestra, brass flourishes, sweeping strings, dramatic ensemble finale",
  },
} satisfies Record<Exclude<GenreOption, "Surprise me">, { bpm: number; tags: string }>;

export const SONG_LENGTHS = [30, 60, 90] as const;
export type SongLength = (typeof SONG_LENGTHS)[number];

export interface VocalLanguageOption {
  code: string;
  label: string;
}

// Supported ACE-Step 1.5 vocal language codes (from acestep/constants.py)
export const VOCAL_LANGUAGES: readonly VocalLanguageOption[] = [
  { code: "en", label: "English (en)" },
  { code: "es", label: "Spanish (es)" },
  { code: "fr", label: "French (fr)" },
  { code: "de", label: "German (de)" },
  { code: "it", label: "Italian (it)" },
  { code: "pt", label: "Portuguese (pt)" },
  { code: "ja", label: "Japanese (ja)" },
  { code: "ko", label: "Korean (ko)" },
  { code: "zh", label: "Chinese (zh)" },
  { code: "yue", label: "Cantonese (yue)" },
  { code: "ru", label: "Russian (ru)" },
  { code: "ar", label: "Arabic (ar)" },
  { code: "hi", label: "Hindi (hi)" },
  { code: "nl", label: "Dutch (nl)" },
  { code: "pl", label: "Polish (pl)" },
  { code: "sv", label: "Swedish (sv)" },
  { code: "tr", label: "Turkish (tr)" },
  { code: "vi", label: "Vietnamese (vi)" },
  { code: "id", label: "Indonesian (id)" },
  { code: "th", label: "Thai (th)" },
  { code: "uk", label: "Ukrainian (uk)" },
  { code: "cs", label: "Czech (cs)" },
  { code: "da", label: "Danish (da)" },
  { code: "fi", label: "Finnish (fi)" },
  { code: "el", label: "Greek (el)" },
  { code: "he", label: "Hebrew (he)" },
  { code: "hu", label: "Hungarian (hu)" },
  { code: "no", label: "Norwegian (no)" },
  { code: "ro", label: "Romanian (ro)" },
  { code: "sk", label: "Slovak (sk)" },
];

export const TECH_PILL_ITEMS = ["Transformers.js", "Diffusers.js", "WebGPU"] as const;

export const SONG_JSON_SCHEMA = {
  type: "object",
  properties: {
    song_title: { type: "string", maxLength: 60 },
    genre: { type: "string" },
    tags: {
      type: "string",
      description: "comma-separated ACE-Step style tags: genre, instruments, mood, vocal type, tempo",
    },
    bpm: { type: "integer", minimum: 60, maximum: 180 },
    lyrics: {
      type: "string",
      description: "lyrics with section tags on their own lines",
    },
    cover_prompt: {
      type: "string",
      description: "album cover scene, no text, no letters",
    },
  },
  required: ["song_title", "genre", "tags", "lyrics", "cover_prompt"],
} as const;
