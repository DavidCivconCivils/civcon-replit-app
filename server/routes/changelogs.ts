// System update (changelog) entries and emails.
import { type Express } from "express";
import { isAuthenticated } from "../auth";
import { ZodError } from "zod";
import { fromZodError } from "zod-validation-error";
import { txDb as db } from "../dbTransaction";
import { changeLogs } from "@shared/schema";
import { eq, desc } from "drizzle-orm";
import { execFileAsync, ukDateString, parseAffectedRoles, changelogTargetsRole } from "./shared";
import { can, requirePermission } from "../permissions";

export function registerChangelogsRoutes(app: Express) {
  // Change log routes
  app.get('/api/change-logs', isAuthenticated, requirePermission('changelog.view'), async (req: any, res) => {
    try {
      const { changeLogs, userChangeLogReads } = await import('@shared/schema');
      const { eq, desc, and, isNull } = await import('drizzle-orm');
      
      // Get all visible change logs for the user's role
      const userRole = req.user.role;
      const logs = await db
        .select({
          id: changeLogs.id,
          version: changeLogs.version,
          type: changeLogs.type,
          title: changeLogs.title,
          description: changeLogs.description,
          howToUse: changeLogs.howToUse,
          impact: changeLogs.impact,
          affectedRoles: changeLogs.affectedRoles,
          isVisible: changeLogs.isVisible,
          releaseDate: changeLogs.releaseDate,
          createdBy: changeLogs.createdBy,
          createdAt: changeLogs.createdAt,
          updatedAt: changeLogs.updatedAt,
          readAt: userChangeLogReads.readAt,
        })
        .from(changeLogs)
        .leftJoin(
          userChangeLogReads,
          and(
            eq(userChangeLogReads.changeLogId, changeLogs.id),
            eq(userChangeLogReads.userId, req.user.id)
          )
        )
        .where(
          and(
            eq(changeLogs.isVisible, true),
            // Check if user's role is in affectedRoles array
            // This is a simplified check - in production you might want more sophisticated JSON querying
            eq(changeLogs.isVisible, true)
          )
        )
        .orderBy(desc(changeLogs.releaseDate), desc(changeLogs.createdAt));

      // Add isRead property to each log
      const logsWithReadStatus = logs.map(log => ({
        ...log,
        isRead: !!log.readAt,
        affectedRoles: parseAffectedRoles(log.affectedRoles)
      })).filter(log => 
        // Filter by user role
        changelogTargetsRole(log.affectedRoles, userRole)
      );

      res.json(logsWithReadStatus);
    } catch (error) {
      console.error("Failed to fetch change logs:", error);
      res.status(500).json({ message: "Failed to fetch change logs" });
    }
  });
  // Mark change log as read
  app.post('/api/change-logs/:id(\\d+)/mark-read', isAuthenticated, async (req: any, res) => {
    try {
      const { userChangeLogReads } = await import('@shared/schema');
      const changeLogId = parseInt(req.params.id);
      
      if (isNaN(changeLogId)) {
        return res.status(400).json({ message: "Invalid change log ID" });
      }

      const [exists] = await db.select({ id: changeLogs.id }).from(changeLogs).where(eq(changeLogs.id, changeLogId));
      if (!exists) {
        return res.status(404).json({ message: "Change log not found" });
      }

      await db
        .insert(userChangeLogReads)
        .values({
          userId: req.user.id,
          changeLogId,
        })
        .onConflictDoNothing(); // Ignore if already exists

      res.json({ success: true, message: "Change log marked as read" });
    } catch (error) {
      console.error("Failed to mark change log as read:", error);
      res.status(500).json({ message: "Failed to mark change log as read" });
    }
  });
  // Mark all change logs as read
  app.post('/api/change-logs/mark-all-read', isAuthenticated, async (req: any, res) => {
    try {
      const { changeLogs, userChangeLogReads } = await import('@shared/schema');
      const { eq, and, notExists } = await import('drizzle-orm');
      
      // Get all visible change logs that user hasn't read yet
      const unreadLogs = await db
        .select({ id: changeLogs.id })
        .from(changeLogs)
        .where(
          and(
            eq(changeLogs.isVisible, true),
            notExists(
              db.select().from(userChangeLogReads)
                .where(
                  and(
                    eq(userChangeLogReads.userId, req.user.id),
                    eq(userChangeLogReads.changeLogId, changeLogs.id)
                  )
                )
            )
          )
        );

      // Mark all unread logs as read
      if (unreadLogs.length > 0) {
        const readEntries = unreadLogs.map(log => ({
          userId: req.user.id,
          changeLogId: log.id,
        }));

        await db.insert(userChangeLogReads).values(readEntries).onConflictDoNothing();
      }

      res.json({ success: true, message: "All change logs marked as read", count: unreadLogs.length });
    } catch (error) {
      console.error("Failed to mark all change logs as read:", error);
      res.status(500).json({ message: "Failed to mark all change logs as read" });
    }
  });
  // Admin only: Create change log entry
  app.post('/api/change-logs', isAuthenticated, async (req: any, res) => {
    try {
      if (!(await can(req.user, 'changelog.manage'))) {
        return res.status(403).json({ message: "Only admin users can create change logs" });
      }

      const { insertChangeLogSchema, changeLogs } = await import('@shared/schema');
      
      const validatedData = insertChangeLogSchema.parse({
        ...req.body,
        createdBy: req.user.id,
      });

      const [newChangeLog] = await db
        .insert(changeLogs)
        .values({
          ...validatedData,
          releaseDate: validatedData.releaseDate.toISOString().split('T')[0],
        })
        .returning();

      res.status(201).json({ success: true, changeLog: newChangeLog });
    } catch (error) {
      if (error instanceof ZodError) {
        return res.status(400).json({ message: fromZodError(error).message });
      }
      console.error("Failed to create change log:", error);
      res.status(500).json({ message: "Failed to create change log" });
    }
  });
  // Sync changelog entries from git commits (admin only)
  app.post('/api/change-logs/sync-git', isAuthenticated, async (req: any, res) => {
    try {
      if (!(await can(req.user, 'changelog.manage'))) {
        return res.status(403).json({ message: 'Only admin users can sync changelogs from git' });
      }

      // Find most recent changelog entry to determine --since date (desc so we get newest, not oldest)
      const [latestEntry] = await db
        .select({ releaseDate: changeLogs.releaseDate })
        .from(changeLogs)
        .orderBy(desc(changeLogs.releaseDate))
        .limit(1);

      // Commits from the day after the last entry, so a day isn't included twice.
      const since = latestEntry?.releaseDate
        ? new Date(new Date(`${latestEntry.releaseDate}T00:00:00Z`).getTime() + 24 * 60 * 60 * 1000)
        : new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
      const sinceStr = since.toISOString().split('T')[0];

      let gitOutput = '';
      try {
        // Async and without a shell, so it neither blocks the server nor interprets input.
        const { stdout } = await execFileAsync('git', ['log', '--oneline', '--no-merges', `--since=${sinceStr}`], {
          encoding: 'utf8', timeout: 10000, cwd: process.cwd(),
        });
        gitOutput = stdout.trim();
      } catch {
        return res.status(500).json({ message: 'Failed to read git log — is this a git repository?' });
      }

      if (!gitOutput) {
        return res.json({ created: 0, entries: [] });
      }

      const commitGroups: Record<string, string[]> = {};
      for (const line of gitOutput.split('\n')) {
        const message = line.replace(/^[a-f0-9]+\s+/, '').trim();
        if (!message) continue;
        let type: 'feature' | 'bugfix' | 'security' | 'improvement' = 'improvement';
        if (/^feat(\(.*?\))?:/i.test(message)) type = 'feature';
        else if (/^fix(\(.*?\))?:/i.test(message)) type = 'bugfix';
        else if (/^security(\(.*?\))?:/i.test(message)) type = 'security';
        else if (/^(refactor|perf|chore|improvement)(\(.*?\))?:/i.test(message)) type = 'improvement';
        if (!commitGroups[type]) commitGroups[type] = [];
        commitGroups[type].push(message);
      }

      if (Object.keys(commitGroups).length === 0) {
        return res.json({ created: 0, entries: [] });
      }

      // Version and release date are the same UK calendar day.
      const releaseDateStr = ukDateString();
      const version = releaseDateStr.replace(/-/g, '.');

      const existing = await db
        .select({ type: changeLogs.type, version: changeLogs.version })
        .from(changeLogs)
        .where(eq(changeLogs.version, version));
      const existingKeys = new Set(existing.map((e: any) => `${e.version}:${e.type}`));

      const impactMap: Record<string, 'low' | 'medium' | 'high'> = {
        security: 'high', feature: 'medium', bugfix: 'low', improvement: 'low',
      };
      const created: string[] = [];

      for (const [type, messages] of Object.entries(commitGroups)) {
        if (existingKeys.has(`${version}:${type}`)) continue;
        const firstMsg = messages[0].replace(/^[a-z]+(\(.*?\))?:\s*/i, '');
        const title = firstMsg.charAt(0).toUpperCase() + firstMsg.slice(1);
        const description = messages.map(m => `• ${m}`).join('\n');

        // Insert directly — no Zod parse, pass releaseDate as YYYY-MM-DD string
        await db.insert(changeLogs).values({
          version,
          type: type as any,
          title,
          description,
          impact: impactMap[type] ?? 'low',
          affectedRoles: ['all'],
          status: 'released',
          isVisible: true,
          releaseDate: releaseDateStr,
          createdBy: req.user.id,
        });
        created.push(title);
      }

      res.json({ created: created.length, entries: created });
    } catch (error) {
      console.error('Failed to sync changelog from git:', error);
      res.status(500).json({ message: 'Failed to sync changelog from git' });
    }
  });
  // Get pending changes route
  app.get('/api/change-logs/pending', isAuthenticated, async (req: any, res) => {
    try {
      if (!(await can(req.user, 'changelog.manage'))) {
        return res.status(403).json({ message: "Only admin users can view pending changes" });
      }

      const pendingChanges = await db
        .select()
        .from(changeLogs)
        .where(eq(changeLogs.status, 'pending'))
        .limit(1);

      res.json(pendingChanges[0] || null);
    } catch (error) {
      console.error("Failed to fetch pending changes:", error);
      res.status(500).json({ message: "Failed to fetch pending changes" });
    }
  });
}
