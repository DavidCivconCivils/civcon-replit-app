import {
  Toast,
  ToastAction,
  ToastClose,
  ToastDescription,
  ToastProvider,
  ToastTitle,
  ToastViewport,
} from "civcon-ui";

export function Success() {
  return (
    <ToastProvider duration={1000000}>
      <Toast open style={{ animation: "none" }}>
        <div className="grid gap-1">
          <ToastTitle>Purchase order issued</ToastTitle>
          <ToastDescription>
            PO-1187 was emailed to Hanson Aggregates.
          </ToastDescription>
        </div>
        <ToastClose />
      </Toast>
      <ToastViewport className="static max-w-md" />
    </ToastProvider>
  );
}

export function Destructive() {
  return (
    <ToastProvider duration={1000000}>
      <Toast open variant="destructive" style={{ animation: "none" }}>
        <div className="grid gap-1">
          <ToastTitle>Could not submit requisition</ToastTitle>
          <ToastDescription>
            REQ-2049 has no project assigned. Pick a project and try again.
          </ToastDescription>
        </div>
        <ToastClose />
      </Toast>
      <ToastViewport className="static max-w-md" />
    </ToastProvider>
  );
}

export function WithAction() {
  return (
    <ToastProvider duration={1000000}>
      <Toast open style={{ animation: "none" }}>
        <div className="grid gap-1">
          <ToastTitle>Requisition approved</ToastTitle>
          <ToastDescription>
            REQ-2051 (£4,280.00) is ready for the Financial Controller.
          </ToastDescription>
        </div>
        <ToastAction altText="Raise purchase order">Raise PO</ToastAction>
        <ToastClose />
      </Toast>
      <ToastViewport className="static max-w-md" />
    </ToastProvider>
  );
}
