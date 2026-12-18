import type { ButtonHTMLAttributes, ReactNode } from "react";
import styles from "./Chip.module.css";

export interface ChipProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  selected?: boolean;
  mono?: boolean;
  children: ReactNode;
}

export function Chip({
  selected = false,
  mono = false,
  className,
  type = "button",
  children,
  ...rest
}: ChipProps) {
  return (
    <button
      type={type}
      aria-pressed={selected}
      className={[styles.chip, selected ? styles.selected : "", mono ? styles.mono : "", className ?? ""]
        .filter(Boolean)
        .join(" ")}
      {...rest}
    >
      {selected && <span className={styles.dot} aria-hidden="true" />}
      <span>{children}</span>
    </button>
  );
}
