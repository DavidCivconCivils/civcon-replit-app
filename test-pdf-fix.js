// Track the PDF contact information improvement
const { trackUIImprovement } = require('./server/autoChangelogTracker');

// Track this improvement
trackUIImprovement(
  "Cleaned up PDF delivery section to show only site contact, removing duplicate contact information from address field",
  "medium"
);

console.log("✅ PDF contact cleanup improvement tracked automatically");
console.log("This change will appear in the next changelog release");