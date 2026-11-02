// Which build is running. A deployment reads dist/build-info.json (written by
// scripts/build-info.mjs before the build); development asks git and uses the build ID "dev",
// which turns off update prompts (Vite reloads the page itself there).
import fs from "fs";
import path from "path";
import { execFileSync } from "child_process";

export type BuildInfo = { buildId: string; commit: string | null; commitDate: string | null; builtAt: string | null };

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
  if (process.env.NODE_ENV === "production") {
    try {
      const raw = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), "dist/build-info.json"), "utf8"));
      cached = { buildId: String(raw.buildId ?? "unknown"), commit: raw.commit ?? null, commitDate: raw.commitDate ?? null, builtAt: raw.builtAt ?? null };
      return cached;
    } catch {
      console.warn("[build] dist/build-info.json missing; update prompts are off for this build");
    }
  }
  cached = { buildId: "dev", commit: git(["rev-parse", "--short", "HEAD"]), commitDate: git(["log", "-1", "--format=%cI"]), builtAt: null };
  return cached;
}
