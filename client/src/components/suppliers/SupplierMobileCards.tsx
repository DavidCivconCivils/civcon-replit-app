import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { MobileCardList, MobileCardItem } from "@/components/ui/responsive-table";
import { X, Check, Pencil } from "lucide-react";
import { getStatusConfig, type SupplierEmailEditing, type SupplierWithCreator } from "./supplierListUtils";

interface SupplierMobileCardsProps extends SupplierEmailEditing {
  suppliers: SupplierWithCreator[];
  canEdit: boolean;
  onView: (supplier: SupplierWithCreator) => void;
}

export function SupplierMobileCards({
  suppliers,
  canEdit,
  onView,
  editingEmailId,
  editingEmailValue,
  setEditingEmailValue,
  emailInputRef,
  onEmailEditStart,
  onEmailSave,
  onEmailCancel,
  onEmailKeyDown,
}: SupplierMobileCardsProps) {
  return (
    <MobileCardList breakpoint="md" className="pb-4">
      {suppliers.map((supplier) => {
        const statusConfig = getStatusConfig(supplier);
        const isEditingEmail = editingEmailId === supplier.id;

        return (
          <MobileCardItem
            key={supplier.id}
            onClick={() => onView(supplier)}
            className="bg-card rounded-xl border border-border active:bg-muted transition-colors"
          >
            {/* Supplier Name - 16px semibold */}
            <div className="flex items-start justify-between mb-2" data-testid={`card-supplier-${supplier.id}`}>
              <div className="flex-1">
                <h3 className="text-base font-semibold text-foreground" data-testid={`text-supplier-name-${supplier.id}`}>
                  {supplier.name}
                </h3>
                {/* ID - 12px muted */}
                <p className="text-xs text-muted-foreground mt-0.5" data-testid={`text-supplier-id-${supplier.id}`}>
                  ID {supplier.id}
                </p>
              </div>
              {/* Status Badge */}
              <Badge
                variant={statusConfig.variant}
                className={`text-xs px-2 py-1 rounded-xl ${statusConfig.className}`}
                data-testid={`badge-status-${supplier.id}`}
              >
                {statusConfig.label}
              </Badge>
            </div>

            {/* Email - 14px with ellipsis */}
            <div className="mb-3">
              {isEditingEmail ? (
                <div className="flex items-center gap-2">
                  <Input
                    ref={emailInputRef}
                    type="email"
                    value={editingEmailValue}
                    onChange={(e) => setEditingEmailValue(e.target.value)}
                    onKeyDown={(e) => onEmailKeyDown(e, supplier.id)}
                    className="h-9 text-sm flex-1"
                    style={{ outline: '2px solid #3B82F6', outlineOffset: '2px' }}
                    data-testid={`input-edit-email-${supplier.id}`}
                  />
                  <Button
                    onClick={() => onEmailSave(supplier.id)}
                    size="sm"
                    className="h-9 w-9 p-0 flex-shrink-0"
                    data-testid={`button-save-email-${supplier.id}`}
                  >
                    <Check className="h-4 w-4" />
                  </Button>
                  <Button
                    onClick={onEmailCancel}
                    size="sm"
                    variant="outline"
                    className="h-9 w-9 p-0 flex-shrink-0"
                    data-testid={`button-cancel-edit-email-${supplier.id}`}
                  >
                    <X className="h-4 w-4" />
                  </Button>
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  <a
                    href={`mailto:${supplier.email}`}
                    onClick={(e) => e.stopPropagation()}
                    className="text-sm text-blue-600 hover:underline block truncate flex-1"
                    aria-label={`Email ${supplier.name} at ${supplier.email}`}
                    data-testid={`link-email-${supplier.id}`}
                  >
                    {supplier.email}
                  </a>
                  {canEdit && (
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onEmailEditStart(supplier);
                    }}
                    className="flex-shrink-0 h-9 w-9 flex items-center justify-center text-muted-foreground hover:text-muted-foreground active:text-blue-600 transition-colors rounded-md hover:bg-muted active:bg-blue-50"
                    aria-label={`Edit email for ${supplier.name}`}
                    data-testid={`button-edit-email-${supplier.id}`}
                  >
                    <Pencil className="h-4 w-4" />
                  </button>
                  )}
                </div>
              )}
            </div>

            {/* View Button - 44px height, full width */}
            <Button
              onClick={(e) => {
                e.stopPropagation();
                onView(supplier);
              }}
              variant="outline"
              className="w-full h-11"
              aria-label={`View supplier details - ${supplier.name}`}
              data-testid={`button-view-${supplier.id}`}
            >
              View
            </Button>
          </MobileCardItem>
        );
      })}
    </MobileCardList>
  );
}
