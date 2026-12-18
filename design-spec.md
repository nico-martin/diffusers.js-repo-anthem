# Design Spec: HF WebAI Demos (shared)

This is the shared visual system for the Diffusers.js / Transformers.js demos ("Lift to Render", "Repo Anthem" and future ones). It starts from the Hugging Face brand (yellow, orange and gray, plus the Huggy logo) and pushes it into a dark, neon, colorful direction matching the WebAI channel cover. The demo specs define behavior; this file defines how things look. If a demo spec's visual notes conflict with this file, this file wins, except where a demo section below says otherwise.

**Mood in one line:** a dark dotted canvas at night, one rainbow-neon gradient that ends in Hugging Face yellow, crisp monospace labels, and generated content always shown clean and unfiltered.

---

## 1. Principles

1. **The content is the hero.** Generated images, audio and lyrics never get glows, tints, filters or rounded overlays on top. Neon belongs to the chrome, never to the output.
2. **Glow means alive.** Neon glow only appears where something is active: the primary action, the running stage, the focused input, the playing track. Idle UI stays flat and quiet.
3. **One gradient, for outlines and light, never for text.** The WebAI gradient (section 2.2) is the only gradient. Use it for borders, outlines, glows, progress fills and thin accent lines. Feel free to play with multicolor glowing outlines around panels, frames, pills and buttons. Text is never gradient-filled, not even headlines. Never use it for backgrounds either.
4. **Huggy stays Huggy.** Use the official logo assets unmodified. Never recolor, outline in neon or animate the logo.
5. **Monospace says "this is real tech".** Labels, model IDs, stage names, numbers and code use the mono font. Prose and headings use the sans.

## 2. Color

### 2.1 Base (dark surfaces)

| Token | Hex | Use |
|---|---|---|
| `--bg` | `#07080B` | Page background |
| `--bg-dot` | `#1A1D24` | Dot grid dots |
| `--surface-1` | `#0E1015` | Cards, panels |
| `--surface-2` | `#151821` | Inputs, raised elements, hover |
| `--surface-3` | `#1D212C` | Active/pressed, menus |
| `--border` | `#262B36` | Default 1px borders |
| `--border-strong` | `#363C4A` | Hover borders, dividers in dense areas |
| `--text` | `#F4F5F7` | Primary text |
| `--text-muted` | `#9CA3AF` | Secondary text |
| `--text-subtle` | `#6B7280` | Hints, footers (HF brand gray) |

### 2.2 The WebAI gradient

Five stops, sampled from the channel cover. It ends in HF yellow on purpose, so the brand color is always the "destination".

| Token | Hex | Name |
|---|---|---|
| `--neon-pink` | `#FF4D8D` | Pink |
| `--neon-violet` | `#C26BFF` | Violet |
| `--neon-blue` | `#4FB3FF` | Blue |
| `--neon-cream` | `#F6E3B4` | Cream (soft bridge into yellow) |
| `--hf-yellow` | `#FFD21E` | HF yellow (brand) |

```css
--gradient-webai: linear-gradient(90deg,
  #FF4D8D 0%, #C26BFF 28%, #4FB3FF 55%, #F6E3B4 80%, #FFD21E 100%);
```

### 2.3 Brand accents and semantic colors

| Token | Hex | Use |
|---|---|---|
| `--hf-yellow` | `#FFD21E` | Brand accent, focus ring, selected chips |
| `--hf-orange` | `#FF9D00` | Warnings, "first load" notices, highlights |
| `--success` | `#3DDC97` | Completed stages (checkmark only, no fills) |
| `--danger` | `#FF5C6C` | Errors (text + 1px border; no red backgrounds) |
| `--info` | `#4FB3FF` | Same as neon blue |

**Rules**
- Body text is always `--text` or `--text-muted` on dark surfaces. Never colored body text.
- No gradient text at any size. Display headlines are solid `--text` (white). If a headline needs more presence, put it inside a glowing gradient outline (a pill or frame) instead.
- Every text/background pair must meet WCAG AA (4.5:1 for body, 3:1 for large text and UI). `--text-subtle` on `--bg` is for 14 px+ non-essential text only.

## 3. Glow

Neon glow is a layered `box-shadow` or `drop-shadow` in the gradient colors. Three levels, nothing else:

```css
--glow-sm: 0 0 12px rgba(194,107,255,.35);
--glow-md: 0 0 16px rgba(255,77,141,.35), 0 0 24px rgba(79,179,255,.30), 0 0 32px rgba(255,210,30,.20);
--glow-lg: 0 0 24px rgba(255,77,141,.45), 0 0 48px rgba(194,107,255,.35), 0 0 64px rgba(255,210,30,.25);
```

