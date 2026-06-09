- [Prod restore via boot-block](prod-restore-boot-block.md) — safest way to run one-time production DB fixes is a boot-block guarded by an env var, using `import pkg from 'pg'` (not named import).
- [Cloud Run promote retry](cloud-run-promote-retry.md) — after consecutive crash-looping deploys, Cloud Run may reject 1-2 healthy builds before settling; retry same code and it succeeds.
- [PDF line-item extraction from Outlook](pdf-lineitem-extraction.md) — how to recover requisition items from PO/req PDFs when DB data is lost.
  