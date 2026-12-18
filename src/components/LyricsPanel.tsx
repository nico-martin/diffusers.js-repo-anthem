import { Copy } from "lucide-react";
import { Button } from "@webai-demos/ui";
import { parseLyricsSections } from "../lib/partialJson";
import type { PartialSongDraft, SongSpec } from "../lib/types";
import styles from "./LyricsPanel.module.css";

export interface LyricsPanelProps {
  streaming: boolean;
  draft: PartialSongDraft | null;
  song: SongSpec | null;
  onCopyLyrics: () => void;
}

export function LyricsPanel({ streaming, draft, song, onCopyLyrics }: LyricsPanelProps) {
  if (streaming) {
    const visibleText =
      draft?.lyrics && draft.lyrics.trim().length > 0
        ? draft.lyrics
        : draft?.raw || "Warming up the lyricist...";

    return (
      <div className={styles.panel}>
        <div className={styles.header}>
          <h3 className={styles.heading}>Lyrics draft (streaming)</h3>
        </div>
        {draft?.song_title && (
          <div className={styles.draftMeta}>
            <span className={styles.draftTitle}>{draft.song_title}</span>
          </div>
        )}
        <pre className={styles.draftStream}>
          {visibleText}
          <span className={styles.cursor} aria-hidden="true" />
        </pre>
      </div>
    );
  }

  if (!song) return null;

  const sections = parseLyricsSections(song.lyrics);

  return (
    <div className={styles.panel}>
      <div className={styles.header}>
        <h3 className={styles.heading}>Lyrics</h3>
        <Button variant="ghost" onClick={onCopyLyrics}>
          <Copy size={15} strokeWidth={1.75} />
          <span>Copy lyrics</span>
        </Button>
      </div>

      <div className={styles.sections}>
        {sections.map((section, idx) => (
          <div key={`${section.tag ?? "plain"}-${idx}`} className={styles.section}>
            {section.tag && <span className={styles.sectionChip}>{section.tag}</span>}
            <div className={styles.lines}>
              {section.lines.map((line, lIdx) => (
                <p key={lIdx} className={styles.line}>
                  {line}
                </p>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
