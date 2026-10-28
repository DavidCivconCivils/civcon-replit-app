import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Filter, Search, Square, CheckSquare, Send, Loader2, Download } from "lucide-react";

interface PurchaseOrderToolbarProps {
  showFilters: boolean;
  onToggleFilters: () => void;
  isMultiSelectMode: boolean;
  onToggleMultiSelect: () => void;
  selectedCount: number;
  canManage: boolean;
  onBulkEmail: () => void;
  isBulkEmailing: boolean;
  onExport: () => void;
  isExporting: boolean;
  onClearSelection: () => void;
  hasOrders: boolean;
  searchTerm: string;
  onSearchChange: (value: string) => void;
  filtersPanel: ReactNode;
}

export function PurchaseOrderToolbar({
  showFilters,
  onToggleFilters,
  isMultiSelectMode,
  onToggleMultiSelect,
  selectedCount,
  canManage,
  onBulkEmail,
  isBulkEmailing,
  onExport,
  isExporting,
  onClearSelection,
  hasOrders,
  searchTerm,
  onSearchChange,
  filtersPanel,
}: PurchaseOrderToolbarProps) {
  return (
    <div className="bg-card rounded-lg shadow p-3 sm:p-4">
      <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3 sm:gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant={showFilters ? "default" : "outline"}
            className="flex items-center gap-2 text-xs sm:text-sm"
            onClick={onToggleFilters}
            aria-expanded={showFilters}
          >
            <Filter className="h-3 w-3 sm:h-4 sm:w-4" />
            Filter
          </Button>

          <Button
            variant={isMultiSelectMode ? "default" : "outline"}
            className="flex items-center gap-2 text-xs sm:text-sm"
            onClick={onToggleMultiSelect}
          >
            {isMultiSelectMode ? <CheckSquare className="h-3 w-3 sm:h-4 sm:w-4" /> : <Square className="h-3 w-3 sm:h-4 sm:w-4" />}
            <span className="hidden sm:inline">Multi-Select</span>
            <span className="sm:hidden">Multi</span>
          </Button>

          {isMultiSelectMode && selectedCount > 0 && (
            <div className="flex items-center gap-2">
              <span className="text-xs sm:text-sm text-muted-foreground">{selectedCount} selected</span>
              {canManage && (
                <Button
                  size="sm"
                  className="flex items-center gap-2 text-xs sm:text-sm"
                  onClick={onBulkEmail}
                  disabled={isBulkEmailing}
                >
                  {isBulkEmailing ? <Loader2 className="h-3 w-3 sm:h-4 sm:w-4 animate-spin" /> : <Send className="h-3 w-3 sm:h-4 sm:w-4" />}
                  <span className="hidden sm:inline">Email Selected</span>
                  <span className="sm:hidden">Email</span>
                </Button>
              )}
              <Button
                size="sm"
                variant="outline"
                className="flex items-center gap-2 text-xs sm:text-sm"
                onClick={onExport}
                disabled={isExporting}
                aria-label="Export selected to Excel"
                data-testid="button-export-selected"
              >
                <Download className="h-3 w-3 sm:h-4 sm:w-4" />
                <span className="hidden sm:inline">Export</span>
              </Button>
              <Button size="sm" variant="outline" onClick={onClearSelection} className="text-xs sm:text-sm">
                Clear
              </Button>
            </div>
          )}

          {!isMultiSelectMode && hasOrders && (
            <Button
              variant="outline"
              size="sm"
              className="flex items-center gap-2 text-xs sm:text-sm"
              onClick={onExport}
              disabled={isExporting}
              data-testid="button-export-filtered"
            >
              {isExporting ? <Loader2 className="h-3 w-3 sm:h-4 sm:w-4 animate-spin" /> : <Download className="h-3 w-3 sm:h-4 sm:w-4" />}
              <span className="hidden sm:inline">Export to Excel</span>
              <span className="sm:hidden">Export</span>
            </Button>
          )}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search orders..."
            aria-label="Search purchase orders"
            className="pl-10"
            value={searchTerm}
            onChange={(e) => onSearchChange(e.target.value)}
          />
        </div>
      </div>

      {showFilters && filtersPanel}
    </div>
  );
}
