import { useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { formatCurrency, parseDateOnly } from "@/lib/utils";
import { format } from "date-fns";

interface ProjectOrderFeedProps {
  projectId: number;
  purchaseOrders: any[];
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

export function ProjectOrderFeed({ projectId, purchaseOrders }: ProjectOrderFeedProps) {
  const [, setLocation] = useLocation();
  const goToOrders = () => setLocation(`/orders?projectId=${projectId}`);
  const recent = purchaseOrders.slice(0, 8);

  return (
    <section className="glass-panel p-5">
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 className="text-base font-semibold">Order activity</h2>
        <Button variant="outline" size="sm" onClick={goToOrders}>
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
                <li key={po.id} className="relative">
                  <span
                    className={`absolute -left-[33px] top-1 h-3 w-3 rounded-full ring-4 ring-background ${dotClass(po.status)}`}
                    aria-hidden="true"
                  />
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-medium">{po.poNumber}</p>
                      <p className="truncate text-sm text-muted-foreground">
                        {po.supplier?.name ?? "No supplier"} · {issued ? format(issued, "d MMM yyyy") : "Not issued"}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium capitalize ${statusClass(po.status)}`}>
                        {po.status}
                      </span>
                      <span className="font-semibold tabular-nums">
                        {formatCurrency(parseFloat(po.totalAmount || "0") || 0)}
                      </span>
                    </div>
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
