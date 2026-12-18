import { useState } from "react";
import { ArrowLeft, Music, Sparkles } from "lucide-react";
import {
  AppHeader,
  Button,
  Chip,
  Footer,
  Input,
  MediaFrame,
  ModelBadge,
  Notice,
  ProgressBar,
  StageList,
  StageRow,
  TechPill,
  Toast,
} from "@webai-demos/ui";
import { MODELS, TECH_PILL_ITEMS } from "../lib/constants";
import { DownloadNotice } from "./DownloadNotice";
import styles from "./UiShowcase.module.css";

export function UiShowcase({ onBack }: { onBack: () => void }) {
  const [selectedChip, setSelectedChip] = useState("Synthwave");
  const [toast, setToast] = useState<string | null>(null);

  return (
    <>
      <AppHeader
        title="Repo Anthem · UI Kit"
        techItems={TECH_PILL_ITEMS}
        onLogoClick={onBack}
      />

      <main className={styles.page}>
        <div className={styles.headerRow}>
          <div>
            <h1 className={styles.title}>@webai-demos/ui component states</h1>
          </div>
          <Button variant="secondary" onClick={onBack}>
            <ArrowLeft size={16} strokeWidth={1.75} />
            <span>Back to app</span>
          </Button>
        </div>

        <section className={styles.section}>
          <h2 className={styles.sectionTitle}>TechPill & ModelBadge</h2>
          <div className={styles.row}>
            <TechPill items={TECH_PILL_ITEMS} />
            <TechPill items={TECH_PILL_ITEMS} glow />
            <ModelBadge
              modelId={MODELS.composer.id}
              size={MODELS.composer.size}
              onCopied={(id) => setToast(`Copied ${id}`)}
            />
            <ModelBadge
              modelId={MODELS.coverDefault.id}
              size={MODELS.coverDefault.size}
              onCopied={(id) => setToast(`Copied ${id}`)}
            />
          </div>
        </section>

        <section className={styles.section}>
          <h2 className={styles.sectionTitle}>Buttons</h2>
          <div className={styles.row}>
            <Button variant="hero">
              <Sparkles size={18} strokeWidth={1.75} />
              <span>Write my anthem</span>
            </Button>
            <Button variant="primary">Primary action</Button>
            <Button variant="secondary">Secondary</Button>
            <Button variant="ghost">Ghost</Button>
            <Button variant="primary" disabled>
              Disabled
            </Button>
            <Button variant="secondary" onClick={() => setToast("Toast auto-dismisses after 4 seconds")}>
              Show toast
            </Button>
          </div>
        </section>

        <section className={styles.section}>
          <h2 className={styles.sectionTitle}>Input & Chips</h2>
          <div className={styles.col}>
            <Input
              placeholder="huggingface/diffusers.js"
              prefix={<Music size={16} strokeWidth={1.75} />}
            />
            <div className={styles.row}>
              {["Synthwave", "Punk", "Sea shanty", "Lo-fi", "Surprise me"].map((genre) => (
                <Chip
                  key={genre}
                  selected={selectedChip === genre}
                  onClick={() => setSelectedChip(genre)}
                >
                  {genre}
                </Chip>
              ))}
              <Chip disabled>Disabled chip</Chip>
            </div>
          </div>
        </section>

        <section className={styles.section}>
          <h2 className={styles.sectionTitle}>ProgressBar</h2>
          <div className={styles.col}>
            <ProgressBar value={0.18} label={`1.9 / ${MODELS.composer.size}`} />
            <ProgressBar value={0.62} label="Step 5 of 8" />
            <ProgressBar value={null} label="Warming up the GPU" />
          </div>
        </section>

        <section className={styles.section}>
          <h2 className={styles.sectionTitle}>StageList (all 5 states)</h2>
          <StageList>
            <StageRow
              label="Reading the README"
              sublabel="huggingface/diffusers.js"
              status="done"
              elapsedLabel="0.4s"
            />
            <StageRow
              label="Writing lyrics"
              sublabel={MODELS.lfm3.id}
              status="running"
              progress={0.55}
              detail={`0.6 / ${MODELS.lfm3.size}`}
            />
            <StageRow
              label="Composing"
              sublabel={MODELS.composer.id}
              status="pending"
            />
            <StageRow
              label="Painting the cover"
              sublabel={MODELS.coverDefault.id}
              status="cancelled"
            />
            <StageRow
              label="Error example"
              sublabel={MODELS.coverDefault.id}
              status="error"
              errorMessage="WebGPU device lost. Try CPU offload."
            />
          </StageList>
        </section>

        <section className={styles.section}>
          <h2 className={styles.sectionTitle}>MediaFrame (empty, generating, done, cancelled)</h2>
          <div className={styles.grid3}>
            <MediaFrame state="empty" emptyHint="Empty state" />
            <MediaFrame state="generating">
              <div className={styles.sampleMedia}>Generating (glowing outline)</div>
            </MediaFrame>
            <MediaFrame state="done">
              <div className={styles.sampleMedia}>Done (clean border, glow faded out)</div>
            </MediaFrame>
            <MediaFrame state="cancelled" emptyHint="Stopped" />
          </div>
        </section>

        <section className={styles.section}>
          <h2 className={styles.sectionTitle}>Notices</h2>
          <div className={styles.col}>
            <DownloadNotice />
            <Notice tone="info">
              Tip: Enabling Unsafe WebGPU Support in Chrome flags can help on some devices.
            </Notice>
            <Notice tone="error">GitHub says slow down, try again in a few minutes.</Notice>
          </div>
        </section>
      </main>

      <Footer
        links={[
          { label: "Transformers.js", href: "https://github.com/huggingface/transformers.js" },
          { label: "Diffusers.js", href: "https://github.com/huggingface/diffusers.js" },
        ]}
      >
        Made with Transformers.js and Diffusers.js on WebGPU.
      </Footer>

      <Toast message={toast} onDismiss={() => setToast(null)} />
    </>
  );
}
