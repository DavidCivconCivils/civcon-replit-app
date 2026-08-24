import { ChartContainer, ChartLegend, ChartLegendContent } from "civcon-ui";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  XAxis,
  YAxis,
} from "recharts";

const monthlySpend = [
  { month: "Jan", committed: 184000, invoiced: 151000 },
  { month: "Feb", committed: 212500, invoiced: 178400 },
  { month: "Mar", committed: 168900, invoiced: 160200 },
  { month: "Apr", committed: 243100, invoiced: 199750 },
  { month: "May", committed: 276400, invoiced: 231600 },
  { month: "Jun", committed: 198300, invoiced: 187900 },
];

const spendConfig = {
  committed: { label: "Committed", color: "hsl(var(--primary))" },
  invoiced: { label: "Invoiced", color: "hsl(var(--muted-foreground))" },
};

export function CommittedSpendByMonth() {
  return (
    <ChartContainer config={spendConfig} className="h-64 w-full">
      <BarChart data={monthlySpend}>
        <CartesianGrid vertical={false} />
        <XAxis dataKey="month" tickLine={false} axisLine={false} />
        <YAxis tickLine={false} axisLine={false} width={60} />
        <Bar
          dataKey="committed"
          fill="var(--color-committed)"
          radius={4}
          isAnimationActive={false}
        />
      </BarChart>
    </ChartContainer>
  );
}

export function CommittedVersusInvoiced() {
  return (
    <ChartContainer config={spendConfig} className="h-64 w-full">
      <BarChart data={monthlySpend}>
        <CartesianGrid vertical={false} />
        <XAxis dataKey="month" tickLine={false} axisLine={false} />
        <YAxis tickLine={false} axisLine={false} width={60} />
        <ChartLegend content={<ChartLegendContent />} />
        <Bar
          dataKey="committed"
          fill="var(--color-committed)"
          radius={4}
          isAnimationActive={false}
        />
        <Bar
          dataKey="invoiced"
          fill="var(--color-invoiced)"
          radius={4}
          isAnimationActive={false}
        />
      </BarChart>
    </ChartContainer>
  );
}

export function RequisitionsRaisedTrend() {
  const requisitions = [
    { month: "Jan", raised: 34 },
    { month: "Feb", raised: 41 },
    { month: "Mar", raised: 29 },
    { month: "Apr", raised: 52 },
    { month: "May", raised: 61 },
    { month: "Jun", raised: 47 },
  ];

  return (
    <ChartContainer
      config={{ raised: { label: "Requisitions", color: "hsl(var(--primary))" } }}
      className="h-64 w-full"
    >
      <LineChart data={requisitions}>
        <CartesianGrid vertical={false} />
        <XAxis dataKey="month" tickLine={false} axisLine={false} />
        <YAxis tickLine={false} axisLine={false} width={40} />
        <Line
          dataKey="raised"
          type="monotone"
          stroke="var(--color-raised)"
          strokeWidth={2}
          dot={{ r: 3 }}
          isAnimationActive={false}
        />
      </LineChart>
    </ChartContainer>
  );
}

export function BudgetDrawdownArea() {
  const drawdown = [
    { week: "W18", drawn: 218000 },
    { week: "W19", drawn: 256400 },
    { week: "W20", drawn: 301900 },
    { week: "W21", drawn: 348200 },
    { week: "W22", drawn: 384700 },
    { week: "W23", drawn: 412880 },
  ];

  return (
    <ChartContainer
      config={{
        drawn: { label: "Drawn against budget", color: "hsl(var(--primary))" },
      }}
      className="h-64 w-full"
    >
      <AreaChart data={drawdown}>
        <CartesianGrid vertical={false} />
        <XAxis dataKey="week" tickLine={false} axisLine={false} />
        <YAxis tickLine={false} axisLine={false} width={60} />
        <Area
          dataKey="drawn"
          type="monotone"
          stroke="var(--color-drawn)"
          fill="var(--color-drawn)"
          fillOpacity={0.2}
          isAnimationActive={false}
          strokeWidth={2}
        />
      </AreaChart>
    </ChartContainer>
  );
}
