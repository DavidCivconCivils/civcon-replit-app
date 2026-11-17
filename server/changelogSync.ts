// Writes release notes (system updates) from the commits in this build. Runs when the app starts
// and when an administrator presses "Sync from Git"; safe to run repeatedly or from several
// instances, because it only adds bullets an entry doesn't already list.
import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { db } from "./db";
import { changeLogs, systemSettings, users } from "@shared/schema";
import { getBuildCommits } from "./buildInfo";
import { commitsAfter, groupCommits, newBullets } from "./changelogCommits";

const LAST_COMMIT_KEY = "changelog_last_commit";
const IMPACT = { security: "high", feature: "medium", bugfix: "low", improvement: "low" } as const;

export type SyncResult = { created: number; updated: number; entries: string[] };

let running = false;

async function entryAuthor(): Promise<string | null> {
  const [admin] = await db
    .select({ id: users.id })
    .from(users)
    .where(and(eq(users.isActive, true), inArray(users.role, ["admin", "developer"])))
    .orderBy(asc(users.createdAt))
    .limit(1);
  return admin?.id ?? null;
}

export async function syncChangelogFromCommits(createdBy?: string): Promise<SyncResult> {
  const result: SyncResult = { created: 0, updated: 0, entries: [] };
  if (running) return result;
  running = true;
  try {
    const commits = getBuildCommits();
    if (commits.length === 0) return result;

    const [last] = await db.select({ value: systemSettings.value }).from(systemSettings).where(eq(systemSettings.key, LAST_COMMIT_KEY));
    const lastHash = typeof (last?.value as any)?.hash === "string" ? (last!.value as any).hash : null;
    const [latest] = await db.select({ releaseDate: changeLogs.releaseDate }).from(changeLogs).orderBy(desc(changeLogs.releaseDate)).limit(1);

    const pending = commitsAfter(commits, lastHash, latest?.releaseDate ?? null);
    if (pending.length > 0) {
      const author = createdBy ?? (await entryAuthor());
      if (!author) {
        console.warn("[changelog] no administrator to attribute release notes to; skipping");
        return result;
      }

      for (const group of groupCommits(pending)) {
        const [existing] = await db
          .select({ id: changeLogs.id, description: changeLogs.description })
          .from(changeLogs)
          .where(and(eq(changeLogs.version, group.version), eq(changeLogs.type, group.type)))
          .limit(1);

        if (existing) {
          const added = newBullets(existing.description, group.bullets);
          if (added.length === 0) continue;
          await db
            .update(changeLogs)
            .set({ description: `${existing.description}\n${added.map((b) => `• ${b}`).join("\n")}`, updatedAt: new Date() })
            .where(eq(changeLogs.id, existing.id));
          result.updated += 1;
        } else {
          await db.insert(changeLogs).values({
            version: group.version,
            type: group.type,
            title: group.bullets[0].slice(0, 255),
            description: group.bullets.map((b) => `• ${b}`).join("\n"),
            impact: IMPACT[group.type],
            affectedRoles: ["all"],
            status: "released",
            isVisible: true,
            releaseDate: group.date,
            createdBy: author,
          });
          result.created += 1;
        }
        result.entries.push(group.bullets[0]);
      }
    }

    const value = { hash: commits[0].hash };
    await db
      .insert(systemSettings)
      .values({ key: LAST_COMMIT_KEY, value, updatedAt: new Date() })
      .onConflictDoUpdate({ target: systemSettings.key, set: { value, updatedAt: new Date() } });
    return result;
  } finally {
    running = false;
  }
}
