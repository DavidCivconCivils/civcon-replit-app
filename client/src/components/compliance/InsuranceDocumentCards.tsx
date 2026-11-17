import { Button } from "@/components/ui/button";
import { MobileCardList, MobileCardItem } from "@/components/ui/responsive-table";
import { Edit, Trash2 } from "lucide-react";
import { formatDate, replacedDocumentIds, type InsuranceDocument } from "./complianceTypes";
import { DaysRemainingBadge } from "./DaysRemainingBadge";

interface InsuranceDocumentCardsProps {
  documents: InsuranceDocument[];
  canWrite: boolean;
  onEdit: (doc: InsuranceDocument) => void;
  onDelete: (id: number) => void;
}

export function InsuranceDocumentCards({ documents, canWrite, onEdit, onDelete }: InsuranceDocumentCardsProps) {
  const replaced = replacedDocumentIds(documents);
  return (
    <div className="md:hidden">
      <MobileCardList breakpoint="md">
        {documents.map((doc) => (
          <MobileCardItem key={doc.id} className="bg-card border border-border rounded-xl shadow-sm" data-testid={`card-document-${doc.id}`}>
            <div className="space-y-3">
              <div className="flex justify-between items-start gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-foreground truncate">{doc.name}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">{doc.type}</p>
                </div>
                <DaysRemainingBadge expiryDate={doc.expiryDate} replaced={replaced.has(doc.id)} />
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <p className="text-muted-foreground text-[11px] uppercase tracking-wide font-medium">Expiry Date</p>
                  <p className="text-foreground mt-0.5">{formatDate(doc.expiryDate)}</p>
                </div>
                <div>
                  <p className="text-muted-foreground text-[11px] uppercase tracking-wide font-medium">Start Date</p>
                  <p className="text-foreground mt-0.5">{formatDate(doc.startDate)}</p>
                </div>
                <div>
                  <p className="text-muted-foreground text-[11px] uppercase tracking-wide font-medium">Policy Number</p>
                  <p className="text-foreground mt-0.5 truncate">{doc.policyNumber || "-"}</p>
                </div>
                <div>
                  <p className="text-muted-foreground text-[11px] uppercase tracking-wide font-medium">Insurer</p>
                  <p className="text-foreground mt-0.5 truncate">{doc.insurer || "-"}</p>
                </div>
              </div>

              {canWrite && (
                <div className="flex justify-end gap-2 pt-2 border-t border-border">
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-10 px-3 text-muted-foreground border-border hover:bg-muted rounded-lg font-medium"
                    onClick={() => onEdit(doc)}
                    data-testid={`button-mobile-edit-${doc.id}`}
                  >
                    <Edit className="h-4 w-4 mr-1.5" />
                    Edit
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-10 px-3 text-red-600 border-red-200 hover:bg-red-50 rounded-lg font-medium"
                    onClick={() => onDelete(doc.id)}
                    data-testid={`button-mobile-delete-${doc.id}`}
                  >
                    <Trash2 className="h-4 w-4 mr-1.5" />
                    Delete
                  </Button>
                </div>
              )}
            </div>
          </MobileCardItem>
        ))}
      </MobileCardList>
    </div>
  );
}
