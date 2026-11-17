import { Button } from "@/components/ui/button";
import {
  ResponsiveTable,
  ResponsiveTableHeader,
  ResponsiveTableBody,
  ResponsiveTableRow,
  ResponsiveTableCell,
  ResponsiveTableHeaderCell,
  ResponsiveTableActions,
} from "@/components/ui/responsive-table";
import { Edit, Trash2 } from "lucide-react";
import { formatDate, replacedDocumentIds, type InsuranceDocument } from "./complianceTypes";
import { DaysRemainingBadge } from "./DaysRemainingBadge";

interface InsuranceDocumentTableProps {
  documents: InsuranceDocument[];
  canWrite: boolean;
  onEdit: (doc: InsuranceDocument) => void;
  onDelete: (id: number) => void;
}

export function InsuranceDocumentTable({ documents, canWrite, onEdit, onDelete }: InsuranceDocumentTableProps) {
  const replaced = replacedDocumentIds(documents);
  return (
    <div className="hidden md:block overflow-x-auto">
      <ResponsiveTable>
        <ResponsiveTableHeader>
          <ResponsiveTableRow>
            <ResponsiveTableHeaderCell essential>Name</ResponsiveTableHeaderCell>
            <ResponsiveTableHeaderCell hideOnTablet>Type</ResponsiveTableHeaderCell>
            <ResponsiveTableHeaderCell hideOnTablet>Policy Number</ResponsiveTableHeaderCell>
            <ResponsiveTableHeaderCell hideOnTablet>Insurer</ResponsiveTableHeaderCell>
            <ResponsiveTableHeaderCell hideOnTablet>Start Date</ResponsiveTableHeaderCell>
            <ResponsiveTableHeaderCell essential>Expiry Date</ResponsiveTableHeaderCell>
            <ResponsiveTableHeaderCell essential>Days Remaining</ResponsiveTableHeaderCell>
            {canWrite && <ResponsiveTableHeaderCell essential className="text-right">Actions</ResponsiveTableHeaderCell>}
          </ResponsiveTableRow>
        </ResponsiveTableHeader>
        <ResponsiveTableBody>
          {documents.map((doc) => (
            <ResponsiveTableRow key={doc.id} data-testid={`row-document-${doc.id}`} className={replaced.has(doc.id) ? "opacity-60" : undefined}>
              <ResponsiveTableCell essential className="font-semibold">{doc.name}</ResponsiveTableCell>
              <ResponsiveTableCell hideOnTablet>{doc.type}</ResponsiveTableCell>
              <ResponsiveTableCell hideOnTablet>{doc.policyNumber || "-"}</ResponsiveTableCell>
              <ResponsiveTableCell hideOnTablet>{doc.insurer || "-"}</ResponsiveTableCell>
              <ResponsiveTableCell hideOnTablet>{formatDate(doc.startDate)}</ResponsiveTableCell>
              <ResponsiveTableCell essential>{formatDate(doc.expiryDate)}</ResponsiveTableCell>
              <ResponsiveTableCell essential>
                <DaysRemainingBadge expiryDate={doc.expiryDate} replaced={replaced.has(doc.id)} />
              </ResponsiveTableCell>
              {canWrite && (
                <ResponsiveTableCell essential className="text-right">
                  <ResponsiveTableActions>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => onEdit(doc)}
                      aria-label={`Edit ${doc.name}`}
                      data-testid={`button-edit-${doc.id}`}
                    >
                      <Edit className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => onDelete(doc.id)}
                      aria-label={`Delete ${doc.name}`}
                      data-testid={`button-delete-${doc.id}`}
                    >
                      <Trash2 className="h-4 w-4 text-red-500" />
                    </Button>
                  </ResponsiveTableActions>
                </ResponsiveTableCell>
              )}
            </ResponsiveTableRow>
          ))}
        </ResponsiveTableBody>
      </ResponsiveTable>
    </div>
  );
}
