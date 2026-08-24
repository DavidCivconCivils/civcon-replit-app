import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
  Badge,
} from "civcon-ui";

export function Basic() {
  return (
    <Card className="w-[380px]">
      <CardHeader>
        <CardTitle>Requisition REQ-2041</CardTitle>
        <CardDescription>
          Raised by Sarah Whitfield for the Ravenswood Viaduct package on 14 May.
        </CardDescription>
      </CardHeader>
      <CardContent className="text-sm text-muted-foreground">
        Six line items covering formwork hire, rebar tying and site consumables.
        The supplier has confirmed a four-day lead time from order.
      </CardContent>
      <CardFooter className="gap-2">
        <Button size="sm">Approve</Button>
        <Button size="sm" variant="outline">
          Request changes
        </Button>
      </CardFooter>
    </Card>
  );
}

export function Metric() {
  return (
    <div className="flex flex-wrap gap-4">
      <Card className="w-[220px]">
        <CardHeader className="pb-2">
          <CardDescription>Open requisitions</CardDescription>
          <CardTitle className="text-3xl">28</CardTitle>
        </CardHeader>
        <CardContent className="text-xs text-muted-foreground">
          6 awaiting Financial Controller review
        </CardContent>
      </Card>
      <Card className="w-[220px]">
        <CardHeader className="pb-2">
          <CardDescription>Committed spend</CardDescription>
          <CardTitle className="text-3xl">£412,880</CardTitle>
        </CardHeader>
        <CardContent className="text-xs text-muted-foreground">
          Across 14 active projects this quarter
        </CardContent>
      </Card>
    </div>
  );
}

export function WithStatus() {
  return (
    <Card className="w-[380px]">
      <CardHeader className="flex-row items-start justify-between space-y-0">
        <div className="space-y-1.5">
          <CardTitle>PO-1187 — Hanson Aggregates</CardTitle>
          <CardDescription>Ravenswood Viaduct · Depot 3</CardDescription>
        </div>
        <Badge variant="secondary">Issued</Badge>
      </CardHeader>
      <CardContent className="text-sm">
        <dl className="grid grid-cols-2 gap-y-2 text-muted-foreground">
          <dt>Order value</dt>
          <dd className="text-right text-foreground">£18,420.00</dd>
          <dt>Delivery</dt>
          <dd className="text-right text-foreground">21 May 2025</dd>
          <dt>Raised by</dt>
          <dd className="text-right text-foreground">M. Okafor</dd>
        </dl>
      </CardContent>
    </Card>
  );
}
