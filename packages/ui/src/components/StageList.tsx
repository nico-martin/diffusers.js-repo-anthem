import type { ReactNode } from "react";
import { AlertCircle, Check, Circle, Loader2, Square } from "lucide-react";
import { ProgressBar } from "./ProgressBar";
import styles from "./StageList.module.css";

export type StageStatus = "pending" | "running" | "done" | "error" | "cancelled";

export interface StageRowProps {
  label: string;
  sublabel?: string;
  status: StageStatus;
  /** 0..1 for determinate progress, null/undefined for indeterminate when running */
  progress?: number | null;
  detail?: string;
  elapsedLabel?: string;
  errorMessage?: string;
  icon?: ReactNode;
}

export function StageRow({
  label,
  sublabel,
  status,
  progress,
  detail,
  elapsedLabel,
  errorMessage,
  icon,
}: StageRowProps) {
  const statusIcon = (() => {
    if (status === "done") return <Check size={16} strokeWidth={2} />;
    if (status === "error") return <AlertCircle size={16} strokeWidth={1.75} />;
    if (status === "cancelled") return <Square size={14} strokeWidth={1.75} />;
    if (status === "running") return icon ?? <Loader2 size={16} strokeWidth={1.75} />;
    return icon ?? <Circle size={14} strokeWidth={1.75} />;
  })();

  const iconClass = [
    styles.icon,
    status === "running" ? styles.iconRunning : "",
    status === "done" ? styles.iconDone : "",
    status === "error" ? styles.iconError : "",
    status === "cancelled" ? styles.iconCancelled : "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div className={[styles.row, styles[status]].filter(Boolean).join(" ")}>
      <div className={styles.left}>
        <span className={iconClass} aria-hidden="true">
          {statusIcon}
        </span>
        <div className={styles.labels}>
          <span className={styles.label}>{label}</span>
          {sublabel && <span className={styles.sublabel}>{sublabel}</span>}
          {status === "error" && errorMessage && <span className={styles.errorMsg}>{errorMessage}</span>}
        </div>
      </div>

      <div className={styles.right}>
        {status === "running" && (
          <ProgressBar value={progress} label={detail} ariaLabel={label} />
        )}
        {status === "done" && elapsedLabel && <span className={styles.meta}>{elapsedLabel}</span>}
        {status === "cancelled" && <span className={styles.meta}>Stopped</span>}
        {status === "pending" && <span className={styles.meta}>Waiting</span>}
      </div>
    </div>
  );
}

export interface StageListProps {
  children: ReactNode;
  className?: string;
}

export function StageList({ children, className }: StageListProps) {
  return <div className={[styles.list, className ?? ""].filter(Boolean).join(" ")}>{children}</div>;
}
