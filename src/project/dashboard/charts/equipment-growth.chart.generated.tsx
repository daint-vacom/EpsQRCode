/**
 * Scaffolded by chart-builder from `src/project/dashboard/charts/equipment-growth.chart.fixture.ts`. Run `npm run gen:chart` — do NOT hand-write this file.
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
} from 'recharts';
import { cn } from '@/lib/utils';
import {
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipStyleProvider,
  type ChartConfig,
} from '@/components/ui/chart';
import type { EquipmentOverviewGrowthPoint } from '../model/equipment-overview-dashboard';

const chartConfig = {
  epsCount: { label: 'Đơn vị EPS', color: 'var(--admin-primary, #1677ff)' },
  warehouseCount: {
    label: 'Thiết bị kho',
    color: 'var(--admin-amber-primary, #fe9a00)',
  },
  externalCount: {
    label: 'Đơn vị ngoài',
    color: 'var(--admin-neutral-400, #a3a4b0)',
  },
  otherCount: { label: 'Khác', color: 'var(--admin-neutral-300, #c2c3ca)' },
} satisfies ChartConfig;

export interface EquipmentGrowthChartProps {
  data: EquipmentOverviewGrowthPoint[];
  totalLabel: string;
  newInPeriodLabel: string;
  className?: string;
}

interface CustomTooltipPayloadItem {
  payload?: EquipmentOverviewGrowthPoint;
}

export function EquipmentGrowthChart({
  data,
  totalLabel,
  newInPeriodLabel,
  className,
}: EquipmentGrowthChartProps) {
  const hasOther = data.some((point) => point.otherCount > 0);

  return (
    <ChartTooltipStyleProvider style="compact">
      <ChartContainer
        config={chartConfig}
        className={cn('h-72 w-full aspect-auto', className)}
      >
        <BarChart
          data={data}
          margin={{ top: 20, right: 12, bottom: 4, left: 0 }}
        >
          <CartesianGrid vertical={false} />
          <XAxis dataKey="label" tickLine={false} axisLine={false} />
          <YAxis
            tickLine={false}
            axisLine={false}
            width={40}
            allowDecimals={false}
            tickFormatter={(value) => Number(value).toLocaleString('vi-VN')}
          />
          <ChartTooltip
            cursor={{ fill: 'var(--muted)', opacity: 0.45 }}
            content={({ active, payload }) => {
              const point = (
                payload as CustomTooltipPayloadItem[] | undefined
              )?.[0]?.payload;
              if (!active || !point) return null;

              const rows = [
                {
                  key: 'eps',
                  label: chartConfig.epsCount.label,
                  color: chartConfig.epsCount.color,
                  value: point.epsCount,
                },
                {
                  key: 'warehouse',
                  label: chartConfig.warehouseCount.label,
                  color: chartConfig.warehouseCount.color,
                  value: point.warehouseCount,
                },
                {
                  key: 'external',
                  label: chartConfig.externalCount.label,
                  color: chartConfig.externalCount.color,
                  value: point.externalCount,
                },
                ...(point.otherCount > 0
                  ? [
                      {
                        key: 'other',
                        label: chartConfig.otherCount.label,
                        color: chartConfig.otherCount.color,
                        value: point.otherCount,
                      },
                    ]
                  : []),
              ];

              return (
                <div className="min-w-48 rounded-[var(--radius-admin-card)] border border-border bg-popover px-3 py-2 text-xs text-popover-foreground shadow-md">
                  <div className="mb-1.5 font-medium text-foreground">
                    {point.label}
                  </div>
                  <div className="space-y-1">
                    {rows.map((row) => (
                      <div
                        key={row.key}
                        className="flex items-center justify-between gap-4"
                      >
                        <span className="flex items-center gap-1.5 text-muted-foreground">
                          <span
                            className="size-2 shrink-0 rounded-[2px]"
                            style={{ backgroundColor: row.color }}
                          />
                          {row.label}
                        </span>
                        <span className="font-medium tabular-nums">
                          {row.value.toLocaleString('vi-VN')}
                        </span>
                      </div>
                    ))}
                  </div>
                  <div className="mt-1.5 space-y-0.5 border-t border-border/70 pt-1.5">
                    <div className="flex items-center justify-between gap-4 font-semibold">
                      <span>{totalLabel}</span>
                      <span className="tabular-nums">
                        {point.totalCount.toLocaleString('vi-VN')}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-4 text-muted-foreground">
                      <span>{newInPeriodLabel}</span>
                      <span className="font-medium text-foreground tabular-nums">
                        +{point.newTotalCount.toLocaleString('vi-VN')}
                      </span>
                    </div>
                  </div>
                </div>
              );
            }}
          />
          <ChartLegend content={<ChartLegendContent />} />
          <Bar
            dataKey="epsCount"
            stackId="equipment"
            fill="var(--color-epsCount)"
            radius={[0, 0, 0, 0]}
          />
          <Bar
            dataKey="warehouseCount"
            stackId="equipment"
            fill="var(--color-warehouseCount)"
            radius={[0, 0, 0, 0]}
          />
          <Bar
            dataKey="externalCount"
            stackId="equipment"
            fill="var(--color-externalCount)"
            radius={hasOther ? [0, 0, 0, 0] : [4, 4, 0, 0]}
          >
            {!hasOther ? (
              <LabelList
                dataKey="totalCount"
                position="top"
                formatter={(value: unknown) => {
                  const num = Number(value);
                  return num > 0 ? num.toLocaleString('vi-VN') : '';
                }}
                className="fill-foreground text-[11px] font-medium tabular-nums"
              />
            ) : null}
          </Bar>
          {hasOther ? (
            <Bar
              dataKey="otherCount"
              stackId="equipment"
              fill="var(--color-otherCount)"
              radius={[4, 4, 0, 0]}
            >
              <LabelList
                dataKey="totalCount"
                position="top"
                formatter={(value: unknown) => {
                  const num = Number(value);
                  return num > 0 ? num.toLocaleString('vi-VN') : '';
                }}
                className="fill-foreground text-[11px] font-medium tabular-nums"
              />
            </Bar>
          ) : null}
        </BarChart>
      </ChartContainer>
    </ChartTooltipStyleProvider>
  );
}
