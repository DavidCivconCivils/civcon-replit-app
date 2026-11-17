import { useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { cn, formatCurrency, parseDateOnly } from "@/lib/utils";
import { format } from "date-fns";

interface ProjectOrderFeedProps {
  projectId: number;
  purchaseOrders: any[];
  title?: string;
  /** How many orders to list before the "View more" button. */
  limit?: number;
}

const DONE_STATUSES = ["delivered", "completed", "received"];

function dotClass(status: string) {
  const s = (status || "").toLowerCase();
  if (DONE_STATUSES.includes(s)) return "bg-success";
  if (s === "cancelled") return "bg-muted-foreground";
  return "bg-primary";
}

function statusClass(status: string) {
  const s = (status || "").toLowerCase();
  if (DONE_STATUSES.includes(s)) return "badge-soft-success";
  if (s === "cancelled") return "badge-soft-neutral";
  if (s === "pending" || s === "draft") return "badge-soft-warning";
  return "badge-soft-info";
}

export function ProjectOrderFeed({
  projectId,
  purchaseOrders,
  title = "Order activity",
  limit = 8,
}: ProjectOrderFeedProps) {
  const [, setLocation] = useLocation();
  const goToOrders = () => setLocation(`/orders?projectId=${projectId}`);
  const recent = purchaseOrders.slice(0, limit);

  return (
    <section className="glass-panel min-w-0 p-4 sm:p-5">
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 className="min-w-0 text-base font-semibold">{title}</h2>
        <Button variant="outline" size="sm" className="shrink-0" onClick={goToOrders}>
          View All Orders
        </Button>
      </div>

      {purchaseOrders.length === 0 ? (
        <p className="text-sm text-muted-foreground">No purchase orders for this project</p>
      ) : (
        <>
          <ol className="relative ml-1.5 space-y-5 border-l-2 border-border pl-6">
            {recent.map((po) => {
              const issued = parseDateOnly(po.issueDate);
              return (
                <li key={po.id} className="relative grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-3">
                  <span
                    className={cn("absolute -left-[33px] top-1 h-3 w-3 rounded-full ring-4 ring-background", dotClass(po.status))}
                    aria-hidden="true"
                  />
                  <div className="min-w-0">
                    <p className="truncate font-medium">{po.poNumber}</p>
                    <p className="flex min-w-0 gap-1 text-sm text-muted-foreground">
                      <span className="min-w-0 truncate" title={po.supplier?.name}>
                        {po.supplier?.name ?? "No supplier"}
                      </span>
                      <span className="shrink-0">· {issued ? format(issued, "d MMM yyyy") : "Not issued"}</span>
                    </p>
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    <span className="font-semibold tabular-nums">
                      {formatCurrency(parseFloat(po.totalAmount || "0") || 0)}
                    </span>
                    <span
                      className={cn(
                        "inline-flex whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium capitalize",
                        statusClass(po.status),
                      )}
                    >
                      {po.status}
                    </span>
                  </div>
                </li>
              );
            })}
          </ol>
          {purchaseOrders.length > recent.length && (
            <Button variant="outline" className="mt-5 w-full" onClick={goToOrders}>
              View {purchaseOrders.length - recent.length} more orders
            </Button>
          )}
        </>
      )}
    </section>
  );
}
