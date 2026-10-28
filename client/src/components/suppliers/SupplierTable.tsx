import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  ResponsiveTable,
  ResponsiveTableHeader,
  ResponsiveTableBody,
  ResponsiveTableRow,
  ResponsiveTableCell,
  ResponsiveTableHeaderCell,
  ResponsiveTableActions,
} from "@/components/ui/responsive-table";
import { ArrowUpDown, ArrowUp, ArrowDown } from "lucide-react";
import { getStatusConfig, type SupplierEmailEditing, type SupplierWithCreator } from "./supplierListUtils";

interface SupplierTableProps extends SupplierEmailEditing {
  suppliers: SupplierWithCreator[];
  sortField: string;
  sortDirection: 'asc' | 'desc';
  onSort: (field: string) => void;
  onView: (supplier: SupplierWithCreator) => void;
}

function SortIndicator({ field, sortField, sortDirection }: { field: string; sortField: string; sortDirection: 'asc' | 'desc' }) {
  if (sortField !== field) {
    return <ArrowUpDown className="h-3.5 w-3.5 opacity-0 group-hover:opacity-40 transition-opacity" />;
  }
  return sortDirection === 'asc' ?
    <ArrowUp className="h-3.5 w-3.5" /> :
    <ArrowDown className="h-3.5 w-3.5" />;
}

export function SupplierTable({
  suppliers,
  sortField,
  sortDirection,
  onSort,
  onView,
  editingEmailId,
  editingEmailValue,
  setEditingEmailValue,
  emailInputRef,
  onEmailEditStart,
  onEmailSave,
  onEmailKeyDown,
}: SupplierTableProps) {
  return (
    <div className="hidden md:block">
    <ResponsiveTable minWidth={640}>
      <ResponsiveTableHeader>
        <ResponsiveTableRow className="border-b border-border hover:bg-transparent">
          {/* Supplier column (left-aligned) - essential */}
          <ResponsiveTableHeaderCell
            essential
            className="px-6 py-4 text-left cursor-pointer group hover:bg-muted transition-colors"
          >
            <div
              className="flex items-center gap-2 text-xs font-semibold text-muted-foreground uppercase tracking-wide"
              onClick={() => onSort('name')}
            >
              Supplier
              <SortIndicator field="name" sortField={sortField} sortDirection={sortDirection} />
            </div>
          </ResponsiveTableHeaderCell>

          {/* Email column (left-aligned) - hidden on mobile */}
          <ResponsiveTableHeaderCell
            hideOnMobile
            className="px-4 py-4 text-left"
          >
            <div className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">
              Email
            </div>
          </ResponsiveTableHeaderCell>

          {/* Status column (center-aligned) - essential */}
          <ResponsiveTableHeaderCell
            essential
            className="px-4 py-4 text-center cursor-pointer group hover:bg-muted transition-colors"
          >
            <div
              className="flex items-center justify-center gap-2 text-xs font-semibold text-muted-foreground uppercase tracking-wide"
              onClick={() => onSort('status')}
            >
              Status
              <SortIndicator field="status" sortField={sortField} sortDirection={sortDirection} />
            </div>
          </ResponsiveTableHeaderCell>

          {/* Actions column (right-aligned) - essential */}
          <ResponsiveTableHeaderCell
            essential
            className="px-6 py-4 text-right"
          >
            <div className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">
              Actions
            </div>
          </ResponsiveTableHeaderCell>
        </ResponsiveTableRow>
      </ResponsiveTableHeader>
      <ResponsiveTableBody>
        {suppliers.map((supplier) => {
          const statusConfig = getStatusConfig(supplier);
          const isEditingEmail = editingEmailId === supplier.id;

          return (
            <ResponsiveTableRow
              key={supplier.id}
              /* P1: Row hover with light background and smooth transition */
              className="border-b border-border hover:bg-muted transition-colors duration-200"
            >
              {/* Supplier Cell - Name (16px semibold) + ID (12px muted) - essential */}
              <ResponsiveTableCell essential className="px-6 py-3">
                <div data-testid={`row-supplier-${supplier.id}`}>
                  <div className="text-base font-semibold text-foreground" data-testid={`text-supplier-name-${supplier.id}`}>
                    {supplier.name}
                  </div>
                  <div className="text-xs text-muted-foreground mt-0.5" data-testid={`text-supplier-id-${supplier.id}`}>
                    ID {supplier.id}
                  </div>
                </div>
              </ResponsiveTableCell>

              {/* Contact Cell - Email (14px link style, clickable mailto) - hidden on mobile */}
              {/* P1: Inline editing - double-click to edit, Enter to save, Esc to cancel */}
              <ResponsiveTableCell hideOnMobile className="px-4 py-3">
                {isEditingEmail ? (
                  <Input
                    ref={emailInputRef}
                    type="email"
                    value={editingEmailValue}
                    onChange={(e) => setEditingEmailValue(e.target.value)}
                    onKeyDown={(e) => onEmailKeyDown(e, supplier.id)}
                    onBlur={() => onEmailSave(supplier.id)}
                    className="h-9 text-sm"
                    /* P1: Focus ring - 2px outline meeting contrast */
                    style={{ outline: '2px solid #3B82F6', outlineOffset: '2px' }}
                    data-testid={`input-edit-email-${supplier.id}`}
                  />
                ) : (
                  <a
                    href={`mailto:${supplier.email}`}
                    onDoubleClick={(e) => {
                      e.preventDefault();
                      onEmailEditStart(supplier);
                    }}
                    /* P0: 14px link style */
                    className="text-sm text-blue-600 hover:underline inline-block"
                    /* P2: ARIA label */
                    aria-label={`Email ${supplier.name} at ${supplier.email}`}
                    data-testid={`link-email-${supplier.id}`}
                  >
                    {supplier.email}
                  </a>
                )}
              </ResponsiveTableCell>

              {/* Status Cell - Badge (center-aligned) - essential */}
              <ResponsiveTableCell essential className="px-4 py-3 text-center">
                <Badge
                  variant={statusConfig.variant}
                  /* P0: 12px text, 6px/8px padding, 12px radius */
                  className={`text-xs px-2 py-1.5 rounded-xl inline-flex items-center gap-1 ${statusConfig.className}`}
                  data-testid={`badge-status-${supplier.id}`}
                >
                  {statusConfig.label}
                </Badge>
              </ResponsiveTableCell>

              {/* Actions Cell - "View" button with text label (right-aligned) - essential */}
              {/* P1: Click target minimum 40x40px */}
              <ResponsiveTableCell essential className="px-6 py-3 text-right">
                <ResponsiveTableActions className="justify-end">
                  <Button
                    onClick={() => onView(supplier)}
                    variant="outline"
                    size="sm"
                    /* P1: Minimum 40x40px click target */
                    className="h-10 min-w-[80px]"
                    /* P2: ARIA label with supplier name */
                    aria-label={`View supplier details - ${supplier.name}`}
                    /* P1: Focus ring - 2px outline */
                    style={{ outline: 'none' }}
                    onFocus={(e) => {
                      e.currentTarget.style.outline = '2px solid #3B82F6';
                      e.currentTarget.style.outlineOffset = '2px';
                    }}
                    onBlur={(e) => {
                      e.currentTarget.style.outline = 'none';
                    }}
                    data-testid={`button-view-${supplier.id}`}
                  >
                    View
                  </Button>
                </ResponsiveTableActions>
              </ResponsiveTableCell>
            </ResponsiveTableRow>
          );
        })}
      </ResponsiveTableBody>
    </ResponsiveTable>
    </div>
  );
}
