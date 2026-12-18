export interface CoverPreset {
  id: string;
  label: string;
  /** CSS class key for HTML overlay */
  styleKey:
    | "synthwave"
    | "punk"
    | "shanty"
    | "ballad"
    | "lofi"
    | "country"
    | "eurodance"
    | "theatre";
  titleFont: string;
  repoFont: string;
  titleColor: string;
  accentColor: string;
  strokeColor: string;
  uppercase: boolean;
  italic: boolean;
  align: "top" | "bottom";
  letterSpacing: number;
}

const PRESETS: Record<CoverPreset["styleKey"], CoverPreset> = {
  synthwave: {
    id: "synthwave",
    label: "Synthwave",
    styleKey: "synthwave",
    titleFont: '900 74px "Impact", "Arial Black", "Inter Variable", sans-serif',
    repoFont: '600 26px "JetBrains Mono Variable", monospace',
    titleColor: "#F9FAFB",
    accentColor: "#FF4D8D",
    strokeColor: "#140726",
    uppercase: true,
    italic: true,
    align: "bottom",
    letterSpacing: 3,
  },
  punk: {
    id: "punk",
    label: "Punk",
    styleKey: "punk",
    titleFont: '900 70px "Arial Black", "Impact", sans-serif',
    repoFont: '700 26px "JetBrains Mono Variable", monospace',
    titleColor: "#0B0B0F",
    accentColor: "#FFD21E",
    strokeColor: "#F4F5F7",
    uppercase: true,
    italic: false,
    align: "top",
    letterSpacing: 2,
  },
  shanty: {
    id: "shanty",
    label: "Sea shanty",
    styleKey: "shanty",
    titleFont: '700 68px "Georgia", "Palatino Linotype", "Times New Roman", serif',
    repoFont: '600 26px "Georgia", serif',
    titleColor: "#F6E3B4",
    accentColor: "#C89B54",
    strokeColor: "#14100A",
    uppercase: false,
    italic: false,
    align: "bottom",
    letterSpacing: 1.5,
  },
  ballad: {
    id: "ballad",
    label: "80s power ballad",
    styleKey: "ballad",
    titleFont: 'italic 700 72px "Georgia", "Times New Roman", serif',
    repoFont: '500 24px "Inter Variable", sans-serif',
    titleColor: "#FFFFFF",
    accentColor: "#C26BFF",
    strokeColor: "#160B24",
    uppercase: false,
    italic: true,
    align: "bottom",
    letterSpacing: 2,
  },
  lofi: {
    id: "lofi",
    label: "Lo-fi",
    styleKey: "lofi",
    titleFont: '600 58px "JetBrains Mono Variable", monospace',
    repoFont: '400 24px "JetBrains Mono Variable", monospace',
    titleColor: "#F4F5F7",
    accentColor: "#A5D8FF",
    strokeColor: "#0D1117",
    uppercase: false,
    italic: false,
    align: "bottom",
    letterSpacing: 0.5,
  },
  country: {
    id: "country",
    label: "Country",
    styleKey: "country",
    titleFont: '800 68px "Rockwell", "Georgia", serif',
    repoFont: '600 26px "Georgia", serif',
    titleColor: "#FBE8C2",
    accentColor: "#FF9D00",
    strokeColor: "#1F1208",
    uppercase: true,
    italic: false,
    align: "bottom",
    letterSpacing: 2,
  },
  eurodance: {
    id: "eurodance",
    label: "Eurodance",
    styleKey: "eurodance",
    titleFont: 'italic 900 74px "Arial Black", "Inter Variable", sans-serif',
    repoFont: '700 26px "JetBrains Mono Variable", monospace',
    titleColor: "#FFFFFF",
    accentColor: "#4FB3FF",
    strokeColor: "#081229",
    uppercase: true,
    italic: true,
    align: "top",
    letterSpacing: 3,
  },
  theatre: {
    id: "theatre",
    label: "Musical theatre",
    styleKey: "theatre",
    titleFont: '700 70px "Didot", "Bodoni MT", "Georgia", serif',
    repoFont: '600 24px "Georgia", serif',
    titleColor: "#FFD21E",
    accentColor: "#F6E3B4",
    strokeColor: "#1B0C0E",
    uppercase: true,
    italic: false,
    align: "bottom",
    letterSpacing: 3,
  },
};

