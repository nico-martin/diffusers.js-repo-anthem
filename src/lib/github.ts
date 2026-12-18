import type { RepoInfo } from "./types";

export class GitHubFetchError extends Error {
  readonly code: "invalid" | "not_found" | "rate_limit" | "network";

  constructor(code: "invalid" | "not_found" | "rate_limit" | "network", message: string) {
    super(message);
    this.name = "GitHubFetchError";
    this.code = code;
  }
}

export function parseRepoInput(raw: string): { owner: string; repo: string } | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // Accept full URL or github.com/owner/repo or owner/repo
  const cleaned = trimmed
    .replace(/^https?:\/\//i, "")
    .replace(/^(?:www\.)?github\.com\//i, "")
    .replace(/[?#].*$/, "")
    .replace(/\/+$/, "");

  const parts = cleaned.split("/").filter(Boolean);
  if (parts.length < 2) return null;

  const owner = parts[0].trim();
  const repo = parts[1].replace(/\.git$/i, "").trim();

  if (!/^[A-Za-z0-9_.-]+$/.test(owner) || !/^[A-Za-z0-9_.-]+$/.test(repo)) {
    return null;
  }
  return { owner, repo };
}

export function cleanReadme(raw: string, maxChars = 6000): string {
  let text = raw.replace(/\r\n/g, "\n");

  // Strip HTML comments
  text = text.replace(/<!--[\s\S]*?-->/g, " ");

  // Replace fenced code blocks with only the first meaningful line as a hint
  text = text.replace(/```[^\n]*\n([\s\S]*?)```/g, (_match, body: string) => {
    const firstLine = body
      .split("\n")
      .map((line) => line.trim())
      .find((line) => line.length > 0 && !line.startsWith("//") && !line.startsWith("#!"));
    if (!firstLine) return "\n";
    return `\n[code hint: ${firstLine.slice(0, 120)}]\n`;
  });

  // Strip badge links: [![alt](img)](url)
  text = text.replace(/\[!\[[^\]]*\]\([^)]*\)\]\([^)]*\)/g, " ");

  // Strip markdown images: ![alt](url)
  text = text.replace(/!\[[^\]]*\]\([^)]*\)/g, " ");

  // Strip reference-style images: ![alt][ref]
  text = text.replace(/!\[[^\]]*\]\[[^\]]*\]/g, " ");

  // Replace markdown links [text](url) with just text
  text = text.replace(/\[([^\]]+)\]\((?:[^()\s]+|\([^)]*\))*\)/g, "$1");

  // Replace reference-style links [text][ref] with text
  text = text.replace(/\[([^\]]+)\]\[[^\]]*\]/g, "$1");

  // Remove reference link definitions: [ref]: https://...
  text = text.replace(/^\s*\[[^\]]+\]:\s*\S+.*$/gm, "");

  // Strip HTML tags
  text = text.replace(/<\/?[A-Za-z][^>]*>/g, " ");

  // Strip markdown tables (lines with pipes or separator rows)
  const lines = text.split("\n");
  const filteredLines: string[] = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    const isTableSep = /^\|?[\s:-]+\|[\s|:-]*$/.test(line);
    const isTableRow = line.startsWith("|") && line.endsWith("|") && line.split("|").length >= 3;
    if (isTableSep || isTableRow) continue;
    filteredLines.push(lines[i]);
  }
  text = filteredLines.join("\n");

  // Strip bare URLs
  text = text.replace(/https?:\/\/\S+/g, "");

  // Collapse excessive whitespace and blank lines
  text = text
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  if (text.length > maxChars) {
    text = text.slice(0, maxChars).trimEnd() + "\n...";
  }
  return text;
}

export async function fetchRepoAndReadme(
  owner: string,
  repo: string,
  signal?: AbortSignal,
): Promise<RepoInfo> {
  const repoUrl = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`;
  const readmeUrl = `${repoUrl}/readme`;

  let repoRes: Response;
  try {
    repoRes = await fetch(repoUrl, {
      headers: { Accept: "application/vnd.github+json" },
      signal,
    });
  } catch (err) {
    if (signal?.aborted) throw err;
    throw new GitHubFetchError("network", "Could not reach GitHub. Check your internet connection and try again.");
  }

  if (repoRes.status === 404) {
    throw new GitHubFetchError(
      "not_found",
      `Repo "${owner}/${repo}" was not found. Make sure it exists and is public.`,
    );
  }
  if (repoRes.status === 403 || repoRes.status === 429) {
    throw new GitHubFetchError("rate_limit", "GitHub says slow down, try again in a few minutes.");
  }
  if (!repoRes.ok) {
    throw new GitHubFetchError("network", `GitHub returned HTTP ${repoRes.status}. Try again in a moment.`);
  }

  const meta = (await repoRes.json()) as {
    full_name?: string;
    description?: string | null;
    topics?: string[];
    language?: string | null;
    stargazers_count?: number;
  };

  let readmeRaw = "";
  let readmeFallbackUsed = false;

  try {
    const readmeRes = await fetch(readmeUrl, {
      headers: { Accept: "application/vnd.github.raw" },
      signal,
    });

    if (readmeRes.status === 403 || readmeRes.status === 429) {
      throw new GitHubFetchError("rate_limit", "GitHub says slow down, try again in a few minutes.");
    }
    if (readmeRes.ok) {
      readmeRaw = await readmeRes.text();
    }
  } catch (err) {
    if (err instanceof GitHubFetchError) throw err;
    if (signal?.aborted) throw err;
    // Ignore non-rate-limit README failures and fall back to metadata
  }

  let readmeClean = cleanReadme(readmeRaw, 6000);
  if (readmeClean.length < 40) {
    readmeFallbackUsed = true;
    const parts: string[] = [];
    if (meta.description) parts.push(`Description: ${meta.description}`);
    if (meta.topics && meta.topics.length > 0) parts.push(`Topics: ${meta.topics.join(", ")}`);
    if (meta.language) parts.push(`Primary language: ${meta.language}`);
    readmeClean =
      parts.length > 0
        ? parts.join("\n")
        : `Open-source software project named ${owner}/${repo}.`;
  }

  return {
    owner,
    repo,
    fullName: meta.full_name || `${owner}/${repo}`,
    description: meta.description || "",
    topics: Array.isArray(meta.topics) ? meta.topics : [],
    language: meta.language || "",
    stars: typeof meta.stargazers_count === "number" ? meta.stargazers_count : 0,
    readmeClean,
    readmeFallbackUsed,
  };
}
