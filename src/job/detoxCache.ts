import { execFile } from "child_process";
import fs from "fs";
import path from "path";
import { promisify } from "util";

const execFileAsync = promisify(execFile);

/**
 * Whether builds/detox/<version>/ can be used instead of a Detox build:
 * "fresh" only when TagMango.app exists and .sha (the TagMangoApp commit it
 * was built from, written by scripts/cache-detox-app.js) is the current
 * head of `branch` on origin. Anything unknown counts as not fresh, so the
 * deployment falls back to a full build.
 */
export const detoxCacheStatus = async (
  cacheDir: string,
  branch: string,
  repoDir = "root/TagMangoApp",
): Promise<string> => {
  if (!fs.existsSync(path.join(cacheDir, "TagMango.app"))) return "no app";

  let cachedSha: string;
  try {
    cachedSha = (
      await fs.promises.readFile(path.join(cacheDir, ".sha"), "utf8")
    ).trim();
  } catch {
    return "no .sha";
  }

  let headSha: string | undefined;
  try {
    const { stdout } = await execFileAsync(
      "git",
      ["-C", repoDir, "ls-remote", "origin", `refs/heads/${branch}`],
      { timeout: 30_000 },
    );
    headSha = stdout.split(/\s/)[0];
  } catch (error) {
    return `could not read the head of ${branch}: ${(error as Error).message.split("\n")[0]}`;
  }
  if (!headSha) return `${branch} not found on origin`;

  return cachedSha === headSha
    ? "fresh"
    : `stale: built from ${cachedSha.slice(0, 8)}, ${branch} is at ${headSha.slice(0, 8)}`;
};
