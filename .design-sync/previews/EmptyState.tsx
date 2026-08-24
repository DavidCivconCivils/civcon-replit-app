import { EmptyState } from "civcon-ui";
import { ClipboardList, Building2, Search, Plus, FilterX, ShieldAlert } from "lucide-react";

export function NoRequisitions() {
  return (
    <div className="w-full max-w-xl rounded-lg border">
      <EmptyState
        icon={ClipboardList}
        title="No requisitions yet"
        description="Requisitions you raise for your projects will appear here, from submission through to purchase order."
        action={{ label: "Raise requisition", icon: Plus, onClick: () => {} }}
      />
    </div>
  );
}

export function NoSearchResults() {
  return (
    <div className="w-full max-w-xl rounded-lg border">
      <EmptyState
        icon={Search}
        title="No purchase orders match your filters"
        description="No orders for Travis Perkins were issued from the Nottingham depot in the last 30 days."
        action={{ label: "Clear filters", icon: FilterX, onClick: () => {}, variant: "outline" }}
      />
    </div>
  );
}

export function TwoActions() {
  return (
    <div className="w-full max-w-xl rounded-lg border">
      <EmptyState
        icon={Building2}
        title="No suppliers on this project"
        description="Add an approved supplier to C-405 Bridgewater Culvert before raising a requisition against it."
        action={{ label: "Add supplier", icon: Plus, onClick: () => {} }}
        secondaryAction={{ label: "Import from another project", onClick: () => {}, variant: "outline" }}
      />
    </div>
  );
}

export function MessageOnly() {
  return (
    <div className="w-full max-w-xl rounded-lg border">
      <EmptyState
        icon={ShieldAlert}
        title="Access restricted"
        description="This workspace is only available to the Financial Controller and administrators."
      />
    </div>
  );
}