export function getCoverPreset(genre: string): CoverPreset {
  const g = genre.toLowerCase();
  if (g.includes("punk") || g.includes("ska") || g.includes("hardcore")) return PRESETS.punk;
  if (g.includes("shanty") || g.includes("pirate") || g.includes("folk")) return PRESETS.shanty;
  if (g.includes("ballad") || g.includes("80s") || g.includes("hair")) return PRESETS.ballad;
  if (g.includes("lo-fi") || g.includes("lofi") || g.includes("chill") || g.includes("ambient")) return PRESETS.lofi;
  if (g.includes("country") || g.includes("americana") || g.includes("bluegrass")) return PRESETS.country;
  if (g.includes("eurodance") || g.includes("techno") || g.includes("edm") || g.includes("house") || g.includes("dance")) {
    return PRESETS.eurodance;
  }
  if (g.includes("theatre") || g.includes("theater") || g.includes("broadway") || g.includes("musical") || g.includes("opera")) {
    return PRESETS.theatre;
  }
  return PRESETS.synthwave;
}

/**
 * Sample a vibrant dominant RGB color from a cover Blob via 24x24 canvas downscale.
 */
export async function sampleDominantColor(blob: Blob): Promise<[number, number, number]> {
  try {
    const bitmap = await createImageBitmap(blob);
    const canvas = document.createElement("canvas");
    canvas.width = 24;
    canvas.height = 24;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) {
      bitmap.close();
      return [194, 107, 255];
    }
    ctx.drawImage(bitmap, 0, 0, 24, 24);
    bitmap.close();
    const { data } = ctx.getImageData(0, 0, 24, 24);

    let rSum = 0;
    let gSum = 0;
    let bSum = 0;
    let weightSum = 0;

    for (let i = 0; i < data.length; i += 4) {
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const max = Math.max(r, g, b);
      const min = Math.min(r, g, b);
      const sat = max === 0 ? 0 : (max - min) / max;
      const luma = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
      // Favor saturated midtones over pure black/white
      const weight = 0.25 + sat * 2.2 * (1 - Math.abs(luma - 0.52));
      rSum += r * weight;
      gSum += g * weight;
      bSum += b * weight;
      weightSum += weight;
    }

    if (weightSum <= 0) return [194, 107, 255];
    return [
      Math.round(rSum / weightSum),
      Math.round(gSum / weightSum),
      Math.round(bSum / weightSum),
    ];
  } catch {
    return [194, 107, 255];
  }
}

function wrapText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let current = words[0];

  for (let i = 1; i < words.length; i++) {
    const next = `${current} ${words[i]}`;
    if (ctx.measureText(next).width <= maxWidth) {
      current = next;
    } else {
      lines.push(current);
      current = words[i];
    }
  }
  lines.push(current);
  return lines.slice(0, 3);
}

let cachedWatermarkImg: HTMLImageElement | null = null;

async function loadMonochromeHuggy(): Promise<HTMLImageElement | null> {
  if (cachedWatermarkImg) return cachedWatermarkImg;
  try {
    const img = new Image();
    img.crossOrigin = "anonymous";
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error("Logo load failed"));
      img.src = "/brand/hf-logo-monochrome.svg";
    });
    cachedWatermarkImg = img;
    return img;
  } catch {
    return null;
  }
}

/**
 * Draw the official export watermark per design-spec section 9:
 * bottom-right, monochrome Huggy 20px + mono 12px "Diffusers.js · runs in your browser",
 * white at 70% opacity on a 40% black pill. Never gradient.
 */
