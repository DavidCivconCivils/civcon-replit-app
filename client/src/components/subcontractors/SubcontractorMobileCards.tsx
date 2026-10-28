import { Subcontractor } from "@shared/schema";
import { Button } from "@/components/ui/button";
import { MobileCardList, MobileCardItem } from "@/components/ui/responsive-table";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, DropdownMenuSeparator } from "@/components/ui/dropdown-menu";
import { Edit, Trash2, Mail, MoreVertical } from "lucide-react";
import { getInsuranceStatuses, getStatusIcon } from "./subcontractorStatus";

interface SubcontractorMobileCardsProps {
  subcontractors: Subcontractor[];
  canEdit: boolean;
  canDelete: boolean;
  onEdit: (subcontractor: Subcontractor) => void;
  onDelete: (id: number) => void;
  onViewCertifications: (subcontractor: Subcontractor) => void;
  onSendReminder: (id: number) => void;
  isSendingReminder: boolean;
}

export function SubcontractorMobileCards({
  subcontractors,
  canEdit,
  canDelete,
  onEdit,
  onDelete,
  onViewCertifications,
  onSendReminder,
  isSendingReminder,
}: SubcontractorMobileCardsProps) {
  return (
    <div className="sm:hidden">
      <MobileCardList>
        {subcontractors.map((subcontractor) => {
        const { insuranceStatus, label } = getInsuranceStatuses(subcontractor);
        
        return (
          <MobileCardItem key={subcontractor.id} onClick={() => onViewCertifications(subcontractor)}>
            <div className="space-y-3">
              <div className="flex justify-between items-start">
                <div>
                  <p className="text-responsive-sm font-medium">{subcontractor.name}</p>
                  {subcontractor.contactPerson && (
                    <p className="text-responsive-xs text-muted-foreground">{subcontractor.contactPerson}</p>
                  )}
                </div>
                <div className="flex items-center space-x-2">
                  {getStatusIcon(insuranceStatus.status)}
                  <span className="badge-responsive status-badge-responsive">
                    {label}
                  </span>
                </div>
              </div>
              
              <div className="grid grid-cols-1 gap-2 text-responsive-xs">
                {subcontractor.email && (
                  <div>
                    <p className="text-muted-foreground">Email</p>
                    <p className="truncate">{subcontractor.email}</p>
                  </div>
                )}
                {subcontractor.phone && (
                  <div>
                    <p className="text-muted-foreground">Phone</p>
                    <p>{subcontractor.phone}</p>
                  </div>
                )}
              </div>

              <div className="flex justify-between items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={(e) => {
                    e.stopPropagation();
                    onViewCertifications(subcontractor);
                  }}
                  className="flex-1"
                  data-testid={`button-view-certs-${subcontractor.id}`}
                >
                  View Certs
                </Button>

                {canEdit && (
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={(e) => e.stopPropagation()}
                        data-testid={`button-actions-mobile-${subcontractor.id}`}
                      >
                        <MoreVertical className="h-4 w-4" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-56">
                      <DropdownMenuItem 
                        onClick={(e) => {
                          e.stopPropagation();
                          onSendReminder(subcontractor.id);
                        }}
                        disabled={isSendingReminder}
                      >
                        <Mail className="h-4 w-4 mr-2" />
                        Send Insurance Reminder
                      </DropdownMenuItem>
                      <DropdownMenuItem 
                        onClick={(e) => {
                          e.stopPropagation();
                          onEdit(subcontractor);
                        }}
                      >
                        <Edit className="h-4 w-4 mr-2" />
                        Edit Subcontractor
                      </DropdownMenuItem>
                      {canDelete && (
                        <>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem 
                            className="text-destructive focus:text-destructive"
                            onClick={(e) => {
                              e.stopPropagation();
                              onDelete(subcontractor.id);
                            }}
                          >
                            <Trash2 className="h-4 w-4 mr-2" />
                            Delete Subcontractor
                          </DropdownMenuItem>
                        </>
                      )}
                    </DropdownMenuContent>
                  </DropdownMenu>
                )}
              </div>
            </div>
          </MobileCardItem>
        );
      })}
      </MobileCardList>
    </div>
  );
}
