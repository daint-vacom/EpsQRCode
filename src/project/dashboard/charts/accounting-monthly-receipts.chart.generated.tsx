/**
 * Scaffolded by chart-builder from `src/project/dashboard/charts/accounting-monthly-receipts.chart.fixture.ts`. Run `npm run gen:chart` — do NOT hand-write this file.
 * You own this file now — wire data and callbacks to screen logic or override the presentation.
 * To change chart kind, series, or config, edit the spec and re-gen to a scratch path first.
 */
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  XAxis,
  YAxis,
} from 'recharts';
import { cn } from '@/lib/utils';
import {
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
  ChartTooltipStyleProvider,
  type ChartConfig,
} from '@/components/ui/chart';
import {
  formatCompactVnd,
  type AccountingDashboardMonthlyReceiptPoint,
} from '../model/accounting-dashboard';

const chartConfig = {
  fixedAssetCount: { label: 'TSCĐ', color: 'var(--admin-primary, #1677ff)' },
  toolEquipmentCount: {
    label: 'CCDC',
    color: 'var(--admin-success-text, #388e2f)',
  },
  unassignedCount: {
    label: 'Chưa phân loại',
    color: 'var(--admin-neutral-300, #c2c3ca)',
  },
  totalValue: {
    label: 'Giá trị nhập (VNĐ)',
    color: 'var(--admin-amber-primary, #fe9a00)',
  },
} satisfies ChartConfig;

export interface AccountingMonthlyReceiptsChartProps {
  data: AccountingDashboardMonthlyReceiptPoint[];
  className?: string;
}

export function AccountingMonthlyReceiptsChart({
  data,
  className,
}: AccountingMonthlyReceiptsChartProps) {
  return (
    <ChartTooltipStyleProvider style="compact">
      <ChartContainer
        config={chartConfig}
        className={cn('h-64 w-full aspect-auto', className)}
      >
        <ComposedChart
          data={data}
          margin={{ top: 8, right: 8, bottom: 0, left: 0 }}
        >
          <CartesianGrid vertical={false} />
          <XAxis dataKey="label" tickLine={false} axisLine={false} />
          <YAxis
            yAxisId="left"
            tickLine={false}
            axisLine={false}
            width={34}
            allowDecimals={false}
            tickFormatter={(value) => Number(value).toLocaleString('vi-VN')}
          />
          <YAxis
            yAxisId="right"
            orientation="right"
            tickLine={false}
            axisLine={false}
            width={68}
            tickFormatter={(value) => formatCompactVnd(Number(value))}
          />
          <ChartTooltip content={<ChartTooltipContent />} />
          <ChartLegend content={<ChartLegendContent />} />
          <Bar
            yAxisId="left"
            dataKey="fixedAssetCount"
            stackId="receipts"
            fill="var(--color-fixedAssetCount)"
            radius={[0, 0, 0, 0]}
            maxBarSize={28}
          />
          <Bar
            yAxisId="left"
            dataKey="toolEquipmentCount"
            stackId="receipts"
            fill="var(--color-toolEquipmentCount)"
            radius={[0, 0, 0, 0]}
            maxBarSize={28}
          />
          <Bar
            yAxisId="left"
            dataKey="unassignedCount"
            stackId="receipts"
            fill="var(--color-unassignedCount)"
            radius={[4, 4, 0, 0]}
            maxBarSize={28}
          />
          <Line
            yAxisId="right"
            dataKey="totalValue"
            type="monotone"
            stroke="var(--color-totalValue)"
            strokeWidth={2}
            dot={{ r: 3 }}
            activeDot={{ r: 5 }}
          />
        </ComposedChart>
      </ChartContainer>
    </ChartTooltipStyleProvider>
  );
}
