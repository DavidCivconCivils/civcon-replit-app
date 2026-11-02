import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Plus, GitMerge } from "lucide-react";
import { MergeSuppliersDialog } from "./MergeSuppliersDialog";
import type { SupplierWithCreator } from "./supplierListUtils";

interface SuppliersPageHeaderProps {
  suppliers: SupplierWithCreator[] | undefined;
  canEdit: boolean;
  canDelete: boolean;
  onAdd: () => void;
}

export function SuppliersPageHeader({ suppliers, canEdit, canDelete, onAdd }: SuppliersPageHeaderProps) {
  return (
    <>
      {/* Mobile Top Bar (56px height on mobile) */}
      <div className="md:hidden sticky top-0 z-20 bg-card border-b border-border px-4 py-3 flex items-center justify-between h-14">
        <h1 className="text-lg font-semibold text-foreground">Suppliers</h1>
        <Badge variant="secondary" className="text-xs px-2 py-0.5">
          {suppliers?.length || 0}
        </Badge>
      </div>

      {/* Desktop Page Header */}
      <div className="hidden md:flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-3">
            <h1 className="text-3xl font-bold text-foreground">Suppliers</h1>
            <Badge variant="secondary" className="text-sm px-2.5 py-1">
              {suppliers?.length || 0}
            </Badge>
          </div>
          <p className="text-sm text-muted-foreground">Manage your supplier network</p>
        </div>
      
        {/* Desktop Action Buttons */}
        <div className="flex flex-wrap gap-2">
          {canDelete && suppliers && suppliers.length >= 2 && (
            <MergeSuppliersDialog suppliers={suppliers}>
              <Button
                variant="outline"
                className="h-11"
                data-testid="button-merge-suppliers"
              >
                <GitMerge className="mr-2 h-4 w-4" />
                Merge Suppliers
              </Button>
            </MergeSuppliersDialog>
          )}
        
          {canEdit && (
            <Button 
              onClick={onAdd}
              className="h-11"
              data-testid="button-add-supplier"
            >
              <Plus className="mr-2 h-4 w-4" />
              Add Supplier
            </Button>
          )}
        </div>
      </div>

      {/* Mobile Primary Action - Full Width (48px height) */}
      <div className="md:hidden px-4 pt-2 pb-2">
        {canEdit && (
          <Button 
            onClick={onAdd}
            className="w-full h-12"
            data-testid="button-add-supplier-mobile"
          >
            <Plus className="mr-2 h-5 w-5" />
            Add Supplier
          </Button>
        )}
      
        {/* Mobile Merge Button - Compact */}
        {canDelete && suppliers && suppliers.length >= 2 && (
          <MergeSuppliersDialog suppliers={suppliers}>
            <Button
              variant="ghost"
              className="w-full h-10 mt-2 text-sm"
              data-testid="button-merge-suppliers-mobile"
            >
              <GitMerge className="mr-2 h-4 w-4" />
              Merge Suppliers
            </Button>
          </MergeSuppliersDialog>
        )}
      </div>
    </>
  );
}

