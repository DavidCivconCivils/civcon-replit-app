import {
  Toast,
  ToastClose,
  ToastDescription,
  ToastProvider,
  ToastTitle,
  ToastViewport,
} from "civcon-ui";

// The app renders a single <Toaster /> at the root; it draws whatever is in the
// useToast store. Nothing is queued in a static preview, so these cells show the
// exact markup Toaster emits for a queued toast.
export function QueuedToast() {
  return (
    <ToastProvider duration={1000000}>
      <Toast open style={{ animation: "none" }}>
        <div className="grid gap-1">
          <ToastTitle>Supplier saved</ToastTitle>
          <ToastDescription>
            Aggregate Industries UK was added to the supplier list.
          </ToastDescription>
        </div>
        <ToastClose />
      </Toast>
      <ToastViewport className="static max-w-md" />
    </ToastProvider>
  );
}

export function StackedToasts() {
  return (
    <ToastProvider duration={1000000}>
      <Toast open style={{ animation: "none" }}>
        <div className="grid gap-1">
          <ToastTitle>Delivery confirmed</ToastTitle>
          <ToastDescription>
            PO-1174 marked delivered at Bristol Depot.
          </ToastDescription>
        </div>
        <ToastClose />
      </Toast>
      <Toast open variant="destructive" style={{ animation: "none" }}>
        <div className="grid gap-1">
          <ToastTitle>Email failed</ToastTitle>
          <ToastDescription>
            PO-1188 could not be sent to accounts@travisperkins.example.
          </ToastDescription>
        </div>
        <ToastClose />
      </Toast>
      <ToastViewport className="static max-w-md" />
    </ToastProvider>
  );
}
