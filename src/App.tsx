import { useMemo, useRef, useState, useSyncExternalStore } from "react";
import {
  BookOpen,
  Download,
  AudioLines,
  Github,
  LockKeyhole,
  Headphones,
  Check,
  Globe2,
  ChevronDown,
  Square,
} from "lucide-react";
import { Button, Chip, Footer, Input, Notice, StageList, StageRow } from "@webai-demos/ui";
import {
  GENRES,
  composers,
  type Precision,
  downloadGB,
  MODELS,
  PRESET_REPOS,
  SONG_LENGTHS,
  VOCAL_LANGUAGES,
  type GenreOption,
  type SongLength,
} from "./lib/constants";
import { formatElapsed } from "./lib/audio";
import { useLibrary } from "./lib/library";
import {
  clearNotice,
  getStagesSnapshot,
  startFullRun,
  stopCurrentRun,
  subscribeStages,
} from "./lib/stages";
import { DownloadNotice } from "./components/DownloadNotice";
import { SoundArt, Wave } from "./components/SoundArt";
import { Library, TrackDialog } from "./components/Library";
import { WaveformPlayer } from "./components/WaveformPlayer";
import { LyricsPanel } from "./components/LyricsPanel";
import { UiShowcase } from "./components/UiShowcase";
import styles from "./App.module.css";

function parseInitialParams() {
  if (typeof window === "undefined") {
    return {
      isUiRoute: false,
      isDemoMode: false,
      repo: "huggingface/diffusers.js",
      genre: "Synthwave" as GenreOption,
      vocalLanguage: "en",
      lengthSeconds: 60 as SongLength,
    };
  }

  const params = new URLSearchParams(window.location.search);
  const isUiRoute =
    import.meta.env.DEV && (window.location.pathname === "/ui" || window.location.hash === "#/ui");
  const isDemoMode = params.get("demo") === "1";

  const repoParam = params.get("repo")?.trim();
  const genreParam = params.get("genre")?.trim().toLowerCase();
  const matchedGenre =
    GENRES.find((g) => g.toLowerCase() === genreParam) ??
    GENRES.find((g) => genreParam && g.toLowerCase().includes(genreParam)) ??
    "Synthwave";

  const langParam = params.get("lang")?.trim().toLowerCase();
  const matchedLang = VOCAL_LANGUAGES.some((l) => l.code === langParam) ? langParam! : "en";

  const lenNum = Number(params.get("length"));
  const matchedLen: SongLength = lenNum === 30 || lenNum === 60 || lenNum === 90 ? lenNum : 60;

  return {
    isUiRoute,
    isDemoMode,
    repo: repoParam || "huggingface/diffusers.js",
    genre: matchedGenre,
    vocalLanguage: matchedLang,
    lengthSeconds: matchedLen,
  };
}