export async function drawExportWatermark(
  ctx: CanvasRenderingContext2D,
  canvasWidth: number,
  canvasHeight: number,
  scale = 1,
): Promise<void> {
  const logo = await loadMonochromeHuggy();
  const label = "Diffusers.js · runs in your browser";
  const fontSize = Math.round(14 * scale);
  const logoSize = Math.round(22 * scale);
  const padX = Math.round(12 * scale);
  const padY = Math.round(7 * scale);
  const gap = Math.round(8 * scale);
  const margin = Math.round(20 * scale);

  ctx.save();
  ctx.font = `500 ${fontSize}px "JetBrains Mono Variable", monospace`;
  const textWidth = ctx.measureText(label).width;
  const pillW = padX * 2 + (logo ? logoSize + gap : 0) + textWidth;
  const pillH = Math.max(logoSize, fontSize) + padY * 2;
  const x = canvasWidth - margin - pillW;
  const y = canvasHeight - margin - pillH;

  ctx.fillStyle = "rgba(0, 0, 0, 0.45)";
  ctx.beginPath();
  ctx.roundRect(x, y, pillW, pillH, pillH / 2);
  ctx.fill();

  ctx.globalAlpha = 0.72;
  let cursorX = x + padX;
  if (logo) {
    ctx.drawImage(logo, cursorX, y + (pillH - logoSize) / 2, logoSize, logoSize);
    cursorX += logoSize + gap;
  }

  ctx.fillStyle = "#FFFFFF";
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(label, cursorX, y + pillH / 2);
  ctx.restore();
}

/**
 * Draw cover typography onto a canvas context (for PNG cover export and WebM video export).
 */
