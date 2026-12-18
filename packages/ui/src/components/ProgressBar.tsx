import styles from "./ProgressBar.module.css";

export interface ProgressBarProps {
  /** Progress from 0 to 1. Omit or pass null for indeterminate mode. */
  value?: number | null;
  label?: string;
  ariaLabel?: string;
  className?: string;
}

export function ProgressBar({ value, label, ariaLabel = "Progress", className }: ProgressBarProps) {
  const isDeterminate = typeof value === "number" && Number.isFinite(value);
  const clamped = isDeterminate ? Math.max(0, Math.min(1, value)) : 0;
  const pct = Math.round(clamped * 100);

  return (
    <div className={[styles.row, className ?? ""].filter(Boolean).join(" ")}>
      <div
        className={styles.track}
        role="progressbar"
        aria-label={ariaLabel}
        aria-valuemin={isDeterminate ? 0 : undefined}
        aria-valuemax={isDeterminate ? 100 : undefined}
        aria-valuenow={isDeterminate ? pct : undefined}
      >
        {isDeterminate ? (
          <div
            className={styles.fill}
            style={{ clipPath: `inset(0 ${100 - clamped * 100}% 0 0)` }}
          />
        ) : (
          <div className={styles.indeterminate} />
        )}
      </div>
      {label && <span className={styles.label}>{label}</span>}
    </div>
  );
}
