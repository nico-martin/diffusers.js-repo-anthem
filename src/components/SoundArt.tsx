import {
  Disc3, Guitar, Headphones, HeartPulse, Sailboat, Shuffle, Sunset, Theater, Zap,
  type LucideIcon,
} from "lucide-react";
import type { GenreOption } from "../lib/constants";
import styles from "./SoundArt.module.css";

const art: Record<GenreOption, [LucideIcon, string]> = {
  Synthwave: [Sunset, "#e6a8ca"],
  Punk: [Zap, "#efaaaa"],
  "Sea shanty": [Sailboat, "#95cce2"],
  "80s power ballad": [HeartPulse, "#eaa1b7"],
  "Lo-fi": [Headphones, "#bdafea"],
  Country: [Guitar, "#e5c399"],
  Eurodance: [Disc3, "#9ebcf2"],
  "Musical theatre": [Theater, "#e7bfab"],
  "Surprise me": [Shuffle, "#b5b8df"],
};

export function SoundArt({ genre }: { genre: GenreOption }) {
  const [Icon, color] = art[genre];
  return <Icon aria-hidden="true" size={24} color={color} strokeWidth={1.55} />;
}

export function Wave({ right = false }: { right?: boolean }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 270 112" className={styles.wave}>
      <defs>
        <linearGradient id={right ? "warm" : "cool"}>
          <stop stopColor={right ? "#4fb3ff" : "#ff4d8d"} />
          <stop offset=".55" stopColor={right ? "#f6e3b4" : "#c26bff"} />
          <stop offset="1" stopColor={right ? "#ffd21e" : "#4fb3ff"} />
        </linearGradient>
      </defs>
      {Array.from({ length: 45 }, (_, i) => {
        const x = right ? 44 - i : i;
        const h =
          3 +
          Math.pow(x / 44, 0.65) *
            (20 + 80 * Math.sin(x * 0.235) ** 4) *
            (0.4 + 0.6 * Math.sin(i * 13.6) ** 2);
        return (
          <rect
            key={i}
            x={i * 6}
            y={56 - h / 2}
            width="3.5"
            height={h}
            rx="2"
            opacity={0.12 + 0.88 * Math.min(1, x / 26)}
            style={{ animationDelay: `-${i * 0.24}s` }}
          />
        );
      })}
    </svg>
  );
}