- `--glow-sm`: hover on interactive elements.
- `--glow-md`: active/running state (running stage row, rendering result frame, playing card).
- `--glow-lg`: hero moments, e.g. the landing CTA, or the outline around the landing's title pill.
- Glows always come from a **gradient outline** (a 1.5 to 2 px gradient border with the glow behind it), never from text.
- **Glowing outlines are encouraged.** Experiment freely: panels that light up when they become active, a slow color drift along an outline (animate `background-position` or a conic gradient's angle), outlines that pulse softly while a model works. Guardrails:
  - Keep it readable: no glow bleeding over text inside the element at more than ~15% opacity.
  - Keep a hierarchy: the element that matters most right now has the strongest glow. As a rule of thumb, no more than one `--glow-lg` and a few `--glow-md` at once.
  - Generated content still sits inside the outline, untouched (principle 1).

**Glowing outline recipe**

```css
.glow-outline {
  position: relative;
  border: 1.5px solid transparent;
  border-radius: var(--r-md);
  background:
    linear-gradient(var(--surface-1), var(--surface-1)) padding-box,
    var(--gradient-webai) border-box;
  box-shadow: var(--glow-md);
}
/* optional drift: use a conic gradient with an animated angle via @property */
@property --angle { syntax: "<angle>"; initial-value: 0deg; inherits: false; }
.glow-outline--drift {
  background:
    linear-gradient(var(--surface-1), var(--surface-1)) padding-box,
    conic-gradient(from var(--angle), #FF4D8D, #C26BFF, #4FB3FF, #F6E3B4, #FFD21E, #FF4D8D) border-box;
  animation: drift 8s linear infinite;
}
@keyframes drift { to { --angle: 360deg; } }
```

## 4. Background

- `--bg` with a dot grid: 1.5 px dots in `--bg-dot`, 24 px spacing, fixed (doesn't scroll).

```css
background-color: var(--bg);
background-image: radial-gradient(var(--bg-dot) 1.5px, transparent 1.5px);
background-size: 24px 24px;
background-attachment: fixed;
```

- Optional ambient light: one very soft radial blob of the gradient (opacity 0.08, blur 120 px) behind the main working area. It must be static, or move so slowly it isn't noticed (60 s+ loop).

## 5. Typography

| Role | Font | Weight | Size / line height |
|---|---|---|---|
| Display (wordmark, demo title) | Inter | 800 | 56 / 1.0, letter-spacing -0.03em |
| H1 | Inter | 700 | 32 / 1.15, -0.02em |
| H2 | Inter | 600 | 22 / 1.25, -0.01em |
| Body | Inter | 400 | 16 / 1.55 |
| Small | Inter | 400 | 14 / 1.5 |
| Label / mono | JetBrains Mono | 500 | 13 / 1.4, +0.01em |
| Code | JetBrains Mono | 400 | 14 / 1.55 |

- Load both fonts self-hosted through `@fontsource-variable/inter` and `@fontsource-variable/jetbrains-mono`, without hitting the CDN at runtime (demos should work offline once cached).
- The brand page doesn't prescribe fonts. Inter + JetBrains Mono match the cover's heavy grotesk headline and mono pill.
- Mono is for: model IDs, stage labels, step counters ("Step 1 of 2"), keyboard shortcuts, badges, file sizes, the footer stack line.
- Use sentence case everywhere. No ALL CAPS, except for keyboard key caps.

## 6. Spacing, radius, layout

- Spacing scale (px): 4, 8, 12, 16, 24, 32, 48, 64, 96.
- Radius:
  - `--r-sm` 8 px: chips, inputs, small buttons
  - `--r-md` 14 px: cards, panels
  - `--r-pill` 999 px: pills, the primary button, the tech badge
  - Generated images: `--r-md` on the frame only. The image itself fills the frame with no extra rounding inside.
- Max content width 1280 px; app layouts use the full viewport height with no page scroll on desktop when possible.
- Breakpoints: 640, 960, 1280.

## 7. Components

Build these once and share them (see section 10).

### 7.1 App header
- Left: Huggy logo (official `hf-logo.svg`, 28 px), then the demo name in Inter 700 20 px. Right: the "tech pill" (7.2) and a GitHub icon link.
- Height 64 px, transparent over the dot grid, 1px `--border` bottom line.

### 7.2 Tech pill
- The signature element from the cover: a rounded pill with a 1.5 px gradient border, `--surface-1` fill, mono text: `Diffusers.js · Transformers.js · WebGPU`. Show only the libraries the demo uses, separated by ` · `.
- Gradient border technique: `border: 1.5px solid transparent; background: linear-gradient(var(--surface-1), var(--surface-1)) padding-box, var(--gradient-webai) border-box;`.
- `--glow-sm` at rest on landing screens only; no glow inside the app header.

### 7.3 Buttons
- **Primary:** pill, gradient border (as 7.2) on `--surface-2`, text `--text` Inter 600 15 px, height 44 px. Hover: `--glow-sm`, and the border animates its gradient position slowly (`background-position`, 3 s). Pressed: `--surface-3`. Exactly one primary button per view.
- **Hero CTA** (landing only, e.g. "Load model", "Write my anthem"): same, height 52 px, `--glow-lg` on hover.
- **Secondary:** `--surface-2`, 1px `--border`, `--r-sm`. Hover: `--border-strong`.
- **Ghost / icon:** no background, `--text-muted`, hover `--surface-2`. Icon size 18 px, use `lucide-react`.
- **Disabled:** 40% opacity, no glow, `cursor: not-allowed`.

### 7.4 Inputs
- `--surface-2`, 1px `--border`, `--r-sm`, height 44 px, Inter 16 px.
- Focus: border `--hf-yellow` + `0 0 0 3px rgba(255,210,30,.18)`. Focus is always yellow, everywhere (keyboard focus rings included), so the brand color doubles as "you are here".
- Placeholder `--text-subtle`.

### 7.5 Chips (genres, styles, presets)
- `--r-pill`, `--surface-2`, 1px `--border`, Inter 500 14 px, height 34 px.
- Selected: border `--hf-yellow`, text `--text`, a 6 px yellow dot before the label. No gradient on chips, so the gradient stays special.

### 7.6 Progress
- Track: 4 px, `--surface-3`, pill radius.
- Fill: `--gradient-webai`, sized to the full track width and revealed with a clip, so the colors don't squash at low progress.
- Indeterminate (kernel compile, "Warming up the GPU"): a 30% wide gradient segment sliding, 1.4 s ease-in-out loop.
- Downloads show mono text on the right: `3.2 / 9.3 GB`.

### 7.7 Stage list (multi-step pipelines)
- Rows: 48 px, `--surface-1`, `--r-sm`. Left: a status icon; middle: a label (Inter 500) and a mono sublabel (model ID); right: a progress bar or elapsed time.
- States:
  - pending: icon `--text-subtle`
  - running: gradient border + `--glow-md` + indeterminate or real progress
  - done: green check, row collapses to 36 px
  - error: `--danger` border and message
  - cancelled: muted, "Stopped"

### 7.8 Media frame (generated image / result panel)
- `--surface-1` fill, 1px `--border`, `--r-md`, square or per the content's aspect ratio.
- While generating: the border switches to the gradient border + `--glow-md`, and the step previews crossfade inside. When it's done, the glow fades out over 600 ms and the border returns to `--border`. The finished image is then shown with nothing on top.
- Empty state: dashed 1px `--border-strong` inner outline, centered `--text-muted` hint.

### 7.9 Model badge
- Mono 12 px pill, `--surface-2`, `--text-muted`: `unsloth/Qwen-Image-2.1-Turbo-GGUF · 9.3 GB`. Click copies the ID. Use it on loading screens and stage rows.

### 7.10 Notices
- Inline notice: `--surface-1`, a 3 px left border in the semantic color, an icon, and text. Use orange for first-load and size warnings, blue for tips (e.g. the unsafe-WebGPU flag), red for errors.
- Toasts: bottom-center, `--surface-3`, `--r-sm`, auto-dismiss after 4 s, max 1 visible.

### 7.11 Footer
- Mono 12 px `--text-subtle`: `Runs locally · Diffusers.js + WebGPU · Model: … (license)`, plus GitHub links. 1px `--border` top line.

## 8. Motion

| Token | Value | Use |
|---|---|---|
| `--ease-out` | `cubic-bezier(.2,.8,.2,1)` | Most transitions |
| `--dur-fast` | 120 ms | Hover, press |
| `--dur-base` | 200 ms | Panels, chips, toasts |
| `--dur-slow` | 600 ms | Glow fade-out, result reveal |

- Step previews crossfade in 150 ms.
- The gradient border shimmer (primary hover, running states) moves `background-position` over 3 s, linear, infinite.
- `prefers-reduced-motion: reduce`: no shimmer, no sliding indeterminate bar (use a static gradient bar with a pulsing opacity of 0.6 to 1 instead), and crossfades become instant.

## 9. Iconography and imagery

- Icons: `lucide-react`, 1.75 px stroke, `currentColor`.
- Logo assets: download the official SVGs from the brand page into `public/brand/` (`hf-logo.svg`, `hf-logo-with-title.svg`, `hf-logo-monochrome.svg`). Use the color logo on dark backgrounds; the monochrome version only where color would compete (e.g. a watermark on exports).
- Huggy character art from the Hugging Face Universe Space may be used for empty states or the landing page, at most one per screen.
- **Export watermark** (social PNGs, video exports): bottom-right, monochrome Huggy 20 px + mono 12 px `Diffusers.js · runs in your browser`, white at 70% opacity on a 40% black pill. Never gradient.

## 10. Implementation (React)

- Put the shared design in a workspace package: `packages/ui` → `@webai-demos/ui`, consumed by both apps in the pnpm monorepo.
  - `tokens.css`: all CSS custom properties from this spec, plus the dot grid on `body`.
  - `fonts.ts`: the fontsource imports.
  - Components: `AppHeader`, `TechPill`, `Button` (variants: `primary | hero | secondary | ghost`), `Input`, `Chip`, `ProgressBar` (determinate/indeterminate), `StageList` / `StageRow`, `MediaFrame` (states: `empty | generating | done | cancelled`), `ModelBadge`, `Notice`, `Toast`, `Footer`.
- Styling: plain CSS Modules + the CSS variables. No CSS-in-JS runtime, and no Tailwind (keep the token file as the single source of truth). If an app already uses Tailwind, map the tokens in its `@theme` block instead of duplicating values.
- A Storybook isn't required. Add one `/ui` route in each app (dev only) that renders every component in every state, for quick visual checks.
- Dark only. No light theme. Set `color-scheme: dark`.

## 11. Per-demo notes

### Lift to Render
- **Override of the earlier demo spec:** the app chrome is dark per this file. The **sketch panel stays light**: a `#FAF8F3` paper surface with a subtle paper grain, because the sketch is exported on white and drawing dark ink on paper feels right. Frame it like a media frame (7.8), with a 1px `--border` around the paper.
- The ink swatches are real ink colors, not neon: black `#111111`, red `#D62E3A`, blue `#2557D6`, green `#1F9D55`, yellow `#E8B400`, brown `#7A4B2A`.
- The result panel uses `MediaFrame`. Its gradient glow while rendering is the main "alive" signal on the page.
- The pause ring timer: a 28 px ring, `--gradient-webai` stroke (conic), filling over the idle delay.
- History strip: 64 px thumbnails, `--r-sm`, selected one with a yellow 2px ring.

### Repo Anthem
- The landing is the most "cover-like" screen: a centered "Repo Anthem" title in solid white Inter 800, set inside a large glowing gradient-outline pill (`--glow-lg`, drifting), with the tech pill below it, then the repo input and genre chips.
- **Result card:** `--surface-1`. The cover image's dominant color (sampled with a canvas downscale) becomes a faint radial tint (opacity 0.12) behind the card, never on the cover itself.
- The title typography presets on the cover are the one place where non-brand fonts are allowed (per genre). They live inside the exported cover, not in the app UI.
- Waveform: bars in `--text-subtle`; the played part is filled with `--gradient-webai`. The playhead is a 2 px `--hf-yellow` line.
- Streaming lyrics view: JetBrains Mono 14 px in a `--surface-1` panel with a blinking yellow block cursor. Section tags (`[chorus]`) are shown as small mono chips in `--neon-violet`.

## 12. Do / Don't

**Do**
- Keep large areas dark and calm, and let the color come from the gradient touches and the generated content.
- Use mono for anything technical.
- Fade the glow out when work finishes.

**Don't**
- Don't use gradient text (any size), gradient backgrounds or gradient-filled chips.
- Don't put glow, tint or filters on generated images or the Huggy logo.
- Don't let several elements fight for the strongest glow.
- Don't use em-dashes in UI copy.
- Don't show speed numbers or speedup claims in the UI.

## 13. Checklist

- [ ] `packages/ui` with `tokens.css`, fonts and all components from section 7
- [ ] Dot grid background, `color-scheme: dark`
- [ ] Official HF logo SVGs in `public/brand/`, unmodified
- [ ] Yellow focus ring on every interactive element (keyboard-tested)
- [ ] No gradient text anywhere; glows only via gradient outlines, with a clear hierarchy
- [ ] `MediaFrame` glow fades out when done; nothing ever overlaid on results
- [ ] Reduced-motion variants work
- [ ] AA contrast checked for all text pairs
- [ ] `/ui` dev route showing every component state
- [ ] Per-demo notes applied (light sketch paper, cover tint, waveform styling)
