// How each requisition delivery method is presented on screens, PDFs and emails.
// Only "delivered" has a delivery address; the stored address text is ignored otherwise.
export function deliveryDisplay(method: string | null | undefined) {
  if (method === "collected") {
    return {
      hasAddress: false,
      methodLabel: "Collection",
      sectionTitle: "Collection Information",
      dateLabel: "Collection Date",
      instructionsLabel: "Collection Instructions",
    };
  }
  if (method === "issue_po") {
    return {
      hasAddress: false,
      methodLabel: "Issue of PO",
      sectionTitle: "Issue of PO",
      dateLabel: "Required By",
      instructionsLabel: "Notes",
    };
  }
  return {
    hasAddress: true,
    methodLabel: "Delivered",
    sectionTitle: "Delivery Information",
    dateLabel: "Delivery Date",
    instructionsLabel: "Delivery Instructions",
  };
}
