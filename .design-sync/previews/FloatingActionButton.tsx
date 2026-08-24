import { FloatingActionButton } from "civcon-ui";
import { Check, FilePlus2, Plus, Trash2, Truck } from "lucide-react";

export function Basic() {
  return (
    <FloatingActionButton
      icon={Plus}
      position="center"
      label="Raise requisition"
      aria-label="Raise requisition"
    />
  );
}

export function Variants() {
  return (
    <div className="flex flex-wrap items-center gap-6">
      <FloatingActionButton
        icon={Plus}
        position="center"
        variant="primary"
        aria-label="Raise requisition"
      />
      <FloatingActionButton
        icon={FilePlus2}
        position="center"
        variant="secondary"
        aria-label="New purchase order"
      />
      <FloatingActionButton
        icon={Check}
        position="center"
        variant="success"
        aria-label="Approve selected requisitions"
      />
      <FloatingActionButton
        icon={Trash2}
        position="center"
        variant="danger"
        aria-label="Delete draft order"
      />
    </div>
  );
}

export function Sizes() {
  return (
    <div className="flex flex-wrap items-center gap-6">
      <FloatingActionButton
        icon={Truck}
        position="center"
        size="sm"
        aria-label="Log a delivery"
      />
      <FloatingActionButton
        icon={Truck}
        position="center"
        size="md"
        aria-label="Log a delivery"
      />
      <FloatingActionButton
        icon={Truck}
        position="center"
        size="lg"
        aria-label="Log a delivery"
      />
    </div>
  );
}

export function Pulsing() {
  return (
    <div className="flex flex-wrap items-center gap-6">
      <FloatingActionButton
        icon={Check}
        position="center"
        variant="success"
        pulsing
        aria-label="4 requisitions awaiting your approval"
      />
      <FloatingActionButton
        icon={Plus}
        position="center"
        disabled
        aria-label="Raise requisition (no project selected)"
      />
    </div>
  );
}
