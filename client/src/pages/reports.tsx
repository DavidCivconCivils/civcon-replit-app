import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { format } from "date-fns";
import { usePermissions } from "@/hooks/usePermissions";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { EmptyState } from "@/components/ui/empty-state";
import { formatCurrency } from "@/lib/utils";
import { Download, BarChart, TrendingUp, PoundSterling, ShieldAlert } from "lucide-react";
import { triggerBlobDownload } from "@/components/requisitions/requisitionHelpers";

import {
  BarChart as RechartsBarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  LineChart,
  Line,
} from "recharts";

const REPORT_QUERY = {
  staleTime: 5 * 60 * 1000,
  gcTime: 10 * 60 * 1000,
};

const toAmount = (value: unknown) => {
  const n = parseFloat(String(value ?? 0));
  return Number.isFinite(n) ? n : 0;
};

const currencyTooltip = (value: unknown) => formatCurrency(toAmount(value));

// Percentage change, or null when there is no baseline to compare against.
function percentChange(current: number, previous: number): number | null {
  if (!previous || !Number.isFinite(previous)) return null;
  return ((current - previous) / previous) * 100;
}

function ChangeLine({ change, suffix = "vs last month" }: { change: number | null; suffix?: string }) {
  if (change === null) return <p className="text-xs text-muted-foreground">No prior month to compare</p>;
  return (
    <p className={`text-xs ${change > 0 ? "text-status-success" : "text-status-error"}`}>
      {change > 0 ? "+" : ""}
      {change.toFixed(0)}% {suffix}
    </p>
  );
}

