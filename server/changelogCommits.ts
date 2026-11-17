// Turning git commits into release-note entries. Pure, so it can be tested without a database.
import type { BuildCommit } from "./buildInfo";

export type ChangeType = "feature" | "bugfix" | "security" | "improvement";
export type CommitGroup = { version: string; date: string; type: ChangeType; bullets: string[] };

/** The UK calendar day (YYYY-MM-DD) of a moment. */
export function ukDay(value: string | Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(value));
}

/**
 * Commits (newest first) that haven't been written up yet. After `lastHash` when it is known;
 * otherwise (first run, or that commit is gone) those on a UK day after `since`, or from the
 * last 30 days when there is no `since`.
 */
export function commitsAfter(commits: BuildCommit[], lastHash: string | null, since: string | null, now = new Date()): BuildCommit[] {
  const known = lastHash ? commits.findIndex((c) => c.hash === lastHash) : -1;
  if (known >= 0) return commits.slice(0, known);
  const floor = since ?? ukDay(new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000));
  return commits.filter((c) => ukDay(c.date) > floor);
}

function commitType(subject: string): ChangeType {
  if (/^feat(\(.*?\))?!?:/i.test(subject)) return "feature";
  if (/^fix(\(.*?\))?!?:/i.test(subject)) return "bugfix";
  if (/^security(\(.*?\))?!?:/i.test(subject)) return "security";
  return "improvement";
}

/** "fix(quickbooks): stop X" becomes "Quickbooks: stop X"; unprefixed subjects stay as they are. */
export function bulletText(subject: string): string {
  const match = /^[a-z]+(?:\((.*?)\))?!?:\s*(.+)$/i.exec(subject.trim());
  if (!match) return subject.trim();
  const [, scope, rest] = match;
  if (!scope) return rest.charAt(0).toUpperCase() + rest.slice(1);
  const label = scope.replace(/[-_]+/g, " ");
  return `${label.charAt(0).toUpperCase() + label.slice(1)}: ${rest}`;
}

/** One group per UK day and type, newest first; the version is the day, as YYYY.MM.DD. */
export function groupCommits(commits: BuildCommit[]): CommitGroup[] {
  const groups = new Map<string, CommitGroup>();
  for (const commit of commits) {
    const date = ukDay(commit.date);
    const type = commitType(commit.subject);
    const key = `${date}:${type}`;
    const group = groups.get(key) ?? { version: date.replace(/-/g, "."), date, type, bullets: [] };
    const bullet = bulletText(commit.subject);
    if (bullet && !group.bullets.includes(bullet)) group.bullets.push(bullet);
    groups.set(key, group);
  }
  return Array.from(groups.values());
}

/** The bullets of `bullets` that `description` doesn't already list. */
export function newBullets(description: string, bullets: string[]): string[] {
  const listed = new Set(description.split("\n").map((line) => line.replace(/^\s*[•\-*]\s*/, "").trim()));
  return bullets.filter((b) => !listed.has(b));
}
