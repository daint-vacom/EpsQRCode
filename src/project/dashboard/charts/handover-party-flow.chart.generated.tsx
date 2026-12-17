/**
 * Scaffolded by chart-builder from `src/project/dashboard/charts/handover-party-flow.chart.fixture.ts`. Run `npm run gen:chart` — do NOT hand-write this file.
 * You own this file now — wire data and callbacks to screen logic or override the presentation.
 * To change chart kind, series, or config, edit the spec and re-gen to a scratch path first.
 */
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from 'recharts';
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
import type { HandoverDashboardPartyFlowPoint } from '../model/handover-dashboard';

const chartConfig = {
  sentItemCount: {
    label: 'Thiết bị giao đi',
    color: 'var(--admin-primary, #1677ff)',
  },
  receivedItemCount: {
    label: 'Thiết bị nhận về',
    color: 'var(--admin-success-text, #388e2f)',
  },
} satisfies ChartConfig;

export interface HandoverPartyFlowChartProps {
  data: HandoverDashboardPartyFlowPoint[];
  height?: number;
  className?: string;
}

export function HandoverPartyFlowChart({
  data,
  height,
  className,
}: HandoverPartyFlowChartProps) {
  const computedHeight = height ?? Math.max(220, data.length * 40 + 40);

  return (
    <ChartTooltipStyleProvider style="compact">
      <ChartContainer
        config={chartConfig}
        className={cn('w-full aspect-auto', className)}
        style={{ height: computedHeight }}
      >
        <BarChart
          data={data}
          layout="vertical"
          margin={{ top: 4, right: 16, bottom: 4, left: 0 }}
          barGap={2}
          barCategoryGap={10}
        >
          <CartesianGrid horizontal={false} />
          <XAxis
            type="number"
            tickLine={false}
            axisLine={false}
            allowDecimals={false}
            tickFormatter={(value) => Number(value).toLocaleString('vi-VN')}
          />
          <YAxis
            type="category"
            dataKey="partyShortName"
            tickLine={false}
            axisLine={false}
            width={116}
          />
          <ChartTooltip content={<ChartTooltipContent />} />
          <ChartLegend content={<ChartLegendContent />} />
          <Bar
            dataKey="sentItemCount"
            fill="var(--color-sentItemCount)"
            radius={[0, 4, 4, 0]}
            maxBarSize={14}
          />
          <Bar
            dataKey="receivedItemCount"
            fill="var(--color-receivedItemCount)"
            radius={[0, 4, 4, 0]}
            maxBarSize={14}
          />
        </BarChart>
      </ChartContainer>
    </ChartTooltipStyleProvider>
  );
}
