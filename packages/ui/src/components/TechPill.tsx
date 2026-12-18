import { Fragment } from "react";
import styles from "./TechPill.module.css";

export interface TechPillProps {
  items: readonly string[];
  glow?: boolean;
  className?: string;
}

export function TechPill({ items, glow = false, className }: TechPillProps) {
  return (
    <span className={[styles.pill, glow ? styles.glow : "", className ?? ""].filter(Boolean).join(" ")}>
      {items.map((item, idx) => (
        <Fragment key={item}>
          {idx > 0 && (
            <span className={styles.separator} aria-hidden="true">
              ·
            </span>
          )}
          <span>{item}</span>
        </Fragment>
      ))}
    </span>
  );
}
