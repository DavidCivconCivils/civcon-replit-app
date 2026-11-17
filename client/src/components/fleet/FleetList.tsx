import { format, parseISO } from "date-fns";
import { Edit, Trash2, ArrowUp, ArrowDown, ArrowUpDown, RefreshCw } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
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
import type { Vehicle } from "@shared/schema";
import { getDateStatus, type SortField, type SortDirection } from "./fleetTypes";

// The server flags vehicles whose linked driver login has been deactivated.
const driverInactive = (vehicle: Vehicle) => (vehicle as Vehicle & { driverInactive?: boolean }).driverInactive === true;

function EquipmentBadges({ vehicle }: { vehicle: Vehicle }) {
  if (!vehicle.hasChapter8 && !vehicle.hasBeacons) return null;
  return (
    <span className="mt-1 flex flex-wrap gap-1">
      {vehicle.hasChapter8 && <Badge variant="outline" className="text-[10px] px-1.5 py-0" data-testid={`badge-chapter8-${vehicle.id}`}>Ch 8</Badge>}
      {vehicle.hasBeacons && <Badge variant="outline" className="text-[10px] px-1.5 py-0" data-testid={`badge-beacons-${vehicle.id}`}>Beacons</Badge>}
    </span>
  );
}

function DriverInactiveBadge() {
  return (
    <Badge
      variant="outline"
      className="ml-2 border-amber-400 text-amber-700 dark:text-amber-400"
      title="This driver's login has been deactivated. Reassign the vehicle if they have left."
      data-testid="badge-driver-inactive"
    >
      Driver inactive
    </Badge>
  );
}

interface FleetListProps {
  vehicles: Vehicle[];
  onEdit?: (vehicle: Vehicle) => void;
  onDelete?: (id: number) => void;
  onViewDetails: (vehicle: Vehicle) => void;
  onRefreshMot?: (vehicle: Vehicle) => void;
  refreshingIds: Set<number>;
  sortField: SortField;
  sortDirection: SortDirection;
  onSort: (field: SortField) => void;
}

