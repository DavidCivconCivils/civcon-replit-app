---
  name: PDF line-item extraction from Outlook
  description: How to recover lost requisition_items rows from original PO/requisition PDFs stored in the Outlook sent-items folder.
  ---

  ## Rule
  When requisition_items are lost, extract them from the original PO PDFs (subject "Purchase Order: <PO>") in the Outlook sent-items folder via ReplitConnectors proxy. Validate sum(items)==requisition.total_amount before writing anything.

  **Why:** The PO PDF is the last reliable record of itemized breakdown after a DB data loss. The requisition PDF is a fallback for reqs without POs. Email body only contains totals — always use the PDF attachment.

  **How to apply:**
  1. Anchor on PO number (unique) not REQ number — REQ numbers can be reused after data loss (test reqs get re-issued same number).
  2. Use `pdf-parse` v2: `new PDFParse({ data: new Uint8Array(buf) })` then `.getText()`. Multi-page PDFs repeat "Purchase Order Items" header; slice from first occurrence to first "\nTotal: £" to capture all pages.
  3. Item line regex: `/^(\d+)\s+(.+?)\s+(\d[\d,]*\.\d{3})\s+(\S+)\s+£([\d,]+\.\d{2})\s+£([\d,]+\.\d{2})$/`
  4. Long descriptions are truncated with "..." by jsPDF-autotable in the PDF itself — unrecoverable.
  5. `requisition_items` fields are plaintext (not encrypted). Insert description/quantity/unit/unitPrice/totalPrice directly.
  6. Write to prod via the boot-block pattern (RUN_PROD_ITEMS_RESTORE=true). The restore is idempotent: delete placeholder, insert real items, revalidate sum on every boot.
  