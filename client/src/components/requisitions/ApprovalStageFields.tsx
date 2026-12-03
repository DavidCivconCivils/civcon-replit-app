// The part of the approval dialog that changes with the stage: the Contracts note, the
// Financial Controller's QuickBooks coding, or the Finance PO number and that same coding.
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { Requisition } from "@shared/schema";
import ItemCodingTable, { type ItemCoding } from "./ItemCodingTable";
import SupplierVendorPicker from "./SupplierVendorPicker";
import ProjectCustomerPicker from "./ProjectCustomerPicker";

export type ApprovalStage = "contracts" | "financial_controller" | "final" | null;

interface PoSuggestion {
  suggested: string | null;
  source: "quickbooks" | "portal" | null;
}

interface Props {
  stage: ApprovalStage;
  requisition: Requisition | undefined;
  requisitionId: number | null;
  disabled: boolean;
  onCodingChange: (coding: ItemCoding[]) => void;
  poNumber: string;
  onPoNumberChange: (value: string) => void;
  suggestion: PoSuggestion | undefined;
  isFetchingSuggestion: boolean;
  onUseNextNumber: () => void;
}

export default function ApprovalStageFields({
  stage, requisition, requisitionId, disabled, onCodingChange,
  poNumber, onPoNumberChange, suggestion, isFetchingSuggestion, onUseNextNumber,
}: Props) {
  // Finance/Admin see the Financial Controller's allocation note read-only.
  const fcNote = requisition?.status === "financial_controller_approved" ? requisition.financialControllerNote : null;

  return (
    <>
      {fcNote && (
        <div className="rounded-lg border border-primary/30 bg-primary/5 p-3">
          <p className="text-sm font-semibold text-foreground">
            Allocation note from Financial Controller
            {requisition?.financialControllerApprovedByName ? ` (${requisition.financialControllerApprovedByName})` : ""}
          </p>
          <p className="mt-1 whitespace-pre-wrap text-sm text-foreground">{fcNote}</p>
        </div>
      )}

      {stage === "contracts" && (
        <div className="rounded-lg bg-primary/10 p-3 text-sm text-primary">
          <strong>Contracts Manager Approval:</strong> approving this requisition sends it to the Financial Controller for review.
        </div>
      )}

      {stage === "financial_controller" && (
        <>
          <ProjectCustomerPicker projectId={requisition?.projectId} disabled={disabled} />
          <SupplierVendorPicker supplierId={requisition?.supplierId} orderVendorId={requisition?.qbVendorId} disabled={disabled} />
          {requisitionId !== null && (
            <ItemCodingTable
              requisitionId={requisitionId}
              supplierId={requisition?.supplierId ?? null}
              projectId={requisition?.projectId ?? null}
              disabled={disabled}
              onChange={onCodingChange}
            />
          )}
        </>
      )}

      {stage === "final" && (
        <>
        <div className="grid gap-4 md:grid-cols-2">
          <div className="grid content-start gap-2">
            <Label htmlFor="poNumber">Purchase Order Number</Label>
            <Input
              id="poNumber"
              placeholder="Enter the PO number"
              value={poNumber}
              onChange={(e) => onPoNumberChange(e.target.value)}
              disabled={disabled}
              maxLength={50}
            />
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
              <span>
                {isFetchingSuggestion
                  ? "Looking up the next number…"
                  : suggestion?.suggested
                    ? `Suggested from ${suggestion.source === "quickbooks" ? "QuickBooks" : "the portal"} (next after the latest PO). You can change it.`
                    : "No previous PO number found to continue from."}
              </span>
              <Button type="button" variant="ghost" size="sm" className="h-8 px-2" onClick={onUseNextNumber} disabled={disabled || isFetchingSuggestion}>
                Use next number
              </Button>
            </div>
          </div>
          <div className="grid content-start gap-3">
            <ProjectCustomerPicker projectId={requisition?.projectId} disabled={disabled} />
            <SupplierVendorPicker supplierId={requisition?.supplierId} orderVendorId={requisition?.qbVendorId} disabled={disabled} />
          </div>
        </div>
        {/* Finance sees the Financial Controller's coding and can correct it before raising the PO */}
        {requisitionId !== null && (
          <ItemCodingTable
            requisitionId={requisitionId}
            supplierId={requisition?.supplierId ?? null}
            projectId={requisition?.projectId ?? null}
            disabled={disabled}
            onChange={onCodingChange}
          />
        )}
        </>
      )}
    </>
  );
}
