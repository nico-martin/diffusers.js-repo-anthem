import { useEffect, useRef, useState } from "react";
import { MODELS, composers, type Precision } from "../lib/constants";
import {
  AudioLines,
  Copy,
  Disc3,
  Download,
  Pause,
  Film,
  HardDrive,
  Image,
  LibraryBig,
  PenLine,
  Play,
  RefreshCw,
  Trash2,
  X,
} from "lucide-react";
import { useMediaUrl, type Track } from "../lib/library";
import { formatTime } from "../lib/audio";
import { renderCoverWithOverlay } from "../lib/coverOverlay";
import { exportAnthemVideo } from "../lib/videoExport";
import { CoverArtwork } from "./CoverArtwork";
import styles from "./Library.module.css";

function TrackRow({
  track,
  open,
  current,
  playing,
}: {
  track: Track;
  open: () => void;
  current: boolean;
  playing: boolean;
}) {
  const cover = useMediaUrl(track.cover);
  const Icon = playing ? Pause : Play;
  return (
    <button
      type="button"
      className={styles.row}
      onClick={open}
      aria-current={current}
      aria-label={`${playing ? "Pause" : "Play"} ${track.created ? track.song.song_title : track.repo.repo} ${track.song.genre}`}
    >
      <span className={styles.art}>
        {cover ? (
          <>
            <img src={cover} loading="lazy" alt="" />
            <img src={cover} loading="lazy" alt="" />
          </>
        ) : (
          <Disc3 size={40} />
        )}
      </span>
      <span className={styles.info}>
        <strong>{track.created ? track.song.song_title : track.repo.repo}</strong>
        <span>
          {track.song.genre} <i>·</i> {formatTime(track.duration)}
        </span>
        <small>
          {track.created
            ? `${track.repo.repo} · ${new Date(track.created).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}`
            : "Example"}
        </small>
      </span>
      <span className={styles.play}>
        <Icon size={16} fill="currentColor" />
      </span>
    </button>
  );
}

export function Library({
  tracks,
  onSelect,
  current,
  playing,
}: {
  tracks: Track[];
  onSelect: (id: string) => void;
  current: string;
  playing: boolean;
}) {
  const [filter, setFilter] = useState("All");
  const list = useRef<HTMLDivElement>(null);
  const first = tracks[0]?.id;
  useEffect(() => {
    setFilter("All");
    list.current?.scrollTo(0, 0);
  }, [first]);
  const shown = tracks.filter((t) => filter === "All" || (filter === "Yours" ? t.created : !t.created));
  return (
    <section className={styles.library} id="examples" aria-label="Music library">
      <header>
        <LibraryBig size={21} />
        <h2>Library</h2>
        <span>{tracks.length}</span>
      </header>
      <div className={styles.filters} role="group" aria-label="Filter library">
        {["All", "Yours", "Examples"].map((name) => (
          <button key={name} aria-pressed={filter === name} onClick={() => setFilter(name)}>
            {name}
          </button>
        ))}
      </div>
      <div className={styles.tracks} ref={list}>
        {shown.map((track) => (
          <TrackRow
            key={track.id}
            track={track}
            current={current === track.id}
            playing={playing && current === track.id}
            open={() => onSelect(track.id)}
          />
        ))}
        {!shown.length && (
          <div className={styles.empty}>
            <Disc3 size={44} />
            Your first anthem will appear here.
          </div>
        )}
      </div>
      <p>
        <HardDrive size={15} /> Your tracks are saved in this browser.
      </p>
    </section>
  );
}

async function asBlob(media: string | Blob) {
  if (media instanceof Blob) return media;
  const response = await fetch(media);
  if (!response.ok) throw new Error("Couldn’t load the media file.");
  return response.blob();
}

function download(blob: Blob, name: string) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 5000);
}

interface DialogProps {
  precision: Precision;
  track: Track;
  playing: boolean;
  onToggle: () => void;
  busy: boolean;
  onClose: () => void;
  onRemove: (track: Track) => Promise<void>;
  onVariation: (track: Track, rewrite: boolean) => void;
}

