import {
  Badge,
  Button,
  HoverCard,
  HoverCardContent,
  HoverCardTrigger,
  Separator,
} from "civcon-ui";
import { MapPin, Phone } from "lucide-react";

export function SupplierSummary() {
  return (
    <HoverCard open>
      <HoverCardTrigger asChild>
        <Button variant="link">Hanson Aggregates</Button>
      </HoverCardTrigger>
      <HoverCardContent className="w-72">
        <div className="space-y-2">
          <div className="flex items-start justify-between gap-2">
            <h4 className="text-sm font-semibold">Hanson Aggregates Ltd</h4>
            <Badge variant="secondary">Approved</Badge>
          </div>
          <p className="text-sm text-muted-foreground">
            Ready-mix concrete and aggregates. 14-day payment terms.
          </p>
          <Separator />
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <MapPin className="h-4 w-4" />
            Avonmouth Depot, Bristol BS11 9YJ
          </div>
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <Phone className="h-4 w-4" />
            0117 496 0142
          </div>
        </div>
      </HoverCardContent>
    </HoverCard>
  );
}

export function OrderPeek() {
  return (
    <HoverCard open>
      <HoverCardTrigger asChild>
        <Button variant="link">PO-1187</Button>
      </HoverCardTrigger>
      <HoverCardContent align="start">
        <div className="space-y-2">
          <h4 className="text-sm font-semibold">PO-1187</h4>
          <div className="flex items-center justify-between text-sm">
            <span className="text-muted-foreground">Project</span>
            <span className="font-medium">A417 Missing Link</span>
          </div>
          <div className="flex items-center justify-between text-sm">
            <span className="text-muted-foreground">Net total</span>
            <span className="font-medium">£12,940.00</span>
          </div>
          <div className="flex items-center justify-between text-sm">
            <span className="text-muted-foreground">Status</span>
            <Badge>Issued</Badge>
          </div>
        </div>
      </HoverCardContent>
    </HoverCard>
  );
}

export function SiteManagerCard() {
  return (
    <HoverCard open>
      <HoverCardTrigger asChild>
        <Button variant="link">Rhian Prosser</Button>
      </HoverCardTrigger>
      <HoverCardContent align="end">
        <div className="space-y-2">
          <h4 className="text-sm font-semibold">Rhian Prosser</h4>
          <p className="text-sm text-muted-foreground">
            Site Manager — Newport Depot
          </p>
          <Separator />
          <p className="text-xs text-muted-foreground">
            Raised 23 requisitions in the last 30 days.
          </p>
        </div>
      </HoverCardContent>
    </HoverCard>
  );
}
