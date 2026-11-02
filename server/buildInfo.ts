// Which build is running: dist/build-info.json in a deployment (written by scripts/build-info.mjs),
// else asked of git (development), else unknown.
import fs from "fs";
import path from "path";
import { execFileSync } from "child_process";

export type BuildInfo = { commit: string | null; commitDate: string | null; builtAt: string | null };

let cached: BuildInfo | null = null;

function git(args: string[]): string | null {
  try {
    return execFileSync("git", args, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], timeout: 3000 }).trim() || null;
  } catch {
    return null;
  }
}

export function getBuildInfo(): BuildInfo {
  if (cached) return cached;
  try {
    const raw = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), "dist/build-info.json"), "utf8"));
    if (process.env.NODE_ENV === "production") {
      cached = { commit: raw.commit ?? null, commitDate: raw.commitDate ?? null, builtAt: raw.builtAt ?? null };
      return cached;
    }
  } catch {
    // no build info file: fall through to git
  }
  cached = { commit: git(["rev-parse", "--short", "HEAD"]), commitDate: git(["log", "-1", "--format=%cI"]), builtAt: null };
  return cached;
}
