import {
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
} from "civcon-ui";

export function RequisitionSplit() {
  return (
    <div className="h-64 w-full max-w-2xl overflow-hidden rounded-lg border">
      <ResizablePanelGroup direction="horizontal">
      <ResizablePanel defaultSize={35}>
        <div className="h-full space-y-2 p-4">
          <p className="text-sm font-medium">Requisitions</p>
          <p className="text-sm text-muted-foreground">REQ-2041 · £18,420</p>
          <p className="text-sm text-muted-foreground">REQ-2042 · £4,110</p>
          <p className="text-sm text-muted-foreground">REQ-2043 · £27,905</p>
        </div>
      </ResizablePanel>
      <ResizableHandle />
      <ResizablePanel defaultSize={65}>
        <div className="h-full space-y-2 p-4">
          <p className="text-sm font-medium">REQ-2041 — Ravenswood Viaduct</p>
          <p className="text-sm text-muted-foreground">
            Raised by Sarah Whitfield on 15 May 2025. Six line items covering
            formwork hire, rebar tying and site consumables.
          </p>
        </div>
      </ResizablePanel>
    </ResizablePanelGroup>
    </div>
  );
}

export function WithHandle() {
  return (
    <div className="h-64 w-full max-w-2xl overflow-hidden rounded-lg border">
      <ResizablePanelGroup direction="horizontal">
      <ResizablePanel defaultSize={50}>
        <div className="flex h-full items-center justify-center p-4 text-sm">
          Supplier list
        </div>
      </ResizablePanel>
      <ResizableHandle withHandle />
      <ResizablePanel defaultSize={50}>
        <div className="flex h-full items-center justify-center p-4 text-sm">
          Depot assignments
        </div>
      </ResizablePanel>
    </ResizablePanelGroup>
    </div>
  );
}

export function VerticalStack() {
  return (
    <div className="h-64 w-full max-w-2xl overflow-hidden rounded-lg border">
      <ResizablePanelGroup direction="vertical">
      <ResizablePanel defaultSize={40}>
        <div className="h-full p-4">
          <p className="text-sm font-medium">PO-1187 — Hanson Aggregates</p>
          <p className="text-sm text-muted-foreground">
            £18,420.00 committed · delivery 21 May 2025
          </p>
        </div>
      </ResizablePanel>
      <ResizableHandle withHandle />
      <ResizablePanel defaultSize={60}>
        <div className="h-full p-4">
          <p className="text-sm font-medium">Audit trail</p>
          <p className="text-sm text-muted-foreground">
            Approved by M. Okafor (Financial Controller) on 15 May 2025.
          </p>
        </div>
      </ResizablePanel>
    </ResizablePanelGroup>
    </div>
  );
}

export function ThreeColumn() {
  return (
    <div className="h-64 w-full max-w-2xl overflow-hidden rounded-lg border">
      <ResizablePanelGroup direction="horizontal">
      <ResizablePanel defaultSize={25}>
        <div className="h-full p-4 text-sm">Projects</div>
      </ResizablePanel>
      <ResizableHandle />
      <ResizablePanel defaultSize={40}>
        <div className="h-full p-4 text-sm">Orders</div>
      </ResizablePanel>
      <ResizableHandle />
      <ResizablePanel defaultSize={35}>
        <div className="h-full p-4 text-sm">Deliveries</div>
      </ResizablePanel>
    </ResizablePanelGroup>
    </div>
  );
}
