import { ScrollArea, ScrollBar, Separator } from "civcon-ui";

const deliveries = [
  "DN-40218 · Hanson Aggregates · 40t MOT Type 1",
  "DN-40219 · Hanson Aggregates · 18t C32/40 ready-mix",
  "DN-40224 · Travis Perkins · A393 mesh, 240 lin. m",
  "DN-40231 · Speedy Hire · 13t excavator, 4-week hire",
  "DN-40238 · Jewson · formwork release agent, 20 drums",
  "DN-40241 · Travis Perkins · tying wire, 60 coils",
  "DN-40247 · Hanson Aggregates · 24t Type 3 sub-base",
  "DN-40250 · Speedy Hire · twin-drum roller",
  "DN-40255 · Jewson · PPE replenishment, 30 sets",
  "DN-40262 · Travis Perkins · 900mm concrete pipe, 12 no.",
];

export function DeliveryLog() {
  return (
    <ScrollArea className="h-64 w-full max-w-md rounded-md border">
      <div className="p-4">
        <h4 className="mb-4 text-sm font-medium leading-none">
          Delivery notes — Ravenswood Viaduct
        </h4>
        {deliveries.map((note) => (
          <div key={note}>
            <div className="py-2 text-sm text-muted-foreground">{note}</div>
            <Separator />
          </div>
        ))}
      </div>
    </ScrollArea>
  );
}

export function HorizontalDepots() {
  return (
    <ScrollArea className="w-full max-w-md whitespace-nowrap rounded-md border">
      <div className="flex w-max space-x-4 p-4">
        {[
          ["Depot 3", "Warrington", "£82,410"],
          ["Depot 7", "Runcorn", "£41,220"],
          ["Depot 11", "Salford Quays", "£28,905"],
          ["Depot 14", "Bolton", "£16,480"],
          ["Depot 19", "Stockport", "£9,340"],
        ].map(([name, town, spend]) => (
          <div key={name} className="w-40 shrink-0 rounded-md border p-3">
            <p className="text-sm font-medium">{name}</p>
            <p className="text-xs text-muted-foreground">{town}</p>
            <p className="mt-2 text-sm">{spend}</p>
          </div>
        ))}
      </div>
      <ScrollBar orientation="horizontal" />
    </ScrollArea>
  );
}

export function ApprovalHistory() {
  return (
    <ScrollArea className="h-64 w-full max-w-md rounded-md border p-4">
      <ol className="space-y-4 text-sm">
        {[
          ["15 May 2025 09:12", "S. Whitfield raised REQ-2041"],
          ["15 May 2025 11:40", "L. Beattie (Contracts) approved"],
          ["15 May 2025 14:02", "M. Okafor (Finance) approved"],
          ["16 May 2025 08:30", "PO-1187 issued to Hanson Aggregates"],
          ["16 May 2025 08:31", "Order PDF emailed to sales@hanson.example"],
          ["18 May 2025 07:55", "Supplier acknowledged, 4-day lead time"],
          ["21 May 2025 10:18", "First delivery booked in at Depot 3"],
          ["21 May 2025 15:44", "DN-40218 signed by R. Ellison"],
        ].map(([when, what]) => (
          <li key={when}>
            <p className="font-medium">{what}</p>
            <p className="text-xs text-muted-foreground">{when}</p>
          </li>
        ))}
      </ol>
    </ScrollArea>
  );
}
