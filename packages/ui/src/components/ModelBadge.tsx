import { useState } from "react";
import { Check, Copy } from "lucide-react";
import styles from "./ModelBadge.module.css";

export interface ModelBadgeProps {
  modelId: string;
  size?: string;
  onCopied?: (modelId: string) => void;
  className?: string;
}

export function ModelBadge({ modelId, size, onCopied, className }: ModelBadgeProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(modelId);
      setCopied(true);
      onCopied?.(modelId);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard may be unavailable in insecure contexts
    }
  };

  return (
    <button
      type="button"
      onClick={handleCopy}
      className={[styles.badge, className ?? ""].filter(Boolean).join(" ")}
      title={`Copy ${modelId}`}
    >
      <span className={styles.id}>{modelId}</span>
      {size && (
        <>
          <span className={styles.sep} aria-hidden="true">
            ·
          </span>
          <span className={styles.size}>{size}</span>
        </>
      )}
      {copied ? (
        <Check size={12} strokeWidth={2} className={styles.copied} aria-label="Copied" />
      ) : (
        <Copy size={12} strokeWidth={1.75} aria-hidden="true" />
      )}
    </button>
  );
}
