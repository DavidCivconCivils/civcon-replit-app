import {
  ResponsiveTable,
  ResponsiveTableHeader,
  ResponsiveTableBody,
  ResponsiveTableRow,
  ResponsiveTableCell,
  ResponsiveTableHeaderCell,
  ResponsiveTableActions,
  MobileCardList,
  MobileCardItem,
} from "@/components/ui/responsive-table";
import { Button } from "@/components/ui/button";
import { SupplierItem } from "@shared/schema";
import { formatCurrency } from "@/lib/utils";
import { Edit, Trash2, MoreVertical } from "lucide-react";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";

interface SupplierItemsListProps {
  items: SupplierItem[];
  onEdit: (item: SupplierItem) => void;
  onDelete: (id: number) => void;
}

export function SupplierItemsList({ items, onEdit, onDelete }: SupplierItemsListProps) {
  return (
    <>
      {/* Desktop Table */}
      <div className="hidden sm:block border rounded-md overflow-hidden">
        <ResponsiveTable>
          <ResponsiveTableHeader>
            <ResponsiveTableRow>
              <ResponsiveTableHeaderCell essential>Item Name</ResponsiveTableHeaderCell>
              <ResponsiveTableHeaderCell hideOnMobile>Description</ResponsiveTableHeaderCell>
              <ResponsiveTableHeaderCell essential>Unit Price</ResponsiveTableHeaderCell>
              <ResponsiveTableHeaderCell essential>Unit</ResponsiveTableHeaderCell>
              <ResponsiveTableHeaderCell essential className="w-[100px]">Actions</ResponsiveTableHeaderCell>
            </ResponsiveTableRow>
          </ResponsiveTableHeader>
          <ResponsiveTableBody>
            {items.map((item) => (
              <ResponsiveTableRow key={item.id}>
                <ResponsiveTableCell essential className="font-medium">{item.itemName}</ResponsiveTableCell>
                <ResponsiveTableCell hideOnMobile>{item.description || "—"}</ResponsiveTableCell>
                <ResponsiveTableCell essential>{formatCurrency(parseFloat(item.unitPrice.toString()))}</ResponsiveTableCell>
                <ResponsiveTableCell essential>{item.unit}</ResponsiveTableCell>
                <ResponsiveTableCell essential>
                  <ResponsiveTableActions>
                    <TooltipProvider>
                      {/* Primary Action: Edit (always visible) */}
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => onEdit(item)}
                            className="h-8 w-8"
                            aria-label={`Edit ${item.itemName}`}
                            data-testid={`button-edit-item-${item.id}`}
                          >
                            <Edit className="h-4 w-4" />
                          </Button>
                        </TooltipTrigger>
                        <TooltipContent>Edit Item</TooltipContent>
                      </Tooltip>

                      {/* Secondary Actions: Dropdown Menu */}
                      <DropdownMenu>
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <DropdownMenuTrigger asChild>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-8 w-8"
                                aria-label={`More actions for ${item.itemName}`}
                                data-testid={`button-actions-item-${item.id}`}
                              >
                                <MoreVertical className="h-4 w-4" />
                              </Button>
                            </DropdownMenuTrigger>
                          </TooltipTrigger>
                          <TooltipContent>More Actions</TooltipContent>
                        </Tooltip>
                        <DropdownMenuContent align="end" className="w-40">
                          <DropdownMenuItem
                            className="text-destructive focus:text-destructive"
                            onClick={() => onDelete(item.id)}
                          >
                            <Trash2 size={14} className="mr-2" />
                            Delete Item
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </TooltipProvider>
                  </ResponsiveTableActions>
                </ResponsiveTableCell>
              </ResponsiveTableRow>
            ))}
          </ResponsiveTableBody>
        </ResponsiveTable>
      </div>

      {/* Mobile Card View */}
      <MobileCardList>
          {items.map((item) => (
            <MobileCardItem key={item.id} className="bg-card border-border rounded-xl shadow-sm border">
              <div className="space-y-3">
                <div className="flex justify-between items-start gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-foreground truncate">{item.itemName}</p>
                    {item.description && (
                      <p className="text-xs text-muted-foreground mt-0.5 line-clamp-2">{item.description}</p>
                    )}
                  </div>
                  <div onClick={(e) => e.stopPropagation()}>
                    <div className="flex space-x-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => onEdit(item)}
                        className="h-9 w-9"
                        aria-label={`Edit ${item.itemName}`}
                        data-testid={`button-edit-item-${item.id}`}
                      >
                        <Edit className="h-4 w-4" />
                      </Button>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-9 w-9"
                            aria-label={`More actions for ${item.itemName}`}
                            data-testid={`button-actions-item-${item.id}`}
                          >
                            <MoreVertical className="h-4 w-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-40">
                          <DropdownMenuItem
                            className="text-destructive focus:text-destructive"
                            onClick={() => onDelete(item.id)}
                          >
                            <Trash2 size={14} className="mr-2" />
                            Delete Item
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div>
                    <p className="text-muted-foreground text-[11px] uppercase tracking-wide font-medium">Unit Price</p>
                    <p className="font-semibold text-foreground mt-0.5">{formatCurrency(parseFloat(item.unitPrice.toString()))}</p>
                  </div>
                  <div>
                    <p className="text-muted-foreground text-[11px] uppercase tracking-wide font-medium">Unit</p>
                    <p className="text-foreground mt-0.5">{item.unit}</p>
                  </div>
                </div>
              </div>
            </MobileCardItem>
          ))}
      </MobileCardList>
    </>
  );
}
