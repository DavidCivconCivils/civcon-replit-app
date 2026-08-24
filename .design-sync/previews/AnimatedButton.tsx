import { AnimatedButton } from "civcon-ui";
import { Download, Plus, Send, Trash2 } from "lucide-react";

export function Variants() {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <AnimatedButton>Raise requisition</AnimatedButton>
      <AnimatedButton variant="secondary">Save draft</AnimatedButton>
      <AnimatedButton variant="outline">Export orders</AnimatedButton>
      <AnimatedButton variant="ghost">Cancel</AnimatedButton>
      <AnimatedButton variant="success">Approve order</AnimatedButton>
      <AnimatedButton variant="destructive">Delete order</AnimatedButton>
      <AnimatedButton variant="gradient">Send to supplier</AnimatedButton>
    </div>
  );
}

export function Sizes() {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <AnimatedButton size="sm">New PO</AnimatedButton>
      <AnimatedButton size="default">New purchase order</AnimatedButton>
      <AnimatedButton size="lg">New purchase order</AnimatedButton>
      <AnimatedButton size="xl">New purchase order</AnimatedButton>
      <AnimatedButton size="icon" aria-label="Add line item">
        <Plus />
      </AnimatedButton>
    </div>
  );
}

export function WithIcons() {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <AnimatedButton>
        <Send />
        Send to Hanson Aggregates
      </AnimatedButton>
      <AnimatedButton variant="outline">
        <Download />
        Download PO PDF
      </AnimatedButton>
      <AnimatedButton variant="destructive">
        <Trash2 />
        Remove supplier
      </AnimatedButton>
    </div>
  );
}

export function States() {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <AnimatedButton loading>Sending order</AnimatedButton>
      <AnimatedButton success>Order issued</AnimatedButton>
      <AnimatedButton error variant="destructive">
        Send failed
      </AnimatedButton>
      <AnimatedButton disabled>Awaiting FC approval</AnimatedButton>
    </div>
  );
}
