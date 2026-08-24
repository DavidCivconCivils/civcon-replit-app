import { Badge, Button, PageHeader } from "civcon-ui";
import { ClipboardCheck, Plus, RefreshCw, Truck } from "lucide-react";

export function Basic() {
  return (
    <PageHeader
      title="Awaiting Financial Controller"
      subtitle="Requisitions waiting for Financial Controller review."
    />
  );
}

export function WithIcon() {
  return (
    <PageHeader
      icon={<ClipboardCheck className="h-7 w-7 text-primary" />}
      title="Awaiting Financial Controller"
      subtitle="Review each contracts-approved requisition, add an allocation note for the finance team, then approve. It is then sent to Finance to raise the PO."
    />
  );
}

export function WithActions() {
  return (
    <PageHeader
      title="Purchase orders"
      subtitle="14 active projects · £412,880 committed this quarter"
      actions={
        <>
          <span className="text-xs text-muted-foreground">
            Last updated: 9:42 am
          </span>
          <Button variant="ghost" size="sm">
            <RefreshCw />
            Refresh
          </Button>
          <Button size="sm">
            <Plus />
            New purchase order
          </Button>
        </>
      }
    />
  );
}

export function TitleOnly() {
  return <PageHeader title="Dashboard" />;
}

export function IconTitleAndActions() {
  return (
    <PageHeader
      icon={<Truck className="h-7 w-7 text-primary" />}
      title={
        <span className="flex items-center gap-2">
          Fleet
          <Badge variant="secondary">3 MOTs due</Badge>
        </span>
      }
      subtitle="Vehicle compliance across every depot."
      actions={
        <Button size="sm" variant="outline">
          Export fleet report
        </Button>
      }
    />
  );
}
