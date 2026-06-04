// Remove stale .jsx duplicates under client/src before Vite runs.
//
// Every .tsx source historically has a stale .jsx duplicate sibling on disk.
// Vite resolves `.jsx` before `.tsx`, so those duplicates silently shadow the
// real TypeScript sources (and cause environment-dependent blank screens).
// This runs as predev/prebuild so dev + deploy always use the .tsx source.
import { readdirSync, statSync, existsSync, unlinkSync } from "node:fs";
import { join, dirname, basename } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "client", "src");

let removed = 0;
let keptOrphans = 0;

function walk(dir) {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const st = statSync(full);
    if (st.isDirectory()) {
      walk(full);
    } else if (entry.endsWith(".jsx")) {
      // Only delete a .jsx that has a .tsx sibling (i.e. a true duplicate).
      const tsxSibling = join(dir, basename(entry, ".jsx") + ".tsx");
      if (existsSync(tsxSibling)) {
        unlinkSync(full);
        removed++;
      } else {
        keptOrphans++;
        console.warn(`[clean-jsx] kept ${full} (no .tsx sibling)`);
      }
    }
  }
}

if (existsSync(root)) {
  walk(root);
}
if (removed > 0 || keptOrphans > 0) {
  console.log(`[clean-jsx] removed ${removed} stale .jsx duplicate(s)${keptOrphans ? `, kept ${keptOrphans} orphan(s)` : ""}`);
}
