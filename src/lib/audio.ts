/**
 * Compute normalized bar peaks (0..1) from interleaved Float32Array PCM audio.
 */
export function extractWaveformPeaks(
  interleaved: Float32Array,
  channels: number,
  barCount = 96,
): Float32Array {
  const ch = Math.max(1, channels);
  const totalFrames = Math.floor(interleaved.length / ch);
  const peaks = new Float32Array(barCount);

  if (totalFrames <= 0) {
    peaks.fill(0.15);
    return peaks;
  }

  const framesPerBar = totalFrames / barCount;
  let globalMax = 0.0001;

  for (let b = 0; b < barCount; b++) {
    const startFrame = Math.floor(b * framesPerBar);
    const endFrame = Math.min(totalFrames, Math.max(startFrame + 1, Math.floor((b + 1) * framesPerBar)));
    const stride = Math.max(1, Math.floor((endFrame - startFrame) / 180));

    let sumSq = 0;
    let maxAbs = 0;
    let count = 0;

    for (let f = startFrame; f < endFrame; f += stride) {
      let frameSample = 0;
      const base = f * ch;
      for (let c = 0; c < ch; c++) {
        frameSample += Math.abs(interleaved[base + c] ?? 0);
      }
      frameSample /= ch;
      sumSq += frameSample * frameSample;
      if (frameSample > maxAbs) maxAbs = frameSample;
      count++;
    }

    const rms = count > 0 ? Math.sqrt(sumSq / count) : 0;
    // Blend RMS + peak for a punchy, musical bar envelope
    const value = rms * 0.65 + maxAbs * 0.35;
    peaks[b] = value;
    if (value > globalMax) globalMax = value;
  }

  for (let b = 0; b < barCount; b++) {
    const normalized = Math.pow(peaks[b] / globalMax, 0.82);
    peaks[b] = Math.max(0.08, Math.min(1, normalized));
  }

  return peaks;
}

export function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const whole = Math.floor(seconds);
  const mins = Math.floor(whole / 60);
  const secs = whole % 60;
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  const gb = bytes / 1_000_000_000;
  if (gb >= 1) return `${gb.toFixed(1)} GB`;
  const mb = bytes / 1_000_000;
  if (mb >= 1) return `${mb.toFixed(0)} MB`;
  const kb = bytes / 1_000;
  return `${kb.toFixed(0)} KB`;
}

export function formatElapsed(ms: number): string {
  if (!Number.isFinite(ms) || ms < 0) return "0.0s";
  const sec = ms / 1000;
  if (sec < 60) return `${sec.toFixed(1)}s`;
  const mins = Math.floor(sec / 60);
  const rem = Math.round(sec % 60);
  return `${mins}m ${rem}s`;
}
