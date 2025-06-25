import { Link } from "wouter";
import { Requisition } from "@shared/schema";
import { formatCurrency, formatDate, getStatusColor } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

interface RecentRequisitionsProps {
  requisitions: Requisition[];
}

export default function RecentRequisitions({ requisitions }: RecentRequisitionsProps) {
  const recentRequisitions = requisitions?.slice(0, 5) || [];

  return (
    <Card className="ios-card">
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle className="text-lg font-semibold">Recent Requisitions</CardTitle>
        <Link href="/requisitions">
          <a className="text-sm text-purple-600 hover:text-purple-700 font-medium">
            View all →
          </a>
        </Link>
      </CardHeader>
      <CardContent>
        <div className="space-y-3">
          {recentRequisitions.length === 0 ? (
            <p className="text-slate-500 text-center py-4">No requisitions found</p>
          ) : (
            recentRequisitions.map((requisition) => {
              const statusColor = getStatusColor(requisition.status);
              return (
                <div key={requisition.id} className="flex items-center justify-between p-3 rounded-lg border border-slate-100 hover:bg-slate-50 transition-colors">
                  <div className="flex-1 min-w-0">
                    <h4 className="font-medium text-slate-900 truncate">
                      {requisition.requisitionNumber}
                    </h4>
                    <p className="text-sm text-slate-500 truncate">
                      {requisition.description}
                    </p>
                  </div>
                  <div className="flex items-center space-x-3">
                    <div className="text-right">
                      <p className="text-sm font-medium text-slate-900">
                        {formatCurrency(requisition.totalAmount)}
                      </p>
                      <p className="text-xs text-slate-500">
                        {formatDate(requisition.createdAt)}
                      </p>
                    </div>
                    <Badge className={`${statusColor.bg} ${statusColor.text} capitalize`}>
                      {requisition.status}
                    </Badge>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </CardContent>
    </Card>
  );
}