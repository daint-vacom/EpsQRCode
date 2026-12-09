/**
 * Scaffolded by chart-builder from `src/project/reports/charts/safety-inspection-organization.chart.fixture.ts`. Run `npm run gen:chart` — do NOT hand-write this file.
 * You own this file now — wire data and callbacks to screen logic or override the presentation.
 * To change chart kind, series, or config, edit the spec and re-gen to a scratch path first.
 */
import {
  Bar,
  BarChart,
  CartesianGrid,
  LabelList,
  XAxis,
  YAxis,
  type TooltipProps,
} from 'recharts';
import { cn } from '@/lib/utils';
import {
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  type ChartConfig,
} from '@/components/ui/chart';
import type { SafetyInspectionReportOrganizationChartPoint } from '../model/safety-inspection-report';

interface SafetyInspectionReportOrganizationTooltipProps extends Pick<
  TooltipProps<number, string>,
  'active' | 'payload'
> {
  labels: SafetyInspectionReportOrganizationChartProps['labels'];
  totalLabel: string;
  formatCount: (value: number) => string;
}

function SafetyInspectionReportOrganizationTooltip({
  active,
  payload,
  labels,
  totalLabel,
  formatCount,
}: SafetyInspectionReportOrganizationTooltipProps) {
  const point = payload?.[0]?.payload as
    | SafetyInspectionReportOrganizationChartPoint
    | undefined;

  if (!active || !point) return null;

  const entries = [
    {
      key: 'completed',
      label: labels.completed,
      value: point.completedMaterialCount,
      color: 'var(--admin-success-dot)',
    },
    {
      key: 'inProgress',
      label: labels.inProgress,
      value: point.inProgressMaterialCount,
      color: 'var(--admin-amber-primary)',
    },
    {
      key: 'notInspected',
      label: labels.notInspected,
      value: point.notInspectedMaterialCount,
      color: 'var(--admin-red-primary)',
    },
  ];

  return (
    <div className="grid min-w-[12rem] gap-2 rounded-lg border border-border bg-background px-3 py-2.5 text-xs shadow-xl">
      <p className="font-medium text-foreground">{point.fullName}</p>
      <div className="grid gap-1.5">
        <div className="flex items-center justify-between gap-4 border-b border-border pb-1.5 font-medium">
          <span className="text-muted-foreground">{totalLabel}</span>
          <span className="shrink-0 font-mono tabular-nums text-foreground">
            {formatCount(point.materialCount)}
          </span>
        </div>
        {entries.map((entry) => (
          <div key={entry.key} className="flex items-center gap-2">
            <span
              aria-hidden="true"
              className="size-2.5 shrink-0 rounded-full"
              style={{ backgroundColor: entry.color }}
            />
            <span className="min-w-0 flex-1 text-muted-foreground">
              {entry.label}
            </span>
            <span className="shrink-0 font-mono font-medium tabular-nums text-foreground">
              {formatCount(entry.value)}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export interface SafetyInspectionReportOrganizationChartProps {
  data: SafetyInspectionReportOrganizationChartPoint[];
  labels: {
    total: string;
    completed: string;
    inProgress: string;
    notInspected: string;
  };
  formatCount: (value: number) => string;
  formatPercent: (value: number) => string;
  className?: string;
}

export function SafetyInspectionReportOrganizationChart({
  data,
  labels,
  formatCount,
  formatPercent,
  className,
}: SafetyInspectionReportOrganizationChartProps) {
  const chartConfig = {
    completedMaterialCount: {
      label: labels.completed,
      color: 'var(--admin-success-dot)',
    },
    inProgressMaterialCount: {
      label: labels.inProgress,
      color: 'var(--admin-amber-primary)',
    },
    notInspectedMaterialCount: {
      label: labels.notInspected,
      color: 'var(--admin-red-primary)',
    },
  } satisfies ChartConfig;
  const chartHeight = Math.max(220, data.length * 40 + 72);

  return (
    <ChartContainer
      config={chartConfig}
      className={cn('w-full aspect-auto', className)}
      style={{ height: chartHeight }}
    >
      <BarChart
        data={data}
        layout="vertical"
        stackOffset="expand"
        margin={{ top: 8, right: 48, bottom: 8, left: 8 }}
      >
        <CartesianGrid horizontal={false} />
        <XAxis
          type="number"
          domain={[0, 1]}
          ticks={[0, 0.25, 0.5, 0.75, 1]}
          tickFormatter={(value) => formatPercent(Number(value))}
          tickLine={false}
          axisLine={false}
        />
        <YAxis
          type="category"
          dataKey="name"
          interval={0}
          tickLine={false}
          axisLine={false}
          width={128}
        />
        <ChartTooltip
          content={
            <SafetyInspectionReportOrganizationTooltip
              labels={labels}
              totalLabel={labels.total}
              formatCount={formatCount}
            />
          }
        />
        <ChartLegend content={<ChartLegendContent />} />
        <Bar
          dataKey="completedMaterialCount"
          stackId="inspection-status"
          fill="var(--color-completedMaterialCount)"
          radius={[4, 0, 0, 4]}
          maxBarSize={24}
        />
        <Bar
          dataKey="inProgressMaterialCount"
          stackId="inspection-status"
          fill="var(--color-inProgressMaterialCount)"
          radius={[0, 0, 0, 0]}
          maxBarSize={24}
        />
        <Bar
          dataKey="notInspectedMaterialCount"
          stackId="inspection-status"
          fill="var(--color-notInspectedMaterialCount)"
          radius={[0, 4, 4, 0]}
          maxBarSize={24}
        >
          <LabelList
            dataKey="materialCount"
            position="right"
            fill="var(--foreground)"
            fontSize={11}
            formatter={(value) =>
              Number(value) > 0 ? formatCount(Number(value)) : ''
            }
          />
        </Bar>
      </BarChart>
    </ChartContainer>
  );
}
