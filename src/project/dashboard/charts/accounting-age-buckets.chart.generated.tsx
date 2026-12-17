/**
 * Scaffolded by chart-builder from `src/project/dashboard/charts/accounting-age-buckets.chart.fixture.ts`. Run `npm run gen:chart` — do NOT hand-write this file.
 * You own this file now — wire data and callbacks to screen logic or override the presentation.
 * To change chart kind, series, or config, edit the spec and re-gen to a scratch path first.
 */
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  XAxis,
  YAxis,
} from 'recharts';
import { cn } from '@/lib/utils';
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  ChartTooltipStyleProvider,
  type ChartConfig,
} from '@/components/ui/chart';
import {
  formatCompactVnd,
  type AccountingDashboardAgeBucketChartPoint,
} from '../model/accounting-dashboard';

const chartConfig = {
  value: { label: 'Giá trị tài sản', color: 'var(--admin-primary, #1677ff)' },
} satisfies ChartConfig;

export interface AccountingAgeBucketsChartProps {
  data: AccountingDashboardAgeBucketChartPoint[];
  metricMode: 'value' | 'count';
  className?: string;
}

export function AccountingAgeBucketsChart({
  data,
  metricMode,
  className,
}: AccountingAgeBucketsChartProps) {
  return (
    <ChartTooltipStyleProvider style="compact">
      <ChartContainer
        config={chartConfig}
        className={cn('h-64 w-full aspect-auto', className)}
      >
        <BarChart
          data={data}
          margin={{ top: 20, right: 12, bottom: 0, left: 0 }}
        >
          <CartesianGrid vertical={false} />
          <XAxis dataKey="label" tickLine={false} axisLine={false} />
          <YAxis
            tickLine={false}
            axisLine={false}
            width={metricMode === 'value' ? 68 : 34}
            allowDecimals={false}
            tickFormatter={(value) =>
              metricMode === 'value'
                ? formatCompactVnd(Number(value))
                : Number(value).toLocaleString('vi-VN')
            }
          />
          <ChartTooltip content={<ChartTooltipContent />} />
          <Bar dataKey="value" radius={[4, 4, 0, 0]} maxBarSize={44}>
            {data.map((entry) => (
              <Cell
                key={entry.bucket}
                fill={entry.fill || 'var(--color-value)'}
              />
            ))}
            <LabelList
              dataKey="value"
              position="top"
              fill="var(--foreground)"
              fontSize={11}
              formatter={(value) =>
                metricMode === 'value'
                  ? formatCompactVnd(Number(value))
                  : Number(value).toLocaleString('vi-VN')
              }
            />
          </Bar>
        </BarChart>
      </ChartContainer>
    </ChartTooltipStyleProvider>
  );
}
