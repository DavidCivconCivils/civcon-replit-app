// Records which commit was built, and when, in dist/build-info.json (read by server/buildInfo.ts).
// Runs after `npm run build`; the deployed app may not have git history to ask at runtime.
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";

function git(args) {
  try {
    return execFileSync("git", args, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim() || null;
  } catch {
    return null;
  }
}

const info = {
  commit: git(["rev-parse", "--short", "HEAD"]),
  commitDate: git(["log", "-1", "--format=%cI"]),
  builtAt: new Date().toISOString(),
};
mkdirSync("dist", { recursive: true });
writeFileSync("dist/build-info.json", JSON.stringify(info, null, 2) + "\n");
console.log(`build info: commit ${info.commit ?? "unknown"}, built ${info.builtAt}`);
