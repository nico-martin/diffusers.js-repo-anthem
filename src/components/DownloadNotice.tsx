import { ProgressBar } from "@webai-demos/ui";
import { AudioLines, Check, Image, PenLine } from "lucide-react";
import type { StoreSnapshot } from "../lib/types";
import { formatElapsed } from "../lib/audio";
import { downloadPlan, type Precision } from "../lib/constants";
import styles from "./DownloadNotice.module.css";

const icons = { lyrics: PenLine, song: AudioLines, cover: Image };
export function DownloadNotice({
  stages,
  precision = "INT4",
}: {
  stages?: StoreSnapshot["stages"];
  precision?: Precision;
}) {
  return (
    <section className={styles.models} aria-label="Local models">
      <ul className={styles.list}>
        {downloadPlan(precision).map(({ id, label, purpose, size, stage }) => {
          const row = stages?.[stage];
          const Icon = row?.status === "done" ? Check : icons[stage];
          return (
            <li key={id} title={id} data-status={row?.status}>
              <div>
                <Icon size={17} />
                {label}
                {stage === "song" && row ? ` · ${precision}` : ""}
                <span>{size}</span>
              </div>
              {row ? row.label : purpose}
              {row?.status === "running" && (
                <>
                  <ProgressBar ariaLabel={label} value={row.progress} />
                  <small>{row.detail}</small>
                </>
              )}
              {row?.status === "done" && row.elapsedMs !== null && ` · ${formatElapsed(row.elapsedMs)}`}
              {row?.status === "error" && " · Failed"}
              {row?.status === "cancelled" && " · Stopped"}
            </li>
          );
        })}
      </ul>
      {!stages && <p>Models download in parallel, then use WebGPU one at a time to limit memory use.</p>}
    </section>
  );
}
