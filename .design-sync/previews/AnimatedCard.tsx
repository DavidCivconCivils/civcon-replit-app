import {
  AnimatedCard,
  AnimatedCardContent,
  AnimatedCardDescription,
  AnimatedCardFooter,
  AnimatedCardHeader,
  AnimatedCardTitle,
  Badge,
  Button,
} from "civcon-ui";

export function Basic() {
  return (
    <AnimatedCard className="w-80">
      <AnimatedCardHeader>
        <AnimatedCardTitle className="text-xl">
          Requisition REQ-1188
        </AnimatedCardTitle>
        <AnimatedCardDescription>
          Raised by Megan Ellis for the A38 Culvert Renewal package on 16 May.
        </AnimatedCardDescription>
      </AnimatedCardHeader>
      <AnimatedCardContent className="text-sm text-muted-foreground">
        Nine line items covering precast headwalls, geotextile and pipe bedding
        stone. Supplier quotes a five-day lead time from order.
      </AnimatedCardContent>
      <AnimatedCardFooter className="gap-2">
        <Button size="sm">Raise PO</Button>
        <Button size="sm" variant="outline">
          Request changes
        </Button>
      </AnimatedCardFooter>
    </AnimatedCard>
  );
}

export function Variants() {
  return (
    <div className="flex flex-wrap gap-4">
      <AnimatedCard variant="default" className="w-56">
        <AnimatedCardHeader>
          <AnimatedCardTitle className="text-base">Default</AnimatedCardTitle>
          <AnimatedCardDescription>Open requisitions</AnimatedCardDescription>
        </AnimatedCardHeader>
        <AnimatedCardContent className="text-3xl font-semibold tabular-nums">
          28
        </AnimatedCardContent>
      </AnimatedCard>
      <AnimatedCard variant="elevated" className="w-56">
        <AnimatedCardHeader>
          <AnimatedCardTitle className="text-base">Elevated</AnimatedCardTitle>
          <AnimatedCardDescription>Committed spend</AnimatedCardDescription>
        </AnimatedCardHeader>
        <AnimatedCardContent className="text-3xl font-semibold tabular-nums">
          £412,880
        </AnimatedCardContent>
      </AnimatedCard>
      <AnimatedCard variant="outlined" className="w-56">
        <AnimatedCardHeader>
          <AnimatedCardTitle className="text-base">Outlined</AnimatedCardTitle>
          <AnimatedCardDescription>Active suppliers</AnimatedCardDescription>
        </AnimatedCardHeader>
        <AnimatedCardContent className="text-3xl font-semibold tabular-nums">
          46
        </AnimatedCardContent>
      </AnimatedCard>
      <AnimatedCard variant="gradient" className="w-56">
        <AnimatedCardHeader>
          <AnimatedCardTitle className="text-base">Gradient</AnimatedCardTitle>
          <AnimatedCardDescription>Overdue deliveries</AnimatedCardDescription>
        </AnimatedCardHeader>
        <AnimatedCardContent className="text-3xl font-semibold tabular-nums">
          3
        </AnimatedCardContent>
      </AnimatedCard>
    </div>
  );
}

export function Loading() {
  return (
    <AnimatedCard loading className="w-72">
      <AnimatedCardHeader>
        <AnimatedCardTitle className="text-base">
          Fetching purchase orders
        </AnimatedCardTitle>
        <AnimatedCardDescription>
          Syncing with QuickBooks
        </AnimatedCardDescription>
      </AnimatedCardHeader>
      <AnimatedCardContent className="text-sm text-muted-foreground">
        Reconciling 42 issued orders against the Ravenswood Viaduct cost plan.
      </AnimatedCardContent>
    </AnimatedCard>
  );
}

export function ProjectSummary() {
  return (
    <AnimatedCard variant="elevated" interactive className="w-80">
      <AnimatedCardHeader>
        <div className="flex items-center justify-between gap-2">
          <AnimatedCardTitle className="text-lg">
            Ravenswood Viaduct
          </AnimatedCardTitle>
          <Badge>Live</Badge>
        </div>
        <AnimatedCardDescription>
          Contract CIV-2024-118 · Leeds North depot
        </AnimatedCardDescription>
      </AnimatedCardHeader>
      <AnimatedCardContent>
        <div className="grid grid-cols-2 gap-4 text-sm">
          <div>
            <p className="text-muted-foreground">Committed</p>
            <p className="font-medium tabular-nums">£412,880</p>
          </div>
          <div>
            <p className="text-muted-foreground">Budget</p>
            <p className="font-medium tabular-nums">£620,000</p>
          </div>
          <div>
            <p className="text-muted-foreground">Open POs</p>
            <p className="font-medium tabular-nums">12</p>
          </div>
          <div>
            <p className="text-muted-foreground">Site manager</p>
            <p className="font-medium">Daniel Okafor</p>
          </div>
        </div>
      </AnimatedCardContent>
      <AnimatedCardFooter>
        <Button size="sm" variant="outline">
          Open project
        </Button>
      </AnimatedCardFooter>
    </AnimatedCard>
  );
}
