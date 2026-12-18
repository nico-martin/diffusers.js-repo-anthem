import { useCallback, useEffect, useRef, useState } from "react";
import {
  ChevronDown,
  ChevronUp,
  Disc3,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Square,
  Volume2,
  VolumeX,
} from "lucide-react";
import { useMediaUrl, type Track } from "../lib/library";
import { formatTime } from "../lib/audio";
import styles from "./WaveformPlayer.module.css";

export interface WaveformPlayerProps {
  track: Track;
  playing: boolean;
  setPlaying: (value: boolean) => void;
  skip: (step: number) => void;
  onDetails: () => void;
  detailsOpen: boolean;
}

const blank = new Float32Array(96);
export function WaveformPlayer({
  track,
  playing: isPlaying,
  setPlaying,
  skip,
  onDetails,
  detailsOpen,
}: WaveformPlayerProps) {
  const cover = useMediaUrl(track.cover);
  const peaks = track.peaks ?? blank;
  const durationHint = track.duration;
  const [error, setError] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);

  const [isMuted, setIsMuted] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(durationHint);

  const progressRef = useRef(0);
  const draggingRef = useRef(false);

  const drawWaveform = useCallback(
    (progress: number) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      const dpr = window.devicePixelRatio || 1;
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      const targetW = Math.round(rect.width * dpr);
      const targetH = Math.round(rect.height * dpr);
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, rect.width, rect.height);

      const count = peaks.length;
      const step = rect.width / count;
      const barWidth = Math.max(2, step * 0.62);
      const padY = 4;
      const usableH = rect.height - padY * 2;
      const clampedProgress = Math.max(0, Math.min(1, progress));
      const playheadX = clampedProgress * rect.width;

      const grad = ctx.createLinearGradient(0, 0, rect.width, 0);
      grad.addColorStop(0, "#FF4D8D");
      grad.addColorStop(0.28, "#C26BFF");
      grad.addColorStop(0.55, "#4FB3FF");
      grad.addColorStop(0.8, "#F6E3B4");
      grad.addColorStop(1, "#FFD21E");

      for (let i = 0; i < count; i++) {
        const x = i * step + (step - barWidth) / 2;
        const h = Math.max(4, peaks[i] * usableH);
        const y = padY + (usableH - h) / 2;
        const barCenter = x + barWidth / 2;

        ctx.fillStyle = barCenter <= playheadX ? grad : "#88899f";
        ctx.beginPath();
        ctx.roundRect(x, y, barWidth, h, barWidth / 2);
        ctx.fill();
      }

      // 2px HF yellow playhead per design-spec section 11
      ctx.fillStyle = "#FFD21E";
      const lineX = Math.max(1, Math.min(rect.width - 2, playheadX - 1));
      ctx.fillRect(lineX, 2, 2, rect.height - 4);

      ctx.restore();
    },
    [peaks],
  );

  // The same audio element stays mounted while the page or details dialog changes.
  useEffect(() => {
    const audio = audioRef.current!;
    const url = typeof track.audio === "string" ? track.audio : URL.createObjectURL(track.audio);
    audio.src = url;
    setError(false);
    setCurrentTime(0);
    setDuration(durationHint);
    progressRef.current = 0;
    return () => {
      audio.pause();
      audio.removeAttribute("src");
      audio.load();
      if (typeof track.audio !== "string") URL.revokeObjectURL(url);
    };
  }, [track.audio, durationHint]);

  useEffect(() => {
    const audio = audioRef.current!;
    if (!isPlaying) {
      audio.pause();
      return;
    }
    let active = true;
    setError(false);
    void audio.play().catch(() => {
      if (active) {
        setPlaying(false);
        setError(true);
      }
    });
    return () => {
      active = false;
    };
  }, [track.audio, isPlaying, setPlaying]);

  // Redraw on resize
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      drawWaveform(progressRef.current);
    });
    ro.observe(el);
    drawWaveform(progressRef.current);
    return () => ro.disconnect();
  }, [drawWaveform]);

  // Smooth RAF playhead updates while playing
  useEffect(() => {
    if (!isPlaying) return;
    let rafId = 0;
    const loop = () => {
      const audio = audioRef.current;
      if (audio) {
        const dur =
          Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : durationHint;
        const p = dur > 0 ? audio.currentTime / dur : 0;
        progressRef.current = p;
        setCurrentTime(audio.currentTime);
        drawWaveform(p);
      }
      rafId = requestAnimationFrame(loop);
    };
    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying, durationHint, drawWaveform]);

  const togglePlay = () => setPlaying(!isPlaying);

  const toggleMute = () => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.muted = !audio.muted;
    setIsMuted(audio.muted);
  };

  const seekToClientX = (clientX: number) => {
    const wrap = wrapRef.current;
    const audio = audioRef.current;
    if (!wrap || !audio) return;
    const rect = wrap.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    const dur = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : durationHint;
    if (dur > 0) {
      audio.currentTime = ratio * dur;
      setCurrentTime(audio.currentTime);
      progressRef.current = ratio;
      drawWaveform(ratio);
    }
  };

  const handleKeyDown = (ev: React.KeyboardEvent<HTMLDivElement>) => {
    const audio = audioRef.current;
    if (!audio) return;
    const dur = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : durationHint;
    if (ev.key === " " || ev.key === "Enter") {
      ev.preventDefault();
      void togglePlay();
    } else if (ev.key === "ArrowRight" || ev.key === "End") {
      ev.preventDefault();
      audio.currentTime = ev.key === "End" ? dur : Math.min(dur, audio.currentTime + 5);
      const p = dur > 0 ? audio.currentTime / dur : 0;
      progressRef.current = p;
      setCurrentTime(audio.currentTime);
      drawWaveform(p);
    } else if (ev.key === "ArrowLeft" || ev.key === "Home") {
      ev.preventDefault();
      audio.currentTime = ev.key === "Home" ? 0 : Math.max(0, audio.currentTime - 5);
      const p = dur > 0 ? audio.currentTime / dur : 0;
      progressRef.current = p;
      setCurrentTime(audio.currentTime);
      drawWaveform(p);
    }
  };

  return (
    <section className={styles.dock} aria-label="Music player">
      <div className={styles.player}>
        <audio
          ref={audioRef}
          preload="metadata"
          onLoadedMetadata={(e) => {
            const d = e.currentTarget.duration;
            if (Number.isFinite(d) && d > 0) setDuration(d);
          }}
          onEnded={() => {
            setPlaying(false);
            setCurrentTime(duration);
            progressRef.current = 1;
            drawWaveform(1);
          }}
          onPause={(e) => {
            if (e.currentTarget.paused && e.currentTarget.currentTime > 0) setPlaying(false);
          }}
          onPlay={() => setPlaying(true)}
          onError={() => {
            setPlaying(false);
            setError(true);
          }}
        />
        <button
          className={styles.track}
          onClick={onDetails}
          aria-expanded={detailsOpen}
          aria-label={detailsOpen ? "Hide track information" : "Show track information"}
        >
          {cover ? <img src={cover} alt="" /> : <Disc3 size={48} />}
          <span>
            <strong>{track.song.song_title}</strong>
            <small>
              {error ? "Playback failed. Try again." : `${track.repo.repo} · ${track.song.genre}`}
            </small>
          </span>
        </button>
        <div className={styles.controls}>
          <button
            type="button"
            className={styles.skip}
            onClick={() => skip(-1)}
            aria-label="Previous track"
          >
            <SkipBack size={18} fill="currentColor" />
          </button>
          <button
            type="button"
            className={styles.playBtn}
            onClick={() => void togglePlay()}
            aria-label={isPlaying ? "Pause song" : "Play song"}
          >
            {isPlaying ? (
              <Pause size={18} fill="currentColor" />
            ) : (
              <Play size={18} fill="currentColor" style={{ marginLeft: 2 }} />
            )}
          </button>
          <button type="button" className={styles.skip} onClick={() => skip(1)} aria-label="Next track">
            <SkipForward size={18} fill="currentColor" />
          </button>
        </div>
        <div className={styles.timeline}>
          <span className={styles.currentTime}>{formatTime(currentTime)}</span>
          <div
            ref={wrapRef}
            className={styles.waveWrap}
            role="slider"
            tabIndex={0}
            aria-label="Audio playback position"
            aria-valuemin={0}
            aria-valuemax={Math.round(duration)}
            aria-valuenow={Math.round(currentTime)}
            aria-valuetext={`${formatTime(currentTime)} of ${formatTime(duration)}`}
            onPointerDown={(e) => {
              draggingRef.current = true;
              e.currentTarget.setPointerCapture(e.pointerId);
              seekToClientX(e.clientX);
            }}
            onPointerMove={(e) => {
              if (draggingRef.current) seekToClientX(e.clientX);
            }}
            onPointerUp={(e) => {
              draggingRef.current = false;
              if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                e.currentTarget.releasePointerCapture(e.pointerId);
              }
            }}
            onPointerCancel={() => {
              draggingRef.current = false;
            }}
            onKeyDown={handleKeyDown}
          >
            <canvas ref={canvasRef} className={styles.canvas} />
          </div>
          <span>{formatTime(duration)}</span>
        </div>

        <div className={styles.rightMeta}>
          <button
            type="button"
            className={styles.muteBtn}
            aria-label="Stop song"
            title="Stop"
            onClick={() => {
              const audio = audioRef.current!;
              setPlaying(false);
              audio.pause();
              audio.currentTime = 0;
              progressRef.current = 0;
              setCurrentTime(0);
              drawWaveform(0);
            }}
          >
            <Square size={13} fill="currentColor" />
          </button>
          <button
            type="button"
            className={styles.muteBtn}
            onClick={toggleMute}
            aria-label={isMuted ? "Unmute" : "Mute"}
            title={isMuted ? "Unmute" : "Mute"}
          >
            {isMuted ? (
              <VolumeX size={16} strokeWidth={1.75} />
            ) : (
              <Volume2 size={16} strokeWidth={1.75} />
            )}
          </button>
        </div>
        <button type="button" className={styles.details} onClick={onDetails} aria-expanded={detailsOpen}>
          Details {detailsOpen ? <ChevronDown size={16} /> : <ChevronUp size={16} />}
        </button>
      </div>
    </section>
  );
}
