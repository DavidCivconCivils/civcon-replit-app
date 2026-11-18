// Once-a-day claims shared by the scheduled jobs. Several server instances may be running
// (Replit Autoscale), so each job claims its day in system_settings before it runs.
import { sql } from "drizzle-orm";
import { db } from "./db";

/** Claims a job for a day; true for exactly one caller per job and day. */
export async function claimDaily(job: string, day: string): Promise<boolean> {
  const value = JSON.stringify({ date: day, claimedAt: new Date().toISOString() });
  const result = await db.execute(sql`
    INSERT INTO system_settings (key, value, updated_at) VALUES (${job}, ${value}::jsonb, now())
    ON CONFLICT (key) DO UPDATE SET value = excluded.value, updated_at = now()
    WHERE system_settings.value->>'date' IS DISTINCT FROM excluded.value->>'date'
    RETURNING key`);
  return result.rows.length > 0;
}
