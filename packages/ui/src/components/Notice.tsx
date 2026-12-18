import type { ReactNode } from "react";
import { AlertCircle, AlertTriangle, Info } from "lucide-react";
import styles from "./Notice.module.css";

export type NoticeTone = "warning" | "info" | "error";

export interface NoticeProps {
  tone?: NoticeTone;
  children: ReactNode;
  className?: string;
}

export function Notice({ tone = "info", children, className }: NoticeProps) {
  const icon =
    tone === "warning" ? (
      <AlertTriangle size={16} strokeWidth={1.75} className={`${styles.icon} ${styles.iconWarning}`} />
    ) : tone === "error" ? (
      <AlertCircle size={16} strokeWidth={1.75} className={`${styles.icon} ${styles.iconError}`} />
    ) : (
      <Info size={16} strokeWidth={1.75} className={`${styles.icon} ${styles.iconInfo}`} />
    );

  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={[styles.notice, styles[tone], className ?? ""].filter(Boolean).join(" ")}
    >
      <span aria-hidden="true">{icon}</span>
      <div className={styles.content}>{children}</div>
    </div>
  );
}
