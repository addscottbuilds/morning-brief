import "../js/edition-health.js";
import { execFileSync } from "node:child_process";
import { appendFileSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const digestPath = "data/data.json";
const mainRef = "refs/heads/main";
const inspect = (data, now) => globalThis.MorningBriefEdition.inspect(data, now);

export function publishDigest(candidateSource, {
  cwd = process.cwd(), now = Date.now, log = console.log,
  exec = execFileSync, retries = 3,
} = {}) {
  const candidate = JSON.parse(candidateSource);
  const validateCandidate = () => {
    const result = inspect(candidate, now());
    if (result.state !== "current") throw new Error("Candidate digest: " + result.reason);
    return result;
  };
  validateCandidate();
  const temp = mkdtempSync(join(tmpdir(), "morning-brief-publish-"));
  const index = join(temp, "index");
  const git = (args, { indexFile, input } = {}) => exec("git", args, {
    cwd, encoding: "utf8", maxBuffer: 10 * 1024 * 1024,
    env: { ...process.env, ...(indexFile ? { GIT_INDEX_FILE: indexFile } : {}) },
    input, stdio: ["pipe", "pipe", "pipe"],
  }).trim();
  try {
    const blob = git(["hash-object", "-w", "--stdin"], { input: candidateSource });
    for (let attempt = 1; attempt <= retries; attempt++) {
      git(["fetch", "--no-tags", "origin", mainRef]);
      const tip = git(["rev-parse", "FETCH_HEAD"]);
      const listed = git(["ls-tree", tip, "--", digestPath]);
      let winner;
      if (listed) {
        const committed = git(["show", tip + ":" + digestPath]);
        try { winner = JSON.parse(committed); }
        catch { log("Committed digest is unreadable; a valid candidate can replace it."); }
      }
      const next = validateCandidate();
      const existing = inspect(winner, now());
      if (existing.state === "current" && existing.preparedAt >= next.preparedAt) {
        log("Skipping superseded digest; main already holds " + winner.generatedAt + ".");
        return { publish: false, preparedAt: winner.generatedAt };
      }
      git(["read-tree", tip], { indexFile: index });
      git(["update-index", "--add", "--cacheinfo", "100644," + blob + "," + digestPath], { indexFile: index });
      const tree = git(["write-tree"], { indexFile: index });
      const commit = git([
        "-c", "user.name=morning-brief-bot", "-c", "user.email=actions@users.noreply.github.com",
        "commit-tree", tree, "-p", tip, "-m", "Daily data refresh",
      ]);
      try {
        // The server rejects a non-fast-forward if main changes since fetch.
        git(["push", "origin", commit + ":" + mainRef]);
        return { publish: true, preparedAt: candidate.generatedAt };
      } catch (error) {
        if (attempt === retries) {
          throw new Error("Could not write digest to main after " + retries + " attempts.", { cause: error });
        }
        log("Digest push attempt " + attempt + " failed; checking current main again.");
      }
    }
    throw new Error("No digest publication attempts configured.");
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const result = publishDigest(readFileSync(digestPath, "utf8"));
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT,
    "publish=" + result.publish + "\nprepared_at=" + result.preparedAt + "\n");
}
