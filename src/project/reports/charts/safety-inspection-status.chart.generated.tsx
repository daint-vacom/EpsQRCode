/**
 * Scaffolded by chart-builder from `src/project/reports/charts/safety-inspection-status.chart.fixture.ts`. Run `npm run gen:chart` — do NOT hand-write this file.
 * You own this file now — wire data and callbacks to screen logic or override the presentation.
 * To change chart kind, series, or config, edit the spec and re-gen to a scratch path first.
 */
import { Cell, Pie, PieChart } from 'recharts';
import { cn } from '@/lib/utils';
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  ChartTooltipStyleProvider,
  type ChartConfig,
} from '@/components/ui/chart';
import type { SafetyInspectionReportStatusChartPoint } from '../model/safety-inspection-report';

export interface SafetyInspectionReportStatusChartProps {
  data: SafetyInspectionReportStatusChartPoint[];
  countLabel: string;
  isEmpty?: boolean;
  className?: string;
}

export function SafetyInspectionReportStatusChart({
  data,
  countLabel,
  isEmpty = false,
  className,
}: SafetyInspectionReportStatusChartProps) {
  const chartData = isEmpty
    ? [{ name: '', value: 1, fill: 'var(--admin-chart-empty)' }]
    : data;
  const chartConfig = {
    value: { label: countLabel, color: 'var(--admin-red-primary)' },
  } satisfies ChartConfig;

  return (
    <ChartTooltipStyleProvider style="compact">
      <ChartContainer
        config={chartConfig}
        className={cn('h-48 w-full aspect-auto', className)}
      >
        <PieChart>
          {!isEmpty ? <ChartTooltip content={<ChartTooltipContent />} /> : null}
          <Pie
            data={chartData}
            dataKey="value"
            nameKey="name"
            outerRadius={84}
            innerRadius={52}
          >
            {chartData.map((entry) => (
              <Cell
                key={entry.name}
                fill={entry.fill ?? 'var(--color-value)'}
              />
            ))}
          </Pie>
        </PieChart>
      </ChartContainer>
    </ChartTooltipStyleProvider>
  );
}
