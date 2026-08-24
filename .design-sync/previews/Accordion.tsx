import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
  Badge,
} from "civcon-ui";

export function OrderLines() {
  return (
    <Accordion
      type="single"
      defaultValue="materials"
      collapsible
      className="w-full max-w-xl"
    >
      <AccordionItem value="materials">
        <AccordionTrigger>Materials — £12,180.00</AccordionTrigger>
        <AccordionContent className="text-sm text-muted-foreground">
          40t MOT Type 1 sub-base, 18t C32/40 ready-mix and 240 lin. m of A393
          mesh, all scheduled against the Ravenswood Viaduct package.
        </AccordionContent>
      </AccordionItem>
      <AccordionItem value="plant">
        <AccordionTrigger>Plant hire — £4,240.00</AccordionTrigger>
        <AccordionContent className="text-sm text-muted-foreground">
          13t excavator and twin-drum roller on a four-week hire from Depot 3.
        </AccordionContent>
      </AccordionItem>
      <AccordionItem value="consumables">
        <AccordionTrigger>Site consumables — £2,000.00</AccordionTrigger>
        <AccordionContent className="text-sm text-muted-foreground">
          Formwork release agent, tying wire and PPE replenishment.
        </AccordionContent>
      </AccordionItem>
    </Accordion>
  );
}

export function TrainingSchemes() {
  return (
    <Accordion
      type="multiple"
      defaultValue={["cpcs", "nrswa"]}
      className="w-full max-w-xl space-y-2"
    >
      <AccordionItem value="cpcs" className="rounded-lg border px-4">
        <AccordionTrigger>
          <div className="flex w-full items-center justify-between pr-4">
            <span>CPCS — Plant operators</span>
            <Badge variant="secondary">18 cards</Badge>
          </div>
        </AccordionTrigger>
        <AccordionContent className="text-sm text-muted-foreground">
          3 cards expire within 60 days. Renewals booked for J. Aitken and
          P. Nwosu at the Warrington test centre.
        </AccordionContent>
      </AccordionItem>
      <AccordionItem value="nrswa" className="rounded-lg border px-4">
        <AccordionTrigger>
          <div className="flex w-full items-center justify-between pr-4">
            <span>NRSWA — Streetworks</span>
            <Badge variant="secondary">11 cards</Badge>
          </div>
        </AccordionTrigger>
        <AccordionContent className="text-sm text-muted-foreground">
          All units in date. Next reassessment due March 2026.
        </AccordionContent>
      </AccordionItem>
      <AccordionItem value="cscs" className="rounded-lg border px-4">
        <AccordionTrigger>
          <div className="flex w-full items-center justify-between pr-4">
            <span>CSCS — Site safety</span>
            <Badge variant="secondary">42 cards</Badge>
          </div>
        </AccordionTrigger>
        <AccordionContent className="text-sm text-muted-foreground">
          2 operatives awaiting the CITB touchscreen test.
        </AccordionContent>
      </AccordionItem>
    </Accordion>
  );
}

export function AllCollapsed() {
  return (
    <Accordion type="single" collapsible className="w-full max-w-xl">
      <AccordionItem value="terms">
        <AccordionTrigger>Payment terms</AccordionTrigger>
        <AccordionContent className="text-sm text-muted-foreground">
          30 days from end of month of invoice.
        </AccordionContent>
      </AccordionItem>
      <AccordionItem value="delivery">
        <AccordionTrigger>Delivery and access</AccordionTrigger>
        <AccordionContent className="text-sm text-muted-foreground">
          Deliveries accepted 07:00–16:00, banksman required on site.
        </AccordionContent>
      </AccordionItem>
      <AccordionItem value="returns">
        <AccordionTrigger>Returns policy</AccordionTrigger>
        <AccordionContent className="text-sm text-muted-foreground">
          Unused stock accepted within 14 days, 15% restocking charge.
        </AccordionContent>
      </AccordionItem>
    </Accordion>
  );
}
