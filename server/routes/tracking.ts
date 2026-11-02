// Email open tracking.
import { type Express } from "express";
import { isAuthenticated } from "../auth";
import { txDb as db } from "../dbTransaction";
import { emailLogs } from "@shared/schema";
import { eq } from "drizzle-orm";
import { getClientIp } from "./shared";
import { requirePermission } from "../permissions";

export function registerTrackingRoutes(app: Express) {
  // Email Tracking Routes
  // In-process rate limiter for tracking pixel: max 30 hits per (token, ip) per 5 min.
  // Prevents inflated open counts and basic DoS. Single-process only; revisit if scaled.
  const pixelHitWindow = new Map<string, number[]>();
  const PIXEL_RATE_LIMIT = 30;
  const PIXEL_WINDOW_MS = 5 * 60 * 1000;
  const PIXEL_MAP_MAX = 5000;
  const BOT_UA_DENYLIST = [
    'googlebot', 'bingbot', 'ahrefsbot', 'yahoo', 'yandex', 'baidu',
    'facebookexternalhit', 'slackbot', 'discordbot', 'linkedinbot',
    'twitterbot', 'whatsapp', 'telegrambot', 'applebot',
    'headlesschrome', 'phantomjs', 'curl/', 'wget/', 'python-requests',
    'tracking-initialization'
  ];
  function isBotUserAgent(ua: string | undefined): boolean {
    if (!ua || ua.trim().length === 0) return true;
    const lower = ua.toLowerCase();
    return BOT_UA_DENYLIST.some(s => lower.includes(s));
  }
  function pixelHitAllowed(token: string, ip: string): boolean {
    const key = `${token}:${ip}`;
    const now = Date.now();
    const hits = (pixelHitWindow.get(key) || []).filter(t => now - t < PIXEL_WINDOW_MS);
    if (hits.length >= PIXEL_RATE_LIMIT) {
      pixelHitWindow.set(key, hits);
      return false;
    }
    hits.push(now);
    pixelHitWindow.set(key, hits);
    if (pixelHitWindow.size > PIXEL_MAP_MAX) {
      const cutoff = now - PIXEL_WINDOW_MS;
      for (const [k, arr] of pixelHitWindow) {
        const fresh = arr.filter(t => t > cutoff);
        if (fresh.length === 0) pixelHitWindow.delete(k);
        else pixelHitWindow.set(k, fresh);
      }
    }
    return true;
  }
  app.get('/api/track/pixel/:token', async (req, res) => {
    try {
      const { token } = req.params;
      const userAgent = req.get('User-Agent');
      const ipAddress = getClientIp(req);

      // Security validation: Validate token format
      if (!token || !/^[a-fA-F0-9-]{36}$/.test(token)) {
        // Still return pixel even for invalid tokens to avoid suspicion
        const TrackingService = (await import('../trackingService')).default;
        const pixelBuffer = TrackingService.generatePixelBuffer();
        res.setHeader('Content-Type', 'image/png');
        res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
        return res.send(pixelBuffer);
      }

      // Bot/crawler filter and per-(token,ip) rate limit — still return the pixel,
      // but skip the DB write so open counts stay clean.
      const isBot = isBotUserAgent(userAgent);
      const allowed = !isBot && pixelHitAllowed(token, ipAddress || 'unknown');


      // Import tracking service
      const TrackingService = (await import('../trackingService')).default;

      // Find the email log for this tracking token
      const emailLog = allowed ? await db
        .select({
          id: emailLogs.id,
          entityType: emailLogs.emailType,
          entityId: emailLogs.entityId,
          recipientEmail: emailLogs.to
        })
        .from(emailLogs)
        .where(eq(emailLogs.trackingToken, token))
        .limit(1) : [];

      if (allowed && emailLog.length > 0) {
        const log = emailLog[0];

        try {
          // Log the tracking event (don't fail if this fails)
          await TrackingService.logTrackingEvent({
            trackingToken: token,
            eventType: 'opened',
            entityType: log.entityType ?? '',
            entityId: log.entityId ?? 0,
            recipientEmail: log.recipientEmail,
            userAgent,
            ipAddress
          });

          console.log(`Email opened: ${log.recipientEmail} - ${log.entityType} ${log.entityId}`);
        } catch (trackingError) {
          console.error('Failed to log tracking event:', trackingError);
          // Continue to serve pixel even if tracking fails
        }
      } else if (allowed) {
        console.warn(`No email log found for tracking token: ${token}`);
      }
      
      // Serve 1×1 transparent tracking pixel (invisible to recipient)
      const pixelBuffer = TrackingService.generatePixelBuffer();
      res.setHeader('Content-Type', 'image/png');
      res.setHeader('Content-Length', pixelBuffer.length);
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.setHeader('Pragma', 'no-cache');
      res.setHeader('Expires', '0');
      res.send(pixelBuffer);
    } catch (error) {
      console.error('Error tracking pixel:', error);
      // Always return a pixel even if everything fails - critical for email display
      try {
        const TrackingService = (await import('../trackingService')).default;
        const pixelBuffer = TrackingService.generatePixelBuffer();
        res.setHeader('Content-Type', 'image/png');
        res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
        res.send(pixelBuffer);
      } catch (fallbackError) {
        console.error('Failed to generate fallback pixel:', fallbackError);
        // Last resort: return empty response with proper headers
        res.setHeader('Content-Type', 'image/png');
        res.status(200).end();
      }
    }
  });
  
  
  // Tracking statistics API
  app.get('/api/tracking/stats', isAuthenticated, requirePermission('email_tracking.view'), async (req: any, res) => {
    try {
      const { entityType, entityId } = req.query;
      
      const TrackingService = (await import('../trackingService')).default;
      
      if (entityType && entityId) {
        const id = parseInt(entityId);
        if (isNaN(id)) return res.status(400).json({ message: 'Invalid entity ID' });
        const stats = await TrackingService.getEntityTrackingStats(String(entityType), id);
        res.json(stats);
      } else {
        const stats = await TrackingService.getOverallTrackingStats();
        res.json(stats);
      }
    } catch (error) {
      console.error('Error fetching tracking stats:', error);
      res.status(500).json({ message: 'Failed to fetch tracking stats' });
    }
  });
  
  app.get('/api/tracking/emails', isAuthenticated, requirePermission('email_tracking.view'), async (req: any, res) => {
    try {
      const limit = Math.min(500, parseInt(req.query.limit as string) || 50);
      
      const TrackingService = (await import('../trackingService')).default;
      const trackingData = await TrackingService.getEmailTrackingData(limit);
      
      res.json(trackingData);
    } catch (error) {
      console.error('Error fetching email tracking data:', error);
      res.status(500).json({ message: 'Failed to fetch email tracking data' });
    }
  });
}
