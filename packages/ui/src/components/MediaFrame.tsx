import type { ReactNode } from "react";
import styles from "./MediaFrame.module.css";

export type MediaFrameState = "empty" | "generating" | "done" | "cancelled";

export interface MediaFrameProps {
  state: MediaFrameState;
  square?: boolean;
  emptyHint?: ReactNode;
  children?: ReactNode;
  className?: string;
}

export function MediaFrame({
  state,
  square = true,
  emptyHint,
  children,
  className,
}: MediaFrameProps) {
  const isEmpty = state === "empty" && !children;

  return (
    <div
      className={[
        styles.frame,
        square ? styles.square : "",
        state === "generating" ? styles.generating : "",
        state === "done" ? styles.done : "",
        state === "cancelled" ? styles.cancelled : "",
        className ?? "",
      ]
        .filter(Boolean)
        .join(" ")}
    >
      <div className={styles.inner}>
        {isEmpty ? (
          <div className={styles.emptyInner}>
            <div className={styles.emptyDashed}>{emptyHint ?? "Output will appear here"}</div>
          </div>
        ) : (
          children
        )}
      </div>
    </div>
  );
}
