# Repo Anthem

Turn a public GitHub repository into a song with lyrics and album art. [Try Repo Anthem on Hugging Face](https://huggingface.co/spaces/nico-martin/repo-anthem) or listen to the three built-in examples without downloading any models.

Generation runs locally in a WebGPU browser. LFM3 writes lyrics from the README, ACE-Step 1.5 XL Turbo (BF16) composes the music and vocals, and Bonsai Image creates the cover. The first generation downloads about 15.8 GB, including 10.8 GB for ACE-Step. Tracks are saved in your browser.

## Run locally

With Node.js 22.18+ and pnpm installed:

```sh
pnpm install
pnpm dev
```

Open the local URL in Chrome or Edge, paste a repository URL, choose a genre, and click **Write my anthem**.

## Build and deploy

`pnpm build` creates the static site in `dist/`. Preview deployment changes with `pnpm run deploy --dry-run`, then publish with `pnpm run deploy`. Deployment requires Git Xet, Git LFS, and write access to the Space. It uses SSH by default.
