import { Card, CardContent, CardHeader, CardTitle, LoadingTableRows } from "civcon-ui";

export function OrdersTable() {
  return (
    <Card className="w-full">
      <CardHeader className="pb-2">
        <CardTitle className="text-base">Purchase orders</CardTitle>
      </CardHeader>
      <CardContent>
        <LoadingTableRows rowCount={5} columnCount={6} />
      </CardContent>
    </Card>
  );
}

export function DashboardProjects() {
  return (
    <Card className="w-full">
      <CardHeader className="pb-2">
        <CardTitle className="text-base">Active projects</CardTitle>
      </CardHeader>
      <CardContent>
        <LoadingTableRows rowCount={4} columnCount={4} />
      </CardContent>
    </Card>
  );
}

export function WideRequisitionGrid() {
  return (
    <div className="w-full rounded-lg border bg-card p-4">
      <LoadingTableRows rowCount={8} columnCount={7} />
    </div>
  );
}
