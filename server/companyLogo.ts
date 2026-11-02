// Company logos: uploaded PNGs (stored in the database) with the legacy file in ./public as a
// fallback. Used by the PDF header and the in-app document previews.
import express, { type Express, type Response } from "express";
import fs from "fs";
import path from "path";
import { eq } from "drizzle-orm";
import { db } from "./db";
import { companyLogos } from "@shared/schema";
import { can } from "./permissions";
import { getCompany } from "./companies";
import { maybeCompanyId } from "./companyContext";
import { imageFormat } from "./pdfFormat";

export type Logo = { data: string; format: "PNG" | "JPEG"; bytes: Buffer };

export const MAX_LOGO_BYTES = 2 * 1024 * 1024;
export const MAX_LOGO_PIXELS = 5000;

/** Width and height from a PNG's IHDR chunk, or null if it isn't a well-formed PNG. */
export function pngSize(bytes: Buffer): { width: number; height: number } | null {
  if (imageFormat(bytes) !== "PNG" || bytes.length < 24) return null;
  if (bytes.toString("ascii", 12, 16) !== "IHDR") return null;
  const width = bytes.readUInt32BE(16);
  const height = bytes.readUInt32BE(20);
  return width > 0 && height > 0 ? { width, height } : null;
}

/** Why an upload can't be used as a logo, or null if it can. */
export function logoProblem(bytes: Buffer): string | null {
  if (!bytes.length) return "No file received";
  if (bytes.length > MAX_LOGO_BYTES) return "The logo must be 2 MB or smaller";
  const size = pngSize(bytes);
  if (!size) return "The logo must be a PNG image";
  if (size.width > MAX_LOGO_PIXELS || size.height > MAX_LOGO_PIXELS) return `The logo must be at most ${MAX_LOGO_PIXELS} pixels wide and high`;
  return null;
}

// Logos are read on every PDF; cache per company. Uploads clear this instance's entry at once,
// other instances pick the change up within the TTL.
const cache = new Map<string, { logo: Logo | null; at: number }>();
const CACHE_MS = 60_000;

function fromFile(logoFile: string | null): Logo | null {
  if (!logoFile) return null;
  const fileName = path.basename(logoFile); // only plain file names under ./public (no traversal)
  for (const logoPath of [path.resolve("./public", fileName), path.resolve("./public/assets", fileName)]) {
    if (!fs.existsSync(logoPath)) continue;
    const bytes = fs.readFileSync(logoPath);
    const format = imageFormat(bytes);
    if (!format) {
      console.warn(`Logo file ${fileName} is not a PNG or JPEG; using the text header.`);
      return null;
    }
    return { data: `data:image/${format.toLowerCase()};base64,${bytes.toString("base64")}`, format, bytes };
  }
  return null;
}

/** The company's uploaded logo, else its logo file, else null. `fallbackFile` is used with no company. */
export async function getLogo(companyId: number | undefined, fallbackFile: string | null = null): Promise<Logo | null> {
  const key = companyId ? `company:${companyId}` : `file:${fallbackFile}`;
  const cached = cache.get(key);
  if (cached && Date.now() - cached.at < CACHE_MS) return cached.logo;

  let logo: Logo | null = null;
  try {
    if (companyId) {
      const [row] = await db.select({ data: companyLogos.data }).from(companyLogos).where(eq(companyLogos.companyId, companyId));
      if (row) {
        const bytes = Buffer.from(row.data, "base64");
        logo = { data: `data:image/png;base64,${row.data}`, format: "PNG", bytes };
      } else {
        logo = fromFile((await getCompany(companyId))?.logoFile ?? null);
      }
    } else {
      logo = fromFile(fallbackFile);
    }
  } catch (error) {
    console.error("Error loading company logo:", error);
  }
  cache.set(key, { logo, at: Date.now() });
  return logo;
}

/**
 * Size (mm) and position to draw an image of `width`x`height` pixels inside a box without
 * stretching or overflowing it: scaled to fit, centred.
 */
export function fitInBox(width: number, height: number, box: { x: number; y: number; w: number; h: number }) {
  const scale = Math.min(box.w / width, box.h / height);
  const w = width * scale;
  const h = height * scale;
  return { x: box.x + (box.w - w) / 2, y: box.y + (box.h - h) / 2, w, h };
}

async function requireCompanyAdmin(req: any, res: Response): Promise<number | null> {
  if (!(await can(req.user, "companies.manage"))) {
    res.status(403).json({ message: "Only admins can manage companies" });
    return null;
  }
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0 || !(await getCompany(id))) {
    res.status(404).json({ message: "Company not found" });
    return null;
  }
  return id;
}

export function registerCompanyLogoRoutes(app: Express, isAuthenticated: any) {
  // The active company's logo, for in-app document previews.
  app.get("/api/company-logo", isAuthenticated, async (_req: any, res) => {
    const logo = await getLogo(maybeCompanyId());
    if (!logo) return res.status(404).end();
    res.set("Cache-Control", "private, max-age=300");
    res.type(logo.format === "PNG" ? "png" : "jpeg").send(logo.bytes);
  });

  // A given company's logo, for the settings screen.
  app.get("/api/admin/companies/:id/logo", isAuthenticated, async (req: any, res) => {
    const id = await requireCompanyAdmin(req, res);
    if (!id) return;
    const logo = await getLogo(id);
    if (!logo) return res.status(404).end();
    res.set("Cache-Control", "no-store");
    res.type(logo.format === "PNG" ? "png" : "jpeg").send(logo.bytes);
  });

  // Upload: the raw PNG as the request body (the browser has already trimmed and resized it).
  app.put(
    "/api/admin/companies/:id/logo",
    isAuthenticated,
    express.raw({ type: "image/png", limit: MAX_LOGO_BYTES + 1024 }),
    async (req: any, res) => {
      const id = await requireCompanyAdmin(req, res);
      if (!id) return;
      const bytes = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
      const problem = logoProblem(bytes);
      if (problem) return res.status(400).json({ message: problem });
      const size = pngSize(bytes)!;
      const updatedByName = `${req.user.firstName || ""} ${req.user.lastName || ""}`.trim() || req.user.email;
      const values = { data: bytes.toString("base64"), width: size.width, height: size.height, updatedAt: new Date(), updatedByName };
      try {
        await db.insert(companyLogos).values({ companyId: id, ...values })
          .onConflictDoUpdate({ target: companyLogos.companyId, set: values });
        cache.delete(`company:${id}`);
        res.json({ message: "Logo saved", width: size.width, height: size.height });
      } catch (error) {
        console.error("Error saving company logo:", error);
        res.status(500).json({ message: "Failed to save the logo" });
      }
    },
  );

  app.delete("/api/admin/companies/:id/logo", isAuthenticated, async (req: any, res) => {
    const id = await requireCompanyAdmin(req, res);
    if (!id) return;
    try {
      await db.delete(companyLogos).where(eq(companyLogos.companyId, id));
      cache.delete(`company:${id}`);
      res.json({ message: "Logo removed" });
    } catch (error) {
      console.error("Error removing company logo:", error);
      res.status(500).json({ message: "Failed to remove the logo" });
    }
  });
}
