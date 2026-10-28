import { Requisition } from "@shared/schema";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, DropdownMenuSeparator } from "@/components/ui/dropdown-menu";
import { WorksTypeBadge } from "@/components/ui/works-type-badge";
import { Eye, Edit, Mail, XCircle, CheckCircle, MoreVertical } from "lucide-react";
import { ApprovalStage, RequisitionActions } from "./requisitionHelpers";

export interface RequisitionRowHandlers {
  onView: (id: number) => void;
  onApprove: (id: number) => void;
  onReject: (id: number) => void;
  onEdit: (id: number) => void;
  onEmail: (id: number) => void;
  onCancel: (req: Requisition) => void;
  emailPendingId: number | null;
}

interface RowActionsProps extends RequisitionRowHandlers {
  req: Requisition;
  actions: RequisitionActions;
}

const STAGE_COPY: Record<ApprovalStage, { tooltip: string; button: string; banner: string; card: string; bannerClass: string }> = {
  contracts: {
    tooltip: "Approve Requisition",
    button: "Approve",
    banner: "Awaiting Your Approval",
    card: "ring-2 ring-amber-400 border-amber-300 bg-amber-50/30",
    bannerClass: "bg-amber-500 text-white",
  },
  financial_controller: {
    tooltip: "Financial Controller Approval",
    button: "Approve & Add Note",
    banner: "Awaiting Your Review",
    card: "ring-2 ring-indigo-400 border-indigo-300 bg-indigo-50/30",
    bannerClass: "bg-indigo-500 text-white",
  },
  final: {
    tooltip: "Final Approval",
    button: "Final Approval",
    banner: "Ready for Final Approval",
    card: "ring-2 ring-blue-400 border-blue-300 bg-blue-50/30",
    bannerClass: "bg-blue-500 text-white",
  },
};

export function getStageHighlight(stage: ApprovalStage | null) {
  return stage ? STAGE_COPY[stage] : null;
}

