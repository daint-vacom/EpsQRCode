/**
 * Scaffolded by chart-builder from `src/project/reports/charts/safety-inspection-group.chart.fixture.ts`. Run `npm run gen:chart` — do NOT hand-write this file.
 * You own this file now — wire data and callbacks to screen logic or override the presentation.
 * To change chart kind, series, or config, edit the spec and re-gen to a scratch path first.
 */
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from 'recharts';
import { cn } from '@/lib/utils';
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  ChartTooltipStyleProvider,
  type ChartConfig,
} from '@/components/ui/chart';
import type { SafetyInspectionReportChartPoint } from '../model/safety-inspection-report';

export interface SafetyInspectionReportGroupChartProps {
  data: SafetyInspectionReportChartPoint[];
  countLabel: string;
  className?: string;
}

export function SafetyInspectionReportGroupChart({
  data,
  countLabel,
  className,
}: SafetyInspectionReportGroupChartProps) {
  const chartConfig = {
    materialCount: {
      label: countLabel,
      color: 'var(--admin-primary)',
    },
  } satisfies ChartConfig;

  return (
    <ChartTooltipStyleProvider style="compact">
      <ChartContainer
        config={chartConfig}
        className={cn('h-80 w-full aspect-auto', className)}
      >
        <BarChart
          data={data}
          margin={{ top: 4, right: 12, bottom: 84, left: 0 }}
        >
          <CartesianGrid vertical={false} />
          <XAxis
            dataKey="modelName"
            type="category"
            interval={0}
            angle={-35}
            textAnchor="end"
            height={100}
            tick={{ fontSize: 11 }}
            tickLine={false}
            axisLine={false}
          />
          <YAxis
            type="number"
            allowDecimals={false}
            tickLine={false}
            axisLine={false}
            width={42}
          />
          <ChartTooltip content={<ChartTooltipContent />} />
          <Bar
            dataKey="materialCount"
            fill="var(--color-materialCount)"
            radius={[4, 4, 0, 0]}
          />
        </BarChart>
      </ChartContainer>
    </ChartTooltipStyleProvider>
  );
}
