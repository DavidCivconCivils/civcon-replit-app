import {
  Badge,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "civcon-ui";

export function OrderTabs() {
  return (
    <Tabs defaultValue="lines" className="w-full max-w-xl">
      <TabsList>
        <TabsTrigger value="lines">Line items</TabsTrigger>
        <TabsTrigger value="delivery">Delivery</TabsTrigger>
        <TabsTrigger value="audit">Audit trail</TabsTrigger>
      </TabsList>
      <TabsContent value="lines" className="text-sm text-muted-foreground">
        PO-1187 · Hanson Aggregates · 6 items · £18,420.00 committed
      </TabsContent>
      <TabsContent value="delivery" className="text-sm text-muted-foreground">
        Ravenswood Viaduct, Depot 3 — booked in for 21 May 2025
      </TabsContent>
      <TabsContent value="audit" className="text-sm text-muted-foreground">
        Approved by M. Okafor (Financial Controller) on 15 May 2025
      </TabsContent>
    </Tabs>
  );
}

export function RequisitionStatusFilter() {
  return (
    <Tabs defaultValue="pending" className="w-full max-w-2xl">
      <TabsList className="bg-muted p-1 rounded-lg gap-1">
        <TabsTrigger value="all">
          All
          <Badge variant="secondary" className="ml-2">
            142
          </Badge>
        </TabsTrigger>
        <TabsTrigger value="pending">
          Pending
          <Badge variant="secondary" className="ml-2">
            28
          </Badge>
        </TabsTrigger>
        <TabsTrigger value="approved">
          Approved
          <Badge variant="secondary" className="ml-2">
            96
          </Badge>
        </TabsTrigger>
        <TabsTrigger value="rejected">
          Rejected
          <Badge variant="secondary" className="ml-2">
            18
          </Badge>
        </TabsTrigger>
      </TabsList>
      <TabsContent value="pending" className="text-sm text-muted-foreground">
        28 requisitions awaiting Financial Controller review
      </TabsContent>
    </Tabs>
  );
}

export function DisabledTab() {
  return (
    <Tabs defaultValue="details" className="w-full max-w-xl">
      <TabsList>
        <TabsTrigger value="details">Supplier details</TabsTrigger>
        <TabsTrigger value="depots">Depots</TabsTrigger>
        <TabsTrigger value="invoices" disabled>
          Invoices
        </TabsTrigger>
      </TabsList>
      <TabsContent value="details" className="text-sm text-muted-foreground">
        Travis Perkins plc · Account TP-40219 · 30 day terms
      </TabsContent>
    </Tabs>
  );
}

export function FullWidthTabs() {
  return (
    <Tabs defaultValue="orders" className="w-full max-w-xl">
      <TabsList className="grid w-full grid-cols-2">
        <TabsTrigger value="orders">Purchase orders</TabsTrigger>
        <TabsTrigger value="pending">Pending approval</TabsTrigger>
      </TabsList>
      <TabsContent value="orders" className="text-sm text-muted-foreground">
        34 open orders across 14 active projects
      </TabsContent>
    </Tabs>
  );
}
