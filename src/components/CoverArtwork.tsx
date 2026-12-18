import { Disc3, Palette } from "lucide-react";
import { MediaFrame, type MediaFrameState } from "@webai-demos/ui";
import { getCoverPreset } from "../lib/coverOverlay";
import styles from "./CoverArtwork.module.css";

export interface CoverArtworkProps {
  coverUrl: string | null;
  generating: boolean;
  cancelled?: boolean;
  title: string;
  repoFullName: string;
  genre: string;
  progressLabel?: string;
}

export function CoverArtwork({
  coverUrl,
  generating,
  cancelled = false,
  title,
  repoFullName,
  genre,
  progressLabel,
}: CoverArtworkProps) {
  const frameState: MediaFrameState = generating
    ? "generating"
    : coverUrl
      ? "done"
      : cancelled
        ? "cancelled"
        : "empty";

  const preset = getCoverPreset(genre);

  return (
    <MediaFrame
      state={frameState}
      square
      emptyHint={
        <>
          <Disc3 size={28} strokeWidth={1.5} />
          <span>Album cover will appear here</span>
        </>
      }
    >
      {coverUrl ? (
        <div className={styles.imageWrap}>
          <img
            src={coverUrl}
            alt={`Album cover for ${title} (${repoFullName})`}
            className={styles.image}
          />
            <div
              className={[
                styles.overlay,
                preset.align === "top" ? styles.alignTop : styles.alignBottom,
                styles[preset.styleKey],
              ].join(" ")}
            >
              <p className={styles.title}>{title}</p>
              <span className={styles.repo}>{repoFullName}</span>
            </div>
        </div>
      ) : generating ? (
        <div className={styles.generatingInner}>
          <Palette size={28} strokeWidth={1.5} />
          <span className={styles.generatingTitle}>Painting the cover</span>
          <span className={styles.generatingSub}>{progressLabel || "Starting image pipeline"}</span>
        </div>
      ) : null}
    </MediaFrame>
  );
}