// Escape a CSV cell and neutralise spreadsheet formulas.
function csvCell(value: unknown): string {
  let text = value === null || value === undefined ? "" : String(value);
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function toCsv(headers: string[], rows: unknown[][]): string {
  return [headers, ...rows].map((row) => row.map(csvCell).join(",")).join("\r\n");
}

function ChartState({ isLoading, isError, isEmpty, emptyText, children }: {
  isLoading: boolean;
  isError: boolean;
  isEmpty: boolean;
  emptyText: string;
  children: React.ReactNode;
}) {
  if (isLoading) {
    return (
      <div className="h-64 flex items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-r-transparent"></div>
      </div>
    );
  }
  if (isError) {
    return (
      <div className="h-64 flex items-center justify-center">
        <p className="text-destructive">Could not load this report.</p>
      </div>
    );
  }
  if (isEmpty) {
    return (
      <div className="h-64 flex items-center justify-center">
        <p className="text-muted-foreground">{emptyText}</p>
      </div>
    );
  }
  return <>{children}</>;
}

export default function Reports() {
  const { user } = useAuth();
  const { can } = usePermissions();
  const { toast } = useToast();
  const canView = can("reports.view");
  const [exportType, setExportType] = useState("project-expenditure");

  const projectQuery = useQuery<any[]>({ queryKey: ['/api/reports/project-expenditures'], enabled: canView, ...REPORT_QUERY });
  const supplierQuery = useQuery<any[]>({ queryKey: ['/api/reports/top-suppliers'], enabled: canView, ...REPORT_QUERY });
  const trendQuery = useQuery<any[]>({ queryKey: ['/api/reports/monthly-trend'], enabled: canView, ...REPORT_QUERY });
  const userQuery = useQuery<any[]>({ queryKey: ['/api/reports/user-expenditures'], enabled: canView, ...REPORT_QUERY });

  const projectExpenditures = projectQuery.data ?? [];
  const topSuppliers = supplierQuery.data ?? [];
  const monthlyTrend = trendQuery.data ?? [];
  const userExpenditures = userQuery.data ?? [];

  const handleExport = () => {
    let headers: string[];
    let rows: unknown[][];
    switch (exportType) {
      case "user-expenditure":
        headers = ["User", "Requisitions", "Total Spent"];
        rows = userExpenditures.map((u) => [u.userName, u.requisitionCount, toAmount(u.totalAmount).toFixed(2)]);
        break;
      case "top-suppliers":
        headers = ["Supplier", "Purchase Orders", "Total Value"];
        rows = topSuppliers.map((s) => [s.supplierName, s.orderCount, toAmount(s.totalAmount).toFixed(2)]);
        break;
      case "monthly-trend":
        headers = ["Month", "Orders", "Purchase Value"];
        rows = monthlyTrend.map((m) => [m.month, m.orderCount, toAmount(m.totalAmount).toFixed(2)]);
        break;
      default:
        headers = ["Project", "Total Spent"];
        rows = projectExpenditures.map((p) => [p.projectName, toAmount(p.totalAmount).toFixed(2)]);
    }
    if (rows.length === 0) {
      toast({ title: "Nothing to export", description: "This report has no data yet.", variant: "destructive" });
      return;
    }
    const blob = new Blob([toCsv(headers, rows)], { type: "text/csv;charset=utf-8" });
    triggerBlobDownload(blob, `${exportType}_${format(new Date(), "yyyy-MM-dd")}.csv`);
  };

  if (!canView) {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-bold text-foreground">Reports</h1>
        <div className="bg-card rounded-xl shadow-sm border border-border overflow-hidden">
          <EmptyState icon={ShieldAlert} title="Access restricted" description="Reports are not available for your role." />
        </div>
      </div>
    );
  }

  const latest = monthlyTrend[monthlyTrend.length - 1];
  const previous = monthlyTrend.length > 1 ? monthlyTrend[monthlyTrend.length - 2] : null;
  const avgOrderValue = (m: any) => (m && m.orderCount ? toAmount(m.totalAmount) / m.orderCount : 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <h1 className="text-2xl font-bold text-foreground">Reports</h1>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
          <div className="sm:w-56">
            <Label htmlFor="export-type">Export report</Label>
            <Select value={exportType} onValueChange={setExportType}>
              <SelectTrigger id="export-type">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="project-expenditure">Project Expenditure</SelectItem>
                <SelectItem value="user-expenditure">Expenditure by User</SelectItem>
                <SelectItem value="top-suppliers">Top Suppliers</SelectItem>
                <SelectItem value="monthly-trend">Monthly Trend</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <Button className="flex items-center" onClick={handleExport}>
            <Download className="mr-2 h-4 w-4" />
            Export CSV
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-lg font-medium flex items-center">
              <BarChart className="mr-2 h-5 w-5" />
              Expenditure by User
            </CardTitle>
          </CardHeader>
          <CardContent>
            <ChartState isLoading={userQuery.isLoading} isError={userQuery.isError} isEmpty={userExpenditures.length === 0} emptyText="No user expenditure data available">
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <RechartsBarChart
                    data={userExpenditures.map((item) => ({ ...item, totalAmount: toAmount(item.totalAmount) }))}
                    margin={{ top: 5, right: 30, left: 20, bottom: 5 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="userName" tick={{ fontSize: 10 }} />
                    <YAxis domain={[0, (dataMax: number) => Math.ceil(dataMax * 1.1) || 1]} />
                    <Tooltip formatter={currencyTooltip} />
                    <Bar dataKey="totalAmount" fill="#2980b9" name="Total Spent" />
                  </RechartsBarChart>
                </ResponsiveContainer>
              </div>
              <div className="mt-4 space-y-2">
                {userExpenditures.map((u) => (
                  <div key={u.userId} className="flex justify-between">
                    <span className="text-sm text-muted-foreground">
                      {u.userName} ({u.requisitionCount} requisitions):
                    </span>
                    <span className="text-sm font-medium">{formatCurrency(toAmount(u.totalAmount))}</span>
                  </div>
                ))}
              </div>
            </ChartState>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-lg font-medium flex items-center">
              <BarChart className="mr-2 h-5 w-5" />
              Project Expenditure
            </CardTitle>
          </CardHeader>
          <CardContent>
            <ChartState isLoading={projectQuery.isLoading} isError={projectQuery.isError} isEmpty={projectExpenditures.length === 0} emptyText="No project expenditure data available">
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <RechartsBarChart
                    data={projectExpenditures.map((item) => ({ ...item, totalAmount: toAmount(item.totalAmount) }))}
                    margin={{ top: 5, right: 30, left: 20, bottom: 5 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="projectName" tick={{ fontSize: 10 }} />
                    <YAxis domain={[0, (dataMax: number) => Math.ceil(dataMax * 1.1) || 1]} />
                    <Tooltip formatter={currencyTooltip} />
                    <Bar dataKey="totalAmount" fill="#1a5276" name="Total Spent" />
                  </RechartsBarChart>
                </ResponsiveContainer>
              </div>
              <div className="mt-4 space-y-2">
                {projectExpenditures.map((p) => (
                  <div key={p.projectId} className="flex justify-between">
                    <span className="text-sm text-muted-foreground">{p.projectName}:</span>
                    <span className="text-sm font-medium">{formatCurrency(toAmount(p.totalAmount))}</span>
                  </div>
                ))}
              </div>
            </ChartState>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-lg font-medium flex items-center">
              <PoundSterling className="mr-2 h-5 w-5" />
              Top Suppliers by Value
            </CardTitle>
          </CardHeader>
          <CardContent>
            <ChartState isLoading={supplierQuery.isLoading} isError={supplierQuery.isError} isEmpty={topSuppliers.length === 0} emptyText="No supplier data available">
              <ul className="divide-y divide-border">
                {topSuppliers.map((s) => (
                  <li key={s.supplierId} className="py-3 flex justify-between items-center">
                    <div>
                      <p className="text-sm font-medium text-foreground">{s.supplierName}</p>
                      <p className="text-xs text-muted-foreground">{s.orderCount} Purchase Orders</p>
                    </div>
                    <p className="text-sm font-medium">{formatCurrency(toAmount(s.totalAmount))}</p>
                  </li>
                ))}
              </ul>
            </ChartState>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-lg font-medium flex items-center">
              <TrendingUp className="mr-2 h-5 w-5" />
              Monthly Purchase Trend
            </CardTitle>
          </CardHeader>
          <CardContent>
            <ChartState isLoading={trendQuery.isLoading} isError={trendQuery.isError} isEmpty={monthlyTrend.length === 0} emptyText="No monthly trend data available">
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart
                    data={monthlyTrend.map((item) => ({ ...item, totalAmount: toAmount(item.totalAmount) }))}
                    margin={{ top: 5, right: 30, left: 20, bottom: 5 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="month" />
                    <YAxis domain={[0, (dataMax: number) => Math.ceil(dataMax * 1.1) || 1]} />
                    <Tooltip
                      formatter={(value, _name, item) =>
                        item?.dataKey === "totalAmount" ? formatCurrency(toAmount(value)) : (value as number)
                      }
                    />
                    <Legend />
                    <Line type="monotone" dataKey="totalAmount" name="Purchase Value" stroke="#1a5276" strokeWidth={2} />
                    <Line type="monotone" dataKey="orderCount" name="Orders Count" stroke="#f39c12" strokeWidth={2} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
              {latest && (
                <div className="mt-4 grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="text-center">
                    <p className="text-xs text-muted-foreground">This Month</p>
                    <p className="text-lg font-medium text-foreground">{formatCurrency(toAmount(latest.totalAmount))}</p>
                    {previous && <ChangeLine change={percentChange(toAmount(latest.totalAmount), toAmount(previous.totalAmount))} />}
                  </div>
                  <div className="text-center">
                    <p className="text-xs text-muted-foreground">Avg. Order Value</p>
                    <p className="text-lg font-medium text-foreground">{formatCurrency(avgOrderValue(latest))}</p>
                    {previous && <ChangeLine change={percentChange(avgOrderValue(latest), avgOrderValue(previous))} />}
                  </div>
                  <div className="text-center">
                    <p className="text-xs text-muted-foreground">Orders Count</p>
                    <p className="text-lg font-medium text-foreground">{latest.orderCount ?? 0}</p>
                    {previous && (
                      <p className={`text-xs ${(latest.orderCount ?? 0) > (previous.orderCount ?? 0) ? 'text-status-success' : 'text-status-error'}`}>
                        {(latest.orderCount ?? 0) > (previous.orderCount ?? 0) ? '+' : ''}
                        {(latest.orderCount ?? 0) - (previous.orderCount ?? 0)} vs last month
                      </p>
                    )}
                  </div>
                </div>
              )}
            </ChartState>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
