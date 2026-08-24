// Tailwind config used only by /design-sync: the app's own config plus the
// authored preview sources, so classes used only in previews are compiled.
import base from "../tailwind.config";

export default {
  ...base,
  content: [
    "./client/index.html",
    "./client/src/**/*.{js,jsx,ts,tsx}",
    "./.design-sync/previews/**/*.{ts,tsx}",
    "./.design-sync/.cache/tw-vocabulary.txt",
  ],
};
