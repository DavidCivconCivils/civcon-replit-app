// Gives each build an ID and records it, with the commit and time, in dist/build-info.json.
// Runs before `vite build`: the client bundle embeds the ID (vite.config.ts) and the server
// reports it (server/buildInfo.ts), so open tabs can tell when a newer build is live.
// (The deployed app may not have git history to ask at runtime.)
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";

function git(args) {
  try {
    return execFileSync("git", args, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim() || null;
  } catch {
    return null;
  }
}

const builtAt = new Date().toISOString();
const commit = git(["rev-parse", "--short", "HEAD"]);
const info = {
  buildId: `${commit ?? "nogit"}-${Date.parse(builtAt).toString(36)}`,
  commit,
  commitDate: git(["log", "-1", "--format=%cI"]),
  builtAt,
};
mkdirSync("dist", { recursive: true });
writeFileSync("dist/build-info.json", JSON.stringify(info, null, 2) + "\n");
console.log(`build ${info.buildId} (commit ${commit ?? "unknown"}, ${builtAt})`);