export function WorksTypeTag({
  requisitionId,
  worksType,
  label,
  canTag,
  onTag,
  align = "start",
}: {
  requisitionId: number | null | undefined;
  worksType: string | null | undefined;
  label: string;
  canTag: boolean;
  onTag: (id: number, worksType: string | null) => void;
  align?: "start" | "end";
}) {
  if (!canTag || !requisitionId) return <WorksTypeBadge worksType={worksType} />;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className="cursor-pointer hover:opacity-80 transition-opacity"
          aria-label={`Change works type for ${label}`}
          onClick={(e) => e.stopPropagation()}
        >
          <WorksTypeBadge worksType={worksType} />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align={align} onClick={(e) => e.stopPropagation()}>
        <DropdownMenuItem onClick={() => onTag(requisitionId, "normal_works")}>Normal Works</DropdownMenuItem>
        <DropdownMenuItem onClick={() => onTag(requisitionId, "ce")}>CE</DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={() => onTag(requisitionId, null)}>Clear</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function RequisitionDesktopActions({ req, actions, onView, onApprove, onReject, onEdit, onEmail, onCancel, emailPendingId }: RowActionsProps) {
  const stage = actions.approvalStage ? STAGE_COPY[actions.approvalStage] : null;
  const hasSecondary = actions.canEdit || actions.canEmail || actions.canReject || actions.canCancel;
  return (
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8 text-blue-600 hover:text-blue-700 hover:bg-blue-50 rounded-lg"
            onClick={() => onView(req.id)}
            aria-label={`View ${req.requisitionNumber}`}
            data-testid={`button-preview-${req.id}`}
          >
            <Eye size={16} />
          </Button>
        </TooltipTrigger>
        <TooltipContent>View Details</TooltipContent>
      </Tooltip>

      {stage && (
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8 text-emerald-600 hover:text-emerald-700 hover:bg-emerald-50 rounded-lg"
              onClick={() => onApprove(req.id)}
              aria-label={`${stage.tooltip} ${req.requisitionNumber}`}
              data-testid={`button-approve-${req.id}`}
            >
              <CheckCircle size={16} />
            </Button>
          </TooltipTrigger>
          <TooltipContent>{stage.tooltip}</TooltipContent>
        </Tooltip>
      )}

      {hasSecondary && (
        <DropdownMenu>
          <Tooltip>
            <TooltipTrigger asChild>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8 text-muted-foreground hover:text-foreground hover:bg-muted rounded-lg"
                  aria-label={`More actions for ${req.requisitionNumber}`}
                  data-testid={`button-actions-${req.id}`}
                >
                  <MoreVertical size={16} />
                </Button>
              </DropdownMenuTrigger>
            </TooltipTrigger>
            <TooltipContent>More Actions</TooltipContent>
          </Tooltip>
          <DropdownMenuContent align="end" className="w-48">
            {actions.canEdit && (
              <DropdownMenuItem onClick={() => onEdit(req.id)}>
                <Edit size={14} className="mr-2" />
                Edit Requisition
              </DropdownMenuItem>
            )}
            {actions.canEmail && (
              <DropdownMenuItem disabled={emailPendingId === req.id} onClick={() => onEmail(req.id)}>
                <Mail size={14} className="mr-2" />
                {emailPendingId === req.id ? "Sending..." : "Email Requisition"}
              </DropdownMenuItem>
            )}
            {(actions.canReject || actions.canCancel) && (actions.canEdit || actions.canEmail) && <DropdownMenuSeparator />}
            {actions.canReject && (
              <DropdownMenuItem
                className="text-destructive focus:text-destructive"
                onClick={() => onReject(req.id)}
                data-testid={`button-deny-${req.id}`}
              >
                <XCircle size={14} className="mr-2" />
                Deny Requisition
              </DropdownMenuItem>
            )}
            {actions.canCancel && (
              <DropdownMenuItem className="text-destructive focus:text-destructive" onClick={() => onCancel(req)}>
                <XCircle size={14} className="mr-2" />
                Cancel Requisition
              </DropdownMenuItem>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </TooltipProvider>
  );
}

export function RequisitionMobileActions({ req, actions, onView, onApprove, onReject, onEdit, onEmail, onCancel, emailPendingId }: RowActionsProps) {
  const stage = actions.approvalStage ? STAGE_COPY[actions.approvalStage] : null;
  const stop = (fn: () => void) => (e: React.MouseEvent) => {
    e.stopPropagation();
    fn();
  };
  const secondaryClass = "h-10 px-3 text-muted-foreground border-border hover:bg-muted rounded-lg font-medium";
  return (
    <>
      {stage && (
        <div className="flex gap-3 pt-3 border-t border-border mt-2">
          <Button
            variant="default"
            className="flex-1 h-14 bg-emerald-600 hover:bg-emerald-700 text-white text-base font-semibold rounded-xl shadow-md active:scale-95 transition-transform"
            onClick={stop(() => onApprove(req.id))}
            data-testid={`button-mobile-approve-${req.id}`}
          >
            <CheckCircle className="h-5 w-5 mr-2" />
            {stage.button}
          </Button>
          {actions.canReject && (
            <Button
              variant="outline"
              className="flex-1 h-14 border-2 border-red-300 text-red-600 hover:bg-red-50 hover:border-red-400 text-base font-semibold rounded-xl active:scale-95 transition-transform"
              onClick={stop(() => onReject(req.id))}
              data-testid={`button-mobile-deny-${req.id}`}
            >
              <XCircle className="h-5 w-5 mr-2" />
              Deny
            </Button>
          )}
        </div>
      )}
      <div className="flex flex-wrap justify-end gap-2 pt-2 border-t border-border">
        <Button
          variant="outline"
          size="sm"
          className="h-10 px-3 text-blue-600 border-blue-200 hover:bg-blue-50 rounded-lg font-medium"
          onClick={stop(() => onView(req.id))}
        >
          <Eye className="h-4 w-4 mr-1.5" />
          View
        </Button>
        {actions.canEdit && (
          <Button variant="outline" size="sm" className={secondaryClass} onClick={stop(() => onEdit(req.id))}>
            <Edit className="h-4 w-4 mr-1.5" />
            Edit
          </Button>
        )}
        {actions.canEmail && (
          <Button
            variant="outline"
            size="sm"
            className={secondaryClass}
            disabled={emailPendingId === req.id}
            onClick={stop(() => onEmail(req.id))}
          >
            <Mail className="h-4 w-4 mr-1.5" />
            {emailPendingId === req.id ? "Sending..." : "Email"}
          </Button>
        )}
        {actions.canReject && !stage && (
          <Button
            variant="outline"
            size="sm"
            className="h-10 px-3 text-red-600 border-red-200 hover:bg-red-50 rounded-lg font-medium"
            onClick={stop(() => onReject(req.id))}
          >
            <XCircle className="h-4 w-4 mr-1.5" />
            Deny
          </Button>
        )}
        {actions.canCancel && (
          <Button
            variant="outline"
            size="sm"
            className="h-10 px-3 text-red-600 border-red-200 hover:bg-red-50 rounded-lg font-medium"
            onClick={stop(() => onCancel(req))}
            data-testid={`button-mobile-cancel-${req.id}`}
          >
            <XCircle className="h-4 w-4 mr-1.5" />
            Cancel
          </Button>
        )}
      </div>
    </>
  );
}