export function TrackDialog({
  precision,
  track,
  busy,
  playing,
  onToggle,
  onClose,
  onRemove,
  onVariation,
}: DialogProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const recording = useRef<AbortController | null>(null);
  const cover = useMediaUrl(track.cover);
  const peaks = track.peaks;
  const [message, setMessage] = useState("");
  const [progress, setProgress] = useState<number | null>(null);
  const { song, repo } = track;
  const slug = `${repo.repo}-${song.genre}`.replace(/[^A-Za-z0-9_.-]+/g, "-");
  const details = { title: song.song_title, genre: song.genre, repoFullName: repo.fullName };
  useEffect(() => {
    const el = dialog.current!;
    // Only the studio is inert; the player remains interactive below the dialog.
    el.show();
    return () => {
      recording.current?.abort();
      el.close();
    };
  }, []);

  async function action(run: () => Promise<void>) {
    setMessage("");
    try {
      await run();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Couldn’t complete that action.");
    }
  }
  async function video() {
    if (!track.cover || !peaks) return;
    const controller = new AbortController();
    recording.current = controller;
    setProgress(0);
    try {
      const webm = await exportAnthemVideo({
        ...details,
        audioBlob: await asBlob(track.audio),
        coverBlob: await asBlob(track.cover),
        waveformPeaks: peaks,
        signal: controller.signal,
        onProgress: setProgress,
      });
      download(webm, `${slug}.webm`);
    } finally {
      setProgress(null);
      recording.current = null;
    }
  }
  const canGenerate = !busy && "gpu" in navigator && progress === null;
  return (
    <div
      className={styles.backdrop}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <dialog ref={dialog} className={styles.dialog} aria-labelledby="track-title">
        {cover && <img className={styles.light} src={cover} alt="" />}
        <div className={styles.sheet}>
          <header>
            <AudioLines size={19} /> <span>{track.created ? "Your anthem" : "Example track"}</span>
            <button aria-label="Close details" onClick={onClose}>
              <X size={20} />
            </button>
          </header>
          <div className={styles.record}>
            <div className={styles.sleeve}>
              {track.created ? (
                <CoverArtwork
                  {...details}
                  coverUrl={cover}
                  generating={!cover && busy}
                  cancelled={!cover && !busy}
                />
              ) : (
                <img src={cover} alt={`${song.song_title} cover`} />
              )}
            </div>
            <div className={styles.now}>
              <h2 id="track-title">{song.song_title}</h2>
              <a href={`https://github.com/${repo.fullName}`} target="_blank" rel="noreferrer">
                {repo.fullName}
              </a>
              <p>
                {song.genre} · {formatTime(track.duration)} · {song.bpm} BPM target ·{" "}
                {track.options.vocalLanguage.toUpperCase()}
              </p>
              <div className={styles.actions}>
                <button onClick={onToggle}>
                  {playing ? <Pause /> : <Play />}
                  {playing ? "Pause" : "Play"}
                </button>
                <button
                  onClick={() =>
                    action(async () =>
                      download(await asBlob(track.audio), `${slug}.${track.created ? "wav" : "mp3"}`),
                    )
                  }
                >
                  <Download />
                  Download {track.created ? "WAV" : "MP3"}
                </button>
                <button
                  disabled={!track.cover}
                  onClick={() =>
                    action(async () => {
                      const blob = await asBlob(track.cover!);
                      download(
                        track.created ? await renderCoverWithOverlay(blob, details) : blob,
                        `${slug}-cover.${track.created ? "png" : "webp"}`,
                      );
                    })
                  }
                >
                  <Image />
                  Download cover
                </button>
                <button
                  disabled={!track.cover || !peaks || progress !== null}
                  onClick={() => action(video)}
                >
                  <Film />
                  Export video
                </button>
                <button
                  onClick={() =>
                    action(async () => {
                      await navigator.clipboard.writeText(
                        `${song.song_title} (${repo.fullName})\n\n${song.lyrics}`,
                      );
                      setMessage("Lyrics copied");
                    })
                  }
                >
                  <Copy />
                  Copy lyrics
                </button>
                <button disabled={!canGenerate} onClick={() => onVariation(track, false)}>
                  <RefreshCw />
                  New take
                </button>
                <button disabled={!canGenerate} onClick={() => onVariation(track, true)}>
                  <PenLine />
                  Rewrite lyrics
                </button>
                {!!track.created && (
                  <button
                    className={styles.remove}
                    disabled={busy || progress !== null}
                    onClick={() => {
                      if (confirm(`Remove “${song.song_title}” from this browser?`))
                        void onRemove(track);
                    }}
                  >
                    <Trash2 />
                    Remove from library
                  </button>
                )}
                <small>
                  New takes use ACE-Step {precision} ({composers[precision].size}). Rewrites also load{" "}
                  {MODELS.lfm3.size} for lyrics. Cached files are reused.
                </small>
              </div>
              {progress !== null && (
                <button className={styles.cancel} onClick={() => recording.current?.abort()}>
                  Stop export · {Math.round(progress * 100)}%
                </button>
              )}
              <span role="status">{message}</span>
            </div>
          </div>
          <details className={styles.lyrics} open>
            <summary>Lyrics</summary>
            <pre>{song.lyrics}</pre>
          </details>
          <details className={styles.lyrics}>
            <summary>Generation details</summary>
            <p>
              ACE-Step 1.5 XL Turbo · {track.options.precision ?? "INT4"} · Seed {track.seed}
            </p>
            <p>{song.tags}</p>
          </details>
        </div>
      </dialog>
    </div>
  );
}
