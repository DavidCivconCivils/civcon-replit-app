import { deliveryDisplay } from "@shared/delivery";
import { formatDate } from "@/lib/utils";

interface DeliverySummaryProps {
  deliveryMethod?: string | null;
  deliveryAddress?: string | null;
  deliveryDate?: string | null;
  deliveryInstructions?: string | null;
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-xs sm:text-sm text-muted-foreground">{label}:</p>
      <p className="text-sm sm:text-base font-medium">{value}</p>
    </div>
  );
}

// Read-only delivery block shared by the requisition and purchase order previews.
export function DeliverySummary({ deliveryMethod, deliveryAddress, deliveryDate, deliveryInstructions }: DeliverySummaryProps) {
  const display = deliveryDisplay(deliveryMethod);
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4 mb-6">
      <Detail label="Delivery Method" value={display.methodLabel} />
      <Detail label={display.dateLabel} value={deliveryDate ? formatDate(deliveryDate) : "N/A"} />
      {display.hasAddress && (
        <div className="sm:col-span-2">
          <Detail label="Delivery Address" value={deliveryAddress || "N/A"} />
        </div>
      )}
      {deliveryInstructions && (
        <div className="sm:col-span-2">
          <Detail label={display.instructionsLabel} value={deliveryInstructions} />
        </div>
      )}
    </div>
  );
}