export function FleetList({ vehicles, onEdit, onDelete, onViewDetails, onRefreshMot, refreshingIds, sortField, sortDirection, onSort }: FleetListProps) {
  const formatDateDisplay = (dateStr: string | null) => {
    if (!dateStr) return "-";
    return format(parseISO(dateStr), "dd/MM/yyyy");
  };

  const dateClass = (dateStr: string | null) => {
    const status = getDateStatus(dateStr);
    return status === "expired" ? "text-red-700 font-bold" : status === "expiring-soon" ? "text-orange-600 font-semibold" : "";
  };

  // Sortable header component
  const SortableHeader = ({ field, children, ...rest }: { field: SortField; children: React.ReactNode; hideOnMobile?: boolean; hideOnTablet?: boolean; essential?: boolean }) => {
    const isActive = sortField === field;
    return (
      <ResponsiveTableHeaderCell
        {...rest}
        className="cursor-pointer select-none hover:bg-muted dark:hover:bg-muted"
      >
        <div
          className="flex items-center gap-1"
          onClick={() => onSort(field)}
          data-testid={`header-sort-${field}`}
        >
          {children}
          {isActive ? (
            sortDirection === "asc" ? (
              <ArrowUp className="h-4 w-4 text-primary" />
            ) : (
              <ArrowDown className="h-4 w-4 text-primary" />
            )
          ) : (
            <ArrowUpDown className="h-4 w-4 text-muted-foreground" />
          )}
        </div>
      </ResponsiveTableHeaderCell>
    );
  };

  return (
    <Card>
      <CardContent className="p-0">
        {/* Desktop Table */}
        <div className="hidden md:block">
          <ResponsiveTable>
            <ResponsiveTableHeader>
              <ResponsiveTableRow>
                <SortableHeader field="registration" essential>Registration</SortableHeader>
                <SortableHeader field="make" hideOnMobile>Make / Model</SortableHeader>
                <ResponsiveTableHeaderCell hideOnTablet>Driver</ResponsiveTableHeaderCell>
                <SortableHeader field="motDate" hideOnMobile>MOT Date</SortableHeader>
                <ResponsiveTableHeaderCell hideOnTablet>Tax Date</ResponsiveTableHeaderCell>
                <ResponsiveTableHeaderCell hideOnTablet>Service Date</ResponsiveTableHeaderCell>
                <ResponsiveTableHeaderCell hideOnTablet>Insurance Date</ResponsiveTableHeaderCell>
                <ResponsiveTableHeaderCell essential>Status</ResponsiveTableHeaderCell>
                <ResponsiveTableHeaderCell essential className="text-right">Actions</ResponsiveTableHeaderCell>
              </ResponsiveTableRow>
            </ResponsiveTableHeader>
            <ResponsiveTableBody>
              {vehicles.length === 0 ? (
                <ResponsiveTableRow>
                  <ResponsiveTableCell essential colSpan={9} className="text-center py-8 text-muted-foreground">
                    No vehicles match your search or filter. Try adjusting the search or turn off "Hide Inactive".
                  </ResponsiveTableCell>
                </ResponsiveTableRow>
              ) : (
                vehicles.map((vehicle) => (
                  <ResponsiveTableRow key={vehicle.id} data-testid={`row-vehicle-${vehicle.id}`} className={vehicle.status === "inactive" ? "opacity-50" : undefined}>
                    <ResponsiveTableCell essential>
                      <Badge
                        className="font-mono text-sm bg-yellow-400 text-black hover:bg-yellow-500 hover:scale-105 px-3 py-1 cursor-pointer transition-transform"
                        data-testid={`badge-registration-${vehicle.id}`}
                        onClick={() => onViewDetails(vehicle)}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => e.key === 'Enter' && onViewDetails(vehicle)}
                      >
                        {vehicle.registration}
                      </Badge>
                    </ResponsiveTableCell>
                    <ResponsiveTableCell hideOnMobile>
                      <span className="font-medium">{vehicle.make}</span>
                      <span className="text-muted-foreground ml-1">{vehicle.model}</span>
                      <EquipmentBadges vehicle={vehicle} />
                    </ResponsiveTableCell>
                    <ResponsiveTableCell hideOnTablet>
                      {vehicle.driver || "-"}
                      {driverInactive(vehicle) && <DriverInactiveBadge />}
                    </ResponsiveTableCell>
                    <ResponsiveTableCell hideOnMobile>
                      <div className="flex items-center gap-1.5">
                        <span className={
                          getDateStatus(vehicle.motDate) === "expired" ? "text-red-700 font-bold" :
                          getDateStatus(vehicle.motDate) === "expiring-soon" ? "text-orange-600 font-semibold" : ""
                        }>
                          {formatDateDisplay(vehicle.motDate)}
                        </span>
                        {onRefreshMot && vehicle.status !== "inactive" && getDateStatus(vehicle.motDate) === "expired" && (
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-5 w-5 text-red-500 hover:text-red-700"
                            onClick={() => onRefreshMot(vehicle)}
                            disabled={refreshingIds.has(vehicle.id)}
                            title="Refresh MOT from DVSA"
                          >
                            <RefreshCw className={`h-3 w-3 ${refreshingIds.has(vehicle.id) ? "animate-spin" : ""}`} />
                          </Button>
                        )}
                      </div>
                    </ResponsiveTableCell>
                    <ResponsiveTableCell hideOnTablet>
                      <span className={
                        getDateStatus(vehicle.taxDate) === "expired" ? "text-red-700 font-bold" :
                        getDateStatus(vehicle.taxDate) === "expiring-soon" ? "text-orange-600 font-semibold" : ""
                      }>
                        {formatDateDisplay(vehicle.taxDate)}
                      </span>
                    </ResponsiveTableCell>
                    <ResponsiveTableCell hideOnTablet>
                      <span className={dateClass(vehicle.serviceDate)}>{formatDateDisplay(vehicle.serviceDate)}</span>
                    </ResponsiveTableCell>
                    <ResponsiveTableCell hideOnTablet>
                      <span className={dateClass(vehicle.insuranceDate)}>{formatDateDisplay(vehicle.insuranceDate)}</span>
                    </ResponsiveTableCell>
                    <ResponsiveTableCell essential>
                      <Badge variant={vehicle.status === "active" ? "default" : "secondary"}>
                        {vehicle.status === "inactive" ? "Inactive" : vehicle.status}
                      </Badge>
                    </ResponsiveTableCell>
                    <ResponsiveTableCell essential className="text-right">
                      <ResponsiveTableActions className="justify-end">
                        {onEdit && (
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => onEdit(vehicle)}
                            aria-label={`Edit ${vehicle.registration}`}
                            data-testid={`button-edit-${vehicle.id}`}
                          >
                            <Edit className="h-4 w-4" />
                          </Button>
                        )}
                        {onDelete && (
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => onDelete(vehicle.id)}
                            aria-label={`Delete ${vehicle.registration}`}
                            data-testid={`button-delete-${vehicle.id}`}
                          >
                            <Trash2 className="h-4 w-4 text-red-500" />
                          </Button>
                        )}
                      </ResponsiveTableActions>
                    </ResponsiveTableCell>
                  </ResponsiveTableRow>
                ))
              )}
            </ResponsiveTableBody>
          </ResponsiveTable>
        </div>

        {/* Mobile Card View */}
        <div className="md:hidden p-3">
          {vehicles.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">
              No vehicles match your search or filter. Try adjusting the search or turn off "Hide Inactive".
            </div>
          ) : (
            <MobileCardList breakpoint="md">
              {vehicles.map((vehicle) => {
                const motStatus = getDateStatus(vehicle.motDate);
                const taxStatus = getDateStatus(vehicle.taxDate);
                return (
                  <MobileCardItem
                    key={vehicle.id}
                    onClick={() => onViewDetails(vehicle)}
                    className={`rounded-xl shadow-sm border border-border ${vehicle.status === "inactive" ? "opacity-50" : ""}`}
                    data-testid={`card-vehicle-${vehicle.id}`}
                  >
                    <div className="space-y-3">
                      <div className="flex justify-between items-start gap-2">
                        <div className="flex-1 min-w-0">
                          <Badge
                            className="font-mono text-sm bg-yellow-400 text-black hover:bg-yellow-500 px-3 py-1"
                            data-testid={`badge-registration-${vehicle.id}`}
                          >
                            {vehicle.registration}
                          </Badge>
                          <p className="text-sm text-foreground mt-1.5">
                            <span className="font-medium">{vehicle.make}</span>
                            <span className="text-muted-foreground ml-1">{vehicle.model}</span>
                          </p>
                          <EquipmentBadges vehicle={vehicle} />
                        </div>
                        <Badge variant={vehicle.status === "active" ? "default" : "secondary"}>
                          {vehicle.status}
                        </Badge>
                      </div>

                      <div className="grid grid-cols-2 gap-3 text-xs">
                        <div>
                          <p className="text-muted-foreground text-[11px] uppercase tracking-wide font-medium">Driver</p>
                          <p className="text-foreground mt-0.5 truncate">
                            {vehicle.driver || "-"}
                            {driverInactive(vehicle) && <DriverInactiveBadge />}
                          </p>
                        </div>
                        <div>
                          <p className="text-muted-foreground text-[11px] uppercase tracking-wide font-medium">MOT Date</p>
                          <div className="flex items-center gap-1.5 mt-0.5">
                            <span className={
                              motStatus === "expired" ? "text-red-700 font-bold" :
                              motStatus === "expiring-soon" ? "text-orange-600 font-semibold" : "text-foreground"
                            }>
                              {formatDateDisplay(vehicle.motDate)}
                            </span>
                            {onRefreshMot && vehicle.status !== "inactive" && motStatus === "expired" && (
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-5 w-5 text-red-500 hover:text-red-700"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onRefreshMot(vehicle);
                                }}
                                disabled={refreshingIds.has(vehicle.id)}
                                title="Refresh MOT from DVSA"
                              >
                                <RefreshCw className={`h-3 w-3 ${refreshingIds.has(vehicle.id) ? "animate-spin" : ""}`} />
                              </Button>
                            )}
                          </div>
                        </div>
                        <div>
                          <p className="text-muted-foreground text-[11px] uppercase tracking-wide font-medium">Tax Date</p>
                          <p className={`mt-0.5 ${
                            taxStatus === "expired" ? "text-red-700 font-bold" :
                            taxStatus === "expiring-soon" ? "text-orange-600 font-semibold" : "text-foreground"
                          }`}>
                            {formatDateDisplay(vehicle.taxDate)}
                          </p>
                        </div>
                        <div>
                          <p className="text-muted-foreground text-[11px] uppercase tracking-wide font-medium">Service Date</p>
                          <p className={`mt-0.5 ${dateClass(vehicle.serviceDate) || "text-foreground"}`}>{formatDateDisplay(vehicle.serviceDate)}</p>
                        </div>
                        <div>
                          <p className="text-muted-foreground text-[11px] uppercase tracking-wide font-medium">Insurance Date</p>
                          <p className={`mt-0.5 ${dateClass(vehicle.insuranceDate) || "text-foreground"}`}>{formatDateDisplay(vehicle.insuranceDate)}</p>
                        </div>
                      </div>

                      {(onEdit || onDelete) && (
                      <div className="flex justify-end gap-2 pt-2 border-t border-border">
                        {onEdit && (
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-10 px-3 rounded-lg font-medium"
                          onClick={(e) => {
                            e.stopPropagation();
                            onEdit(vehicle);
                          }}
                          data-testid={`button-edit-${vehicle.id}`}
                        >
                          <Edit className="h-4 w-4 mr-1.5" />
                          Edit
                        </Button>
                        )}
                        {onDelete && (
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-10 px-3 text-red-600 border-red-200 hover:bg-red-50 rounded-lg font-medium"
                          onClick={(e) => {
                            e.stopPropagation();
                            onDelete(vehicle.id);
                          }}
                          data-testid={`button-delete-${vehicle.id}`}
                        >
                          <Trash2 className="h-4 w-4 mr-1.5" />
                          Delete
                        </Button>
                        )}
                      </div>
                      )}
                    </div>
                  </MobileCardItem>
                );
              })}
            </MobileCardList>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
