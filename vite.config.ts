import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "path";
import fs from "fs";
import runtimeErrorOverlay from "@replit/vite-plugin-runtime-error-modal";

// Resolve the optional Replit-only cartographer plugin defensively. A failed or
// slow top-level await on this import would otherwise silently stall server boot
// (this Vite config is loaded transitively during dev startup).
const optionalPlugins: any[] = [];
if (process.env.NODE_ENV !== "production" && process.env.REPL_ID !== undefined) {
  try {
    const m = await import("@replit/vite-plugin-cartographer");
    optionalPlugins.push(m.cartographer());
  } catch (err) {
    console.warn(
      "[vite] @replit/vite-plugin-cartographer unavailable, continuing without it:",
      (err as Error)?.message || err,
    );
  }
}

// The build's ID (written by scripts/build-info.mjs, which runs first) is compiled into the
// client so an open tab can tell when the server is running a newer build. "dev" otherwise.
// (server/vite.ts imports this config as an object for the dev server, so it can't be a function.)
function buildId(): string {
  if (!process.argv.includes("build")) return "dev"; // `vite build`; the dev server never builds
  try {
    return JSON.parse(fs.readFileSync(path.resolve(import.meta.dirname, "dist/build-info.json"), "utf8")).buildId ?? "unknown";
  } catch {
    return "unknown";
  }
}

export default defineConfig({
  define: {
    __BUILD_ID__: JSON.stringify(buildId()),
  },
  plugins: [
    react(),
    runtimeErrorOverlay(),
    ...optionalPlugins,
  ],
  resolve: {
    // Resolve TS/TSX before JS/JSX so the canonical .tsx sources always win over
    // any stale .jsx duplicates that may exist on disk (Vite's default order puts
    // .jsx before .tsx, which silently shadowed the real source).
    extensions: [".mjs", ".ts", ".tsx", ".js", ".jsx", ".json"],
    alias: {
      "@": path.resolve(import.meta.dirname, "client", "src"),
      "@shared": path.resolve(import.meta.dirname, "shared"),
      "@assets": path.resolve(import.meta.dirname, "attached_assets"),
    },
  },
  root: path.resolve(import.meta.dirname, "client"),
  build: {
    outDir: path.resolve(import.meta.dirname, "dist/public"),
    emptyOutDir: true,
    rollupOptions: {
      output: {
        // Framework code changes rarely: its own chunk keeps it cached across app deploys.
        // Heavy lazy libraries (xlsx, recharts) are deliberately left out so they stay on demand.
        manualChunks(id: string) {
          if (!id.includes("node_modules")) return undefined;
          if (/node_modules\/(react|react-dom|scheduler|@radix-ui|@tanstack)\//.test(id)) return "vendor";
          return undefined;
        },
      },
    },
  },
});