export function App() {
  const initial = useMemo(() => parseInitialParams(), []);
  const [showUiRoute, setShowUiRoute] = useState(initial.isUiRoute);

  const snap = useSyncExternalStore(subscribeStages, getStagesSnapshot);
  const library = useLibrary(snap);
  const page = useRef<HTMLDivElement>(null);

  // Plain form state (never holds pipelines or GPU objects)
  const [repoInput, setRepoInput] = useState(initial.repo);
  const [genre, setGenre] = useState<GenreOption>(initial.genre);
  const [vocalLanguage, setVocalLanguage] = useState(initial.vocalLanguage);
  const [lengthSeconds, setLengthSeconds] = useState<SongLength>(initial.lengthSeconds);
  const [precision, setPrecision] = useState<Precision>("INT4");
  const lyricist = MODELS.lfm3;

  const hasWebGpu = typeof navigator !== "undefined" && "gpu" in navigator;

  if (showUiRoute) {
    return (
      <UiShowcase
        onBack={() => {
          setShowUiRoute(false);
          if (window.location.pathname === "/ui") {
            window.history.pushState({}, "", "/");
          }
        }}
      />
    );
  }

  const handleSubmit = (ev: React.FormEvent) => {
    ev.preventDefault();
    if (snap.running) return;
    page.current?.scrollTo(0, 0);
    void startFullRun({
      repoInput,
      genre,
      vocalLanguage,
      lengthSeconds,
      precision,
    });
  };

  return (
    <div
      className={styles.layout}
      onKeyDown={(e) => {
        if (e.key === "Escape" && library.showDetails) library.setShowDetails(false);
      }}
    >
      <div className={styles.page} ref={page} inert={library.showDetails}>
        <div className={styles.ambientLight} aria-hidden="true" />

        <main className={styles.main}>
          <div className={styles.content}>
            <section className={styles.hero}>
              <div className={styles.wordmark}>
                <Wave />
                <h1 className={styles.displayTitle}>Repo Anthem</h1>
                <Wave right />
              </div>
              <p className={styles.subtitle}>Every repository deserves a theme song.</p>
            </section>
            {library.warning && <Notice tone="warning">{library.warning}</Notice>}
            {!hasWebGpu && (
              <Notice tone="error">
                WebGPU is not available in this browser. Open Repo Anthem in Chrome or Edge on a
                WebGPU-capable device to run the models locally.
              </Notice>
            )}

            {initial.isDemoMode && !snap.hasStarted && (
              <Notice tone="info">
                Demo mode prefilled with {repoInput} ({genre}, {lengthSeconds} s). Click "Write my
                anthem" when you are ready to start.
              </Notice>
            )}

            {/* Input & Options Card */}
            <div className={styles.studio}>
              <form className={styles.inputCard} onSubmit={handleSubmit} hidden={snap.running}>
                <div className={styles.fieldGroup}>
                  <div className={styles.fieldLabel}>
                    <label htmlFor="repo-input">GitHub repository</label>
                    <span className={styles.inputHint}>owner/repo or URL</span>
                    <select
                      aria-label="Try an example"
                      value=""
                      className={styles.mobilePreset}
                      onChange={(event) => setRepoInput(event.target.value)}
                    >
                      <option disabled value="">
                        Try a repo
                      </option>
                      {PRESET_REPOS.map((repo) => (
                        <option key={repo} value={repo}>
                          {repo}
                        </option>
                      ))}
                    </select>
                  </div>
                  <Input
                    id="repo-input"
                    className={styles.repoInput}
                    prefix={<Github size={20} />}
                    mono
                    value={repoInput}
                    disabled={snap.running}
                    onChange={(e) => setRepoInput(e.target.value)}
                    placeholder="https://github.com/owner/repo"
                  />
                  <div className={styles.presets} role="group" aria-label="Preset repositories">
                    <span>Try an example</span>
                    {PRESET_REPOS.map((preset) => (
                      <Chip
                        key={preset}
                        mono
                        selected={repoInput.trim().toLowerCase() === preset.toLowerCase()}
                        disabled={snap.running}
                        onClick={() => setRepoInput(preset)}
                      >
                        {preset.startsWith("huggingface/") && (
                          <img src="/brand/hf-logo.svg" width="16" height="16" alt="" />
                        )}
                        {preset.split("/")[1]}
                      </Chip>
                    ))}
                  </div>
                </div>

                <div className={styles.fieldGroup}>
                  <span className={styles.fieldLabel}>Pick your sound</span>
                  <div className={styles.genres} role="group" aria-label="Genre">
                    {GENRES.map((g) => (
                      <button
                        type="button"
                        key={g}
                        aria-pressed={genre === g}
                        disabled={snap.running}
                        onClick={() => setGenre(g)}
                      >
                        <SoundArt genre={g} />
                        {g}
                        {genre === g && <Check aria-hidden="true" size={16} strokeWidth={2} />}
                      </button>
                    ))}
                  </div>
                </div>

                <div className={styles.optionsGrid}>
                  <div className={styles.fieldGroup}>
                    <label htmlFor="vocal-language" className={styles.fieldLabel}>
                      <span>Vocal language</span>
                    </label>
                    <div className={styles.language}>
                      <Globe2 size={17} />
                      <ChevronDown size={17} />
                      <select
                        id="vocal-language"
                        className={styles.select}
                        value={vocalLanguage}
                        disabled={snap.running}
                        onChange={(e) => setVocalLanguage(e.target.value)}
                      >
                        {VOCAL_LANGUAGES.map((lang) => (
                          <option key={lang.code} value={lang.code}>
                            {lang.label.split(" (")[0]}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className={styles.fieldGroup}>
                    <span className={styles.fieldLabel}>Song length</span>
                    <div className={styles.chipRow} role="group" aria-label="Song length">
                      {SONG_LENGTHS.map((len) => (
                        <Chip
                          key={len}
                          mono
                          selected={lengthSeconds === len}
                          disabled={snap.running}
                          onClick={() => setLengthSeconds(len)}
                        >
                          {len} s
                        </Chip>
                      ))}
                    </div>
                  </div>
                </div>

                <div className={styles.precision}>
                  <span className={styles.fieldLabel}>ACE-Step model</span>
                  <div className={styles.chipRow} role="group" aria-label="ACE-Step model">
                    {(Object.keys(composers) as Precision[]).map((key) => (
                      <Chip
                        key={key}
                        selected={precision === key}
                        disabled={snap.running}
                        onClick={() => setPrecision(key)}
                      >
                        {composers[key].precision}
                      </Chip>
                    ))}
                  </div>
                </div>
                <div className={styles.ctaGroup}>
                  <Button
                    type="submit"
                    variant="hero"
                    disabled={!hasWebGpu || snap.running || !repoInput.trim()}
                  >
                    <AudioLines size={22} strokeWidth={2} />
                    <span>Write my anthem</span>
                  </Button>
                  <p
                    className={styles.privacyLine}
                    title="Only public repo details and the README are fetched from GitHub."
                  >
                    <span>
                      <LockKeyhole size={14} /> Runs in your browser
                    </span>
                    <span>
                      <Download size={14} /> First download: ~{downloadGB(precision)} GB
                    </span>
                    <a href="#examples">
                      <Headphones size={15} /> Library
                    </a>
                  </p>
                </div>
              </form>
              {snap.running && (
                <section className={styles.work}>
                  <div className={styles.stageHeader}>
                    <h2>{snap.repoInfo?.fullName ?? snap.lastOptions?.repoInput}</h2>
                    <Button variant="secondary" onClick={stopCurrentRun}>
                      <Square size={14} />
                      Stop
                    </Button>
                  </div>
                  <StageList>
                    <StageRow
                      {...snap.stages.readme}
                      icon={<BookOpen size={16} />}
                      elapsedLabel={
                        snap.stages.readme.elapsedMs !== null
                          ? formatElapsed(snap.stages.readme.elapsedMs)
                          : undefined
                      }
                    />
                  </StageList>
                  <DownloadNotice stages={snap.stages} precision={precision} />
                  {(snap.lyricsDraft || snap.song) && (
                    <LyricsPanel
                      streaming={snap.activeStage === "lyrics"}
                      draft={snap.lyricsDraft}
                      song={snap.song}
                      onCopyLyrics={() => void navigator.clipboard.writeText(snap.song?.lyrics ?? "")}
                    />
                  )}
                </section>
              )}
              <Library
                tracks={library.tracks}
                current={library.current.id}
                playing={library.playing}
                onSelect={library.playTrack}
              />
            </div>
            {/* Inline notice for errors or CPU offload warnings */}
            {snap.notice && (
              <Notice tone={snap.notice.tone}>
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    gap: 12,
                    alignItems: "center",
                  }}
                >
                  <span>{snap.notice.message}</span>
                  <Button variant="ghost" onClick={clearNotice}>
                    Dismiss
                  </Button>
                </div>
              </Notice>
            )}

            {!snap.running && <DownloadNotice precision={precision} />}
          </div>
        </main>

        <Footer
          links={[
            { label: "Transformers.js", href: "https://github.com/huggingface/transformers.js" },
            { label: "Diffusers.js", href: "https://github.com/huggingface/diffusers.js" },
            { label: "ai-music-js", href: "https://github.com/Emb1ter/ai-music-js" },
          ]}
        >
          WebGPU models: {lyricist.label} ({lyricist.license}), ACE-Step 1.5 XL Turbo {precision} (MIT),
          Bonsai Image (Apache 2.0).
        </Footer>
      </div>
      <WaveformPlayer
        track={library.current}
        playing={library.playing}
        setPlaying={library.setPlaying}
        skip={library.skip}
        detailsOpen={library.showDetails}
        onDetails={() => library.setShowDetails(!library.showDetails)}
      />
      {library.showDetails && (
        <TrackDialog
          key={library.current.id}
          track={library.current}
          precision={precision}
          busy={snap.running}
          playing={library.playing}
          onToggle={() => library.setPlaying(!library.playing)}
          onClose={() => library.setShowDetails(false)}
          onRemove={library.remove}
          onVariation={(source, rewrite) => {
            library.setShowDetails(false);
            library.setPlaying(false);
            setRepoInput(source.repo.fullName);
            setGenre(source.options.genre);
            setVocalLanguage(source.options.vocalLanguage);
            setLengthSeconds(source.options.lengthSeconds);
            page.current?.scrollTo(0, 0);
            void startFullRun({ ...source.options, precision }, { source, rewrite });
          }}
        />
      )}
    </div>
  );
}

export default App;
