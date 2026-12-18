import { drawCoverTypography, drawExportWatermark } from "./coverOverlay";
import { formatTime } from "./audio";

export interface VideoExportOptions {
  coverBlob: Blob;
  audioBlob: Blob;
  waveformPeaks: Float32Array;
  title: string;
  repoFullName: string;
  genre: string;
  onProgress?: (progress: number) => void;
  signal?: AbortSignal;
}

/**
 * Render a 1080x1080 WebM video combining the cover, typography overlay,
 * live animated WebAI waveform + yellow playhead, export watermark, and audio.
 */
export async function exportAnthemVideo(options: VideoExportOptions): Promise<Blob> {
  if (typeof MediaRecorder === "undefined") {
    throw new Error("MediaRecorder is not supported in this browser.");
  }

  const mimeCandidates = [
    "video/webm;codecs=vp9,opus",
    "video/webm;codecs=vp8,opus",
    "video/webm",
  ];
  const mimeType = mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m));
  if (!mimeType) {
    throw new Error("WebM recording is not supported in this browser.");
  }

  const size = 1080;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Could not create 2D canvas context.");

  // Pre-render the static background (cover + title overlay + watermark) once for fast 30fps loop
  const bgCanvas = document.createElement("canvas");
  bgCanvas.width = size;
  bgCanvas.height = size;
  const bgCtx = bgCanvas.getContext("2d");
  if (!bgCtx) throw new Error("Could not create offscreen background canvas.");

  const bitmap = await createImageBitmap(options.coverBlob);
  bgCtx.drawImage(bitmap, 0, 0, size, size);
  bitmap.close();

  drawCoverTypography(bgCtx, size, size, options.title, options.repoFullName, options.genre);
  await drawExportWatermark(bgCtx, size, size, size / 1024);

  // Decode audio into an AudioContext and pipe to MediaStreamDestination
  const audioCtx = new AudioContext();
  const arrayBuffer = await options.audioBlob.arrayBuffer();
  const audioBuffer = await audioCtx.decodeAudioData(arrayBuffer);
  const duration = audioBuffer.duration;

  const dest = audioCtx.createMediaStreamDestination();
  const source = audioCtx.createBufferSource();
  source.buffer = audioBuffer;
  source.connect(dest);

  const canvasStream = canvas.captureStream(30);
  const combinedStream = new MediaStream([
    ...canvasStream.getVideoTracks(),
    ...dest.stream.getAudioTracks(),
  ]);

  const chunks: BlobPart[] = [];
  const recorder = new MediaRecorder(combinedStream, {
    mimeType,
    videoBitsPerSecond: 4_500_000,
    audioBitsPerSecond: 192_000,
  });

  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) chunks.push(ev.data);
  };

  const drawFrame = (progress: number, elapsedSec: number) => {
    ctx.drawImage(bgCanvas, 0, 0);

    // Bottom floating player bar above the watermark
    const barW = size - 112;
    const barH = 92;
    const barX = 56;
    const barY = size - barH - 76;

    ctx.save();
    ctx.fillStyle = "rgba(14, 16, 21, 0.84)";
    ctx.strokeStyle = "rgba(54, 60, 74, 0.9)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(barX, barY, barW, barH, 14);
    ctx.fill();
    ctx.stroke();

    const waveX = barX + 22;
    const waveY = barY + 18;
    const waveW = barW - 148;
    const waveH = barH - 36;
    const peaks = options.waveformPeaks;
    const count = peaks.length;
    const step = waveW / count;
    const barThickness = Math.max(2, step * 0.62);

    const grad = ctx.createLinearGradient(waveX, 0, waveX + waveW, 0);
    grad.addColorStop(0, "#FF4D8D");
    grad.addColorStop(0.28, "#C26BFF");
    grad.addColorStop(0.55, "#4FB3FF");
    grad.addColorStop(0.8, "#F6E3B4");
    grad.addColorStop(1, "#FFD21E");

    const playheadX = waveX + progress * waveW;

    for (let i = 0; i < count; i++) {
      const x = waveX + i * step;
      const h = Math.max(5, peaks[i] * waveH);
      const y = waveY + (waveH - h) / 2;
      ctx.fillStyle = x <= playheadX ? grad : "#6B7280";
      ctx.beginPath();
      ctx.roundRect(x, y, barThickness, h, barThickness / 2);
      ctx.fill();
    }

    // 2px yellow playhead
    ctx.fillStyle = "#FFD21E";
    ctx.fillRect(playheadX - 1, waveY - 2, 2.5, waveH + 4);

    // Time label
    ctx.font = '500 20px "JetBrains Mono Variable", monospace';
    ctx.fillStyle = "#F4F5F7";
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    ctx.fillText(
      `${formatTime(elapsedSec)} / ${formatTime(duration)}`,
      barX + barW - 22,
      barY + barH / 2,
    );
    ctx.restore();
  };

  drawFrame(0, 0);

  return await new Promise<Blob>((resolve, reject) => {
    let rafId = 0;
    let settled = false;

    const cleanup = () => {
      if (rafId) cancelAnimationFrame(rafId);
      try {
        source.stop();
      } catch {
        // already stopped
      }
      canvasStream.getTracks().forEach((t) => t.stop());
      dest.stream.getTracks().forEach((t) => t.stop());
      void audioCtx.close();
    };

    const onAbort = () => {
      if (settled) return;
      settled = true;
      if (recorder.state !== "inactive") recorder.stop();
      cleanup();
      reject(new DOMException("Video export cancelled", "AbortError"));
    };

    if (options.signal) {
      if (options.signal.aborted) {
        onAbort();
        return;
      }
      options.signal.addEventListener("abort", onAbort, { once: true });
    }

    recorder.onerror = () => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(new Error("Video recording failed."));
    };

    recorder.onstop = () => {
      if (settled) return;
      settled = true;
      options.signal?.removeEventListener("abort", onAbort);
      cleanup();
      resolve(new Blob(chunks, { type: mimeType }));
    };

    recorder.start(250);
    const startedAt = performance.now();
    source.start(0);

    const tick = () => {
      if (settled) return;
      const elapsedSec = (performance.now() - startedAt) / 1000;
      const progress = Math.min(1, elapsedSec / Math.max(0.1, duration));
      drawFrame(progress, Math.min(elapsedSec, duration));
      options.onProgress?.(progress);

      if (elapsedSec >= duration + 0.08) {
        if (recorder.state !== "inactive") recorder.stop();
        return;
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
  });
}
