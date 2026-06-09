import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "path";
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

export default defineConfig({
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
  },
});
