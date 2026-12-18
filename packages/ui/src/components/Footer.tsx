import type { ReactNode } from "react";
import styles from "./Footer.module.css";

export interface FooterLink {
  label: string;
  href: string;
}

export interface FooterProps {
  children: ReactNode;
  links?: readonly FooterLink[];
}

export function Footer({ children, links }: FooterProps) {
  return (
    <footer className={styles.footer}>
      <div className={styles.inner}>
        <div>{children}</div>
        {links && links.length > 0 && (
          <div className={styles.links}>
            {links.map((link) => (
              <a
                key={link.href}
                href={link.href}
                target="_blank"
                rel="noreferrer"
                className={styles.link}
              >
                {link.label}
              </a>
            ))}
          </div>
        )}
      </div>
    </footer>
  );
}
