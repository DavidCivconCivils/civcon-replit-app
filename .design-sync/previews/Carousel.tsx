import {
  Card,
  CardContent,
  Carousel,
  CarouselContent,
  CarouselItem,
  CarouselNext,
  CarouselPrevious,
} from "civcon-ui";

export function ProjectSpend() {
  return (
    <div className="px-12">
      <Carousel className="w-full max-w-sm">
      <CarouselContent>
        {[
          ["Ravenswood Viaduct", "£412,880", "34 open orders"],
          ["A604 Culvert Renewal", "£188,240", "12 open orders"],
          ["Salford Quays Wall", "£94,610", "7 open orders"],
          ["Bolton Depot Yard", "£41,305", "3 open orders"],
        ].map(([project, spend, orders]) => (
          <CarouselItem key={project}>
            <Card>
              <CardContent className="flex aspect-video flex-col items-center justify-center p-6">
                <p className="text-sm font-medium">{project}</p>
                <p className="mt-2 text-3xl font-semibold">{spend}</p>
                <p className="mt-1 text-xs text-muted-foreground">{orders}</p>
              </CardContent>
            </Card>
          </CarouselItem>
        ))}
      </CarouselContent>
      <CarouselPrevious />
      <CarouselNext />
    </Carousel>
    </div>
  );
}

export function MultipleDepots() {
  return (
    <div className="px-12">
      <Carousel opts={{ align: "start" }} className="w-full max-w-sm">
      <CarouselContent>
        {[
          ["Depot 3", "Warrington"],
          ["Depot 7", "Runcorn"],
          ["Depot 11", "Salford Quays"],
          ["Depot 14", "Bolton"],
          ["Depot 19", "Stockport"],
        ].map(([depot, town]) => (
          <CarouselItem key={depot} className="basis-1/2">
            <Card>
              <CardContent className="flex h-32 flex-col items-center justify-center p-4">
                <p className="text-sm font-medium">{depot}</p>
                <p className="text-xs text-muted-foreground">{town}</p>
              </CardContent>
            </Card>
          </CarouselItem>
        ))}
      </CarouselContent>
      <CarouselPrevious />
      <CarouselNext />
    </Carousel>
    </div>
  );
}

export function VerticalOrders() {
  return (
    <div className="py-12">
      <Carousel
        orientation="vertical"
        opts={{ align: "start" }}
        className="w-full max-w-sm"
      >
      <CarouselContent className="h-64">
        {[
          ["PO-1187", "Hanson Aggregates", "£18,420.00"],
          ["PO-1188", "Travis Perkins plc", "£4,110.00"],
          ["PO-1189", "Speedy Hire", "£2,640.00"],
          ["PO-1190", "Jewson", "£1,285.00"],
        ].map(([ref, supplier, value]) => (
          <CarouselItem key={ref} className="basis-1/2">
            <Card>
              <CardContent className="flex h-full flex-col justify-center p-4">
                <p className="text-sm font-medium">
                  {ref} — {supplier}
                </p>
                <p className="text-xs text-muted-foreground">{value}</p>
              </CardContent>
            </Card>
          </CarouselItem>
        ))}
      </CarouselContent>
      <CarouselPrevious />
      <CarouselNext />
    </Carousel>
    </div>
  );
}