export function drawCoverTypography(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  title: string,
  repoFullName: string,
  genre: string,
): void {
  const preset = getCoverPreset(genre);
  const scale = width / 1024;
  const padX = 56 * scale;
  const maxWidth = width - padX * 2;

  ctx.save();

  // Subtle dark scrim only behind the text band for guaranteed AA readability
  const scrimH = height * 0.36;
  const scrimGrad =
    preset.align === "top"
      ? ctx.createLinearGradient(0, 0, 0, scrimH)
      : ctx.createLinearGradient(0, height - scrimH, 0, height);

  if (preset.align === "top") {
    scrimGrad.addColorStop(0, "rgba(7, 8, 11, 0.78)");
    scrimGrad.addColorStop(0.65, "rgba(7, 8, 11, 0.34)");
    scrimGrad.addColorStop(1, "rgba(7, 8, 11, 0)");
    ctx.fillStyle = scrimGrad;
    ctx.fillRect(0, 0, width, scrimH);
  } else {
    scrimGrad.addColorStop(0, "rgba(7, 8, 11, 0)");
    scrimGrad.addColorStop(0.35, "rgba(7, 8, 11, 0.36)");
    scrimGrad.addColorStop(1, "rgba(7, 8, 11, 0.82)");
    ctx.fillStyle = scrimGrad;
    ctx.fillRect(0, height - scrimH, width, scrimH);
  }

  const displayTitle = preset.uppercase ? title.toUpperCase() : title;
  const scaledTitleSize = Math.round(66 * scale);
  const scaledRepoSize = Math.round(24 * scale);

  const fontFamily =
    preset.styleKey === "shanty" || preset.styleKey === "theatre" || preset.styleKey === "ballad"
      ? '"Georgia", "Times New Roman", serif'
      : preset.styleKey === "lofi"
        ? '"JetBrains Mono Variable", monospace'
        : preset.styleKey === "country"
          ? '"Rockwell", "Georgia", serif'
          : '"Impact", "Arial Black", "Inter Variable", sans-serif';

  const italicPrefix = preset.italic ? "italic " : "";
  ctx.font = `${italicPrefix}800 ${scaledTitleSize}px ${fontFamily}`;
  ctx.textBaseline = "top";
  ctx.textAlign = "left";

  const lines = wrapText(ctx, displayTitle, maxWidth);
  const lineHeight = scaledTitleSize * 1.12;
  const totalTitleH = lines.length * lineHeight;
  const repoGap = 14 * scale;

  const baseY =
    preset.align === "top"
      ? 52 * scale
      : height - 74 * scale - totalTitleH - repoGap - scaledRepoSize;

  // Genre-specific rendering flourishes
  if (preset.styleKey === "punk") {
    // Ransom-note yellow cutout strips behind each line
    lines.forEach((line, idx) => {
      const y = baseY + idx * lineHeight;
      const metrics = ctx.measureText(line);
      ctx.save();
      ctx.translate(padX + metrics.width / 2, y + scaledTitleSize / 2);
      ctx.rotate((idx % 2 === 0 ? -1.4 : 1.1) * (Math.PI / 180));
      ctx.fillStyle = idx % 2 === 0 ? "#FFD21E" : "#F4F5F7";
      ctx.fillRect(
        -metrics.width / 2 - 14 * scale,
        -scaledTitleSize * 0.52,
        metrics.width + 28 * scale,
        scaledTitleSize * 1.05,
      );
      ctx.fillStyle = "#0B0B0F";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(line, 0, 2 * scale);
      ctx.restore();
    });
  } else {
    lines.forEach((line, idx) => {
      const y = baseY + idx * lineHeight;
      ctx.lineJoin = "round";
      ctx.lineWidth = 6 * scale;
      ctx.strokeStyle = preset.strokeColor;
      ctx.strokeText(line, padX, y);

      if (preset.styleKey === "synthwave") {
        const chrome = ctx.createLinearGradient(0, y, 0, y + scaledTitleSize);
        chrome.addColorStop(0, "#FFFFFF");
        chrome.addColorStop(0.45, "#D9E8FF");
        chrome.addColorStop(0.52, "#7C5CFF");
        chrome.addColorStop(0.75, "#FF4D8D");
        chrome.addColorStop(1, "#FFD21E");
        ctx.fillStyle = chrome;
      } else {
        ctx.fillStyle = preset.titleColor;
      }

      ctx.shadowColor = "rgba(0, 0, 0, 0.55)";
      ctx.shadowBlur = 12 * scale;
      ctx.shadowOffsetY = 4 * scale;
      ctx.fillText(line, padX, y);
      ctx.shadowBlur = 0;
      ctx.shadowOffsetY = 0;
    });
  }

  // Repo subtitle
  const repoY = baseY + totalTitleH + repoGap;
  ctx.font = `600 ${scaledRepoSize}px "JetBrains Mono Variable", monospace`;
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  if (preset.styleKey === "punk") {
    const repoW = ctx.measureText(repoFullName).width;
    ctx.fillStyle = "#0B0B0F";
    ctx.fillRect(padX - 8 * scale, repoY - 6 * scale, repoW + 16 * scale, scaledRepoSize + 12 * scale);
    ctx.fillStyle = "#FFD21E";
    ctx.fillText(repoFullName, padX, repoY);
  } else {
    ctx.lineWidth = 4 * scale;
    ctx.strokeStyle = "rgba(7, 8, 11, 0.85)";
    ctx.strokeText(repoFullName, padX, repoY);
    ctx.fillStyle = preset.accentColor;
    ctx.fillText(repoFullName, padX, repoY);
  }

  ctx.restore();
}

export async function renderCoverWithOverlay(
  coverBlob: Blob,
  opts: {
    title: string;
    repoFullName: string;
    genre: string;
  },
): Promise<Blob> {
  const bitmap = await createImageBitmap(coverBlob);
  const size = 1024;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    bitmap.close();
    throw new Error("Could not create 2D canvas context for cover export.");
  }

  ctx.drawImage(bitmap, 0, 0, size, size);
  bitmap.close();

  drawCoverTypography(ctx, size, size, opts.title, opts.repoFullName, opts.genre);

  await drawExportWatermark(ctx, size, size, 1);

  return await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error("Could not encode cover PNG."));
    }, "image/png");
  });
}
