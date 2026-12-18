import type { ReactNode } from "react";
import { Github } from "lucide-react";
import { TechPill } from "./TechPill";
import styles from "./AppHeader.module.css";

export interface AppHeaderProps {
  title: string;
  techItems: readonly string[];
  githubUrl?: string;
  logoSrc?: string;
  onLogoClick?: () => void;
  rightSlot?: ReactNode;
}

export function AppHeader({
  title,
  techItems,
  githubUrl = "https://github.com/huggingface/diffusers.js",
  logoSrc = "/brand/hf-logo.svg",
  onLogoClick,
  rightSlot,
}: AppHeaderProps) {
  return (
    <header className={styles.header}>
      <div className={styles.inner}>
        <div className={styles.left}>
          {onLogoClick ? (
            <button
              type="button"
              onClick={onLogoClick}
              className={styles.brandLink}
              style={{ background: "none", border: "none", padding: 0, cursor: "pointer" }}
            >
              <img src={logoSrc} alt="Hugging Face" className={styles.logo} width={28} height={28} />
              <span className={styles.title}>{title}</span>
            </button>
          ) : (
            <a href="/" className={styles.brandLink}>
              <img src={logoSrc} alt="Hugging Face" className={styles.logo} width={28} height={28} />
              <span className={styles.title}>{title}</span>
            </a>
          )}
        </div>
        <div className={styles.right}>
          <TechPill items={techItems} className={styles.techPillDesktop} />
          {rightSlot}
          {githubUrl && (
            <a
              href={githubUrl}
              target="_blank"
              rel="noreferrer"
              className={styles.iconLink}
              aria-label="GitHub repository"
              title="GitHub"
            >
              <Github size={18} strokeWidth={1.75} />
            </a>
          )}
        </div>
      </div>
    </header>
  );
}
