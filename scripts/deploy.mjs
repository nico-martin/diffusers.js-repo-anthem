import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const space = "nico-martin/repo-anthem";
const url = `https://huggingface.co/spaces/${space}`;
const root = fileURLToPath(new URL("../", import.meta.url));
const dist = join(root, "dist");
const { values: { "dry-run": dryRun, https, ssh } } = parseArgs({
  options: { "dry-run": { type: "boolean" }, ssh: { type: "boolean" }, https: { type: "boolean" } },
});
if (ssh && https) throw new Error("Choose either --ssh or --https.");

function run(command, args, cwd, statuses = [0]) {
  const result = spawnSync(command, args, { cwd, stdio: "inherit" });
  if (result.error) throw result.error;
  if (!statuses.includes(result.status)) {
    throw new Error(`${command} ${args.join(" ")} failed (${result.signal ?? result.status})`);
  }
  return result.status;
}

function updateReadme(path) {
  const readme = existsSync(path) ? readFileSync(path, "utf8").replaceAll("\r\n", "\n") : "";
  const frontmatter = /^---\n([\s\S]*?)\n---(?:\n|$)/.exec(readme);
  let metadata = frontmatter?.[1] ?? "pinned: false";
  for (const [key, value] of Object.entries({
    title: "Repo Anthem",
    sdk: "static",
    app_file: "index.html",
    // The Hub embeds the static app from a different origin under COEP.
    custom_headers: `
  cross-origin-opener-policy: same-origin
  cross-origin-embedder-policy: credentialless
  cross-origin-resource-policy: cross-origin`,
  })) {
    const field = new RegExp(`^${key}:[^\\n]*(?:\\n[ \\t]+[^\\n]*)*`, "m");
    const entry = `${key}:${value.startsWith("\n") ? "" : " "}${value}`;
    metadata = field.test(metadata) ? metadata.replace(field, entry) : `${metadata.trimEnd()}\n${entry}`;
  }

  const about = `<!-- repo-anthem:about:start -->
Repo Anthem turns a public GitHub repository into a song with lyrics and album art.
Try the examples instantly, or generate your own in a WebGPU browser with LFM3, ACE-Step and Bonsai Image.
Models download on first use. Generated tracks stay in your browser.

[View the source code and local setup instructions on GitHub](https://github.com/nico-martin/diffusers.js-repo-anthem).
<!-- repo-anthem:about:end -->`;
  let body = readme.slice(frontmatter?.[0].length ?? 0)
    .replace(/^Check out the configuration reference at https:\/\/huggingface\.co\/docs\/hub\/spaces-config-reference.*$/gm, "")
    .trim();
  const block = /<!-- repo-anthem:about:start -->[\s\S]*?<!-- repo-anthem:about:end -->/;
  body = block.test(body) ? body.replace(block, about) : `${body}\n\n${about}`.trim();
  writeFileSync(path, `---\n${metadata.trim()}\n---\n\n${body}\n`);
}

run("pnpm", ["run", "build"], root);
if (!existsSync(join(dist, "index.html"))) throw new Error("Missing dist/index.html after build.");

const temp = mkdtempSync(join(tmpdir(), "repo-anthem-deploy-"));
const checkout = join(temp, "space");
const git = (...args) => run("git", args, checkout);
try {
  const remote = https ? url : `git@hf.co:spaces/${space}`;
  if (!https) {
    // Pin the public host key for this process only. Verify rotations against
    // https://huggingface.co/docs/hub/security-git-ssh before changing it.
    const hosts = join(temp, "known_hosts");
    writeFileSync(hosts, "hf.co ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIGNYgm/8BnQtYUvEuKYVv0k7zbhdJO7P+EdZMOlMqVVb\n");
    process.env.GIT_SSH_COMMAND =
      `ssh -o StrictHostKeyChecking=yes -o HostKeyAlgorithms=ssh-ed25519 -o UserKnownHostsFile='${hosts.replaceAll("'", "'\\''")}'`;
  }
  run("git", ["clone", "--depth", "1", "--branch", "main", remote, checkout], root);
  git("xet", "install", "--local");
  git("lfs", "track", "*.wasm", "*.mp3", "*.webp", "*.woff2");

  // Replace the previous build only inside this disposable clone.
  const reserved = new Set([".git", ".gitattributes", "README.md"]);
  for (const entry of readdirSync(checkout)) {
    if (!reserved.has(entry)) rmSync(join(checkout, entry), { recursive: true, force: true });
  }
  for (const entry of readdirSync(dist)) {
    if (!reserved.has(entry)) cpSync(join(dist, entry), join(checkout, entry), { recursive: true });
  }
  updateReadme(join(checkout, "README.md"));
  git("add", "--all");
  const changed = run("git", ["diff", "--cached", "--quiet"], checkout, [0, 1]);
  if (!changed) {
    console.log("The Space is already up to date.");
  } else if (dryRun) {
    git("diff", "--cached", "--stat");
    git("diff", "--cached", "--", "README.md", ".gitattributes");
    console.log(`Dry run complete. No commit or push to ${url}.`);
  } else {
    git("commit", "-m", "Deploy Repo Anthem production build");
    git("push", "origin", "HEAD:main");
    console.log(`Pushed production build to ${url}`);
  }
} finally {
  rmSync(temp, { recursive: true, force: true });
}
