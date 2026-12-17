/**
 * Scaffolded by chart-builder from `src/project/dashboard/charts/handover-status-breakdown.chart.fixture.ts`. Run `npm run gen:chart` — do NOT hand-write this file.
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
import type { HandoverDashboardStatusPoint } from '../model/handover-dashboard';

const chartConfig = {
  value: { label: 'Phiếu bàn giao', color: 'var(--admin-primary, #1677ff)' },
} satisfies ChartConfig;

export interface HandoverStatusBreakdownChartProps {
  data: HandoverDashboardStatusPoint[];
  className?: string;
}

export function HandoverStatusBreakdownChart({
  data,
  className,
}: HandoverStatusBreakdownChartProps) {
  return (
    <ChartTooltipStyleProvider style="compact">
      <ChartContainer
        config={chartConfig}
        className={cn('h-48 w-full aspect-auto', className)}
      >
        <PieChart>
          <ChartTooltip content={<ChartTooltipContent />} />
          <Pie
            data={data}
            dataKey="value"
            nameKey="name"
            outerRadius={76}
            innerRadius={48}
            strokeWidth={2}
          >
            {data.map((entry) => (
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
