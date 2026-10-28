import { Subcontractor } from "@shared/schema";
import { Button } from "@/components/ui/button";
import { ResponsiveTable, ResponsiveTableHeader, ResponsiveTableBody, ResponsiveTableRow, ResponsiveTableCell, ResponsiveTableHeaderCell, ResponsiveTableActions } from "@/components/ui/responsive-table";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, DropdownMenuSeparator } from "@/components/ui/dropdown-menu";
import { Edit, Trash2, Mail, MoreVertical } from "lucide-react";
import { formatDate } from "@/lib/utils";
import { getInsuranceStatuses, getStatusIcon } from "./subcontractorStatus";

interface SubcontractorTableProps {
  subcontractors: Subcontractor[];
  canEdit: boolean;
  canDelete: boolean;
  onEdit: (subcontractor: Subcontractor) => void;
  onDelete: (id: number) => void;
  onViewCertifications: (subcontractor: Subcontractor) => void;
  onSendReminder: (id: number) => void;
  isSendingReminder: boolean;
}

export function SubcontractorTable({
  subcontractors,
  canEdit,
  canDelete,
  onEdit,
  onDelete,
  onViewCertifications,
  onSendReminder,
  isSendingReminder,
}: SubcontractorTableProps) {
  return (
    <div className="hidden sm:block">
      <ResponsiveTable>
        <ResponsiveTableHeader>
          <ResponsiveTableRow>
            <ResponsiveTableHeaderCell essential>Name</ResponsiveTableHeaderCell>
            <ResponsiveTableHeaderCell hideOnMobile>Contact</ResponsiveTableHeaderCell>
            <ResponsiveTableHeaderCell essential>Compliance Status</ResponsiveTableHeaderCell>
            <ResponsiveTableHeaderCell hideOnTablet>Certifications</ResponsiveTableHeaderCell>
            {canEdit && <ResponsiveTableHeaderCell essential className="text-right min-w-[140px] action-column-fixed">Actions</ResponsiveTableHeaderCell>}
          </ResponsiveTableRow>
        </ResponsiveTableHeader>
        <ResponsiveTableBody>
      {subcontractors.map((subcontractor) => {
        const { insuranceStatus, label } = getInsuranceStatuses(subcontractor);
        
        return (
          <ResponsiveTableRow key={subcontractor.id}>
            <ResponsiveTableCell essential>
              <div>
                <p className="font-medium text-ellipsis-mobile">{subcontractor.name}</p>
                {subcontractor.contactPerson && (
                  <p className="text-responsive-xs text-muted-foreground text-ellipsis-mobile">{subcontractor.contactPerson}</p>
                )}
              </div>
            </ResponsiveTableCell>
            <ResponsiveTableCell hideOnMobile>
              <div className="space-y-1">
                {subcontractor.email && (
                  <p className="text-responsive-xs text-ellipsis-mobile">{subcontractor.email}</p>
                )}
                {subcontractor.phone && (
                  <p className="text-responsive-xs text-muted-foreground text-ellipsis-mobile">{subcontractor.phone}</p>
                )}
              </div>
            </ResponsiveTableCell>
            <ResponsiveTableCell essential>
              <TooltipProvider>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <div className="flex items-center space-x-2">
                      {getStatusIcon(insuranceStatus.status)}
                      <span className="text-sm">
                        {label}
                      </span>
                    </div>
                  </TooltipTrigger>
                  <TooltipContent>
                    <div className="space-y-2">
                      <div>
                        <p className="font-semibold">Public Liability Insurance</p>
                        <p>Policy: {subcontractor.publicLiabilityPolicyNumber}</p>
                        <p>Expires: {formatDate(subcontractor.publicLiabilityExpiryDate.toString())}</p>
                        {subcontractor.publicLiabilityCoverAmount && (
                          <p>Cover: {subcontractor.publicLiabilityCoverAmount}</p>
                        )}
                      </div>
                      <div>
                        <p className="font-semibold">Employer Liability Insurance</p>
                        <p>Policy: {subcontractor.employerLiabilityPolicyNumber}</p>
                        <p>Expires: {formatDate(subcontractor.employerLiabilityExpiryDate.toString())}</p>
                        {subcontractor.employerLiabilityCoverAmount && (
                          <p>Cover: {subcontractor.employerLiabilityCoverAmount}</p>
                        )}
                      </div>
                    </div>
                  </TooltipContent>
                </Tooltip>
              </TooltipProvider>
            </ResponsiveTableCell>
            <ResponsiveTableCell hideOnTablet>
              <div className="flex items-center space-x-1">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => onViewCertifications(subcontractor)}
                  className="btn-responsive-sm"
                >
                  View Certs
                </Button>
              </div>
            </ResponsiveTableCell>
            {canEdit && (
              <ResponsiveTableCell essential className="text-right action-column-fixed">
                <ResponsiveTableActions>
                  <TooltipProvider>
                    {/* Primary Action: Edit (always visible) */}
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="btn-action"
                          onClick={() => onEdit(subcontractor)}
                          data-testid={`button-edit-subcontractor-${subcontractor.id}`}
                        >
                          <Edit className="icon-responsive-sm" />
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent>Edit Subcontractor</TooltipContent>
                    </Tooltip>

                    {/* Secondary Actions: Dropdown Menu */}
                    <DropdownMenu>
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <DropdownMenuTrigger asChild>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="btn-action"
                              data-testid={`button-actions-subcontractor-${subcontractor.id}`}
                            >
                              <MoreVertical className="icon-responsive-sm" />
                            </Button>
                          </DropdownMenuTrigger>
                        </TooltipTrigger>
                        <TooltipContent>More Actions</TooltipContent>
                      </Tooltip>
                      <DropdownMenuContent align="end" className="w-56">
                        {/* Email Reminder */}
                        <DropdownMenuItem 
                          onClick={() => onSendReminder(subcontractor.id)}
                          disabled={isSendingReminder}
                        >
                          <Mail size={14} className="mr-2" />
                          Send Compliance Reminder
                        </DropdownMenuItem>

                        {canDelete && (
                          <>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem 
                              className="text-destructive focus:text-destructive"
                              onClick={() => onDelete(subcontractor.id)}
                            >
                              <Trash2 size={14} className="mr-2" />
                              Delete Subcontractor
                            </DropdownMenuItem>
                          </>
                        )}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </TooltipProvider>
                </ResponsiveTableActions>
              </ResponsiveTableCell>
            )}
          </ResponsiveTableRow>
        );
      })}
        </ResponsiveTableBody>
      </ResponsiveTable>
    </div>
  );
}
