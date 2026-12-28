/**
 * Scaffolded by chart-builder from `src/project/dashboard/charts/equipment-organization.chart.fixture.ts`. Run `npm run gen:chart` — do NOT hand-write this file.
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
  ChartTooltipStyleProvider,
  type ChartConfig,
} from '@/components/ui/chart';
import type { EquipmentOverviewOrganizationItem } from '../model/equipment-overview-dashboard';

const chartConfig = {
  goodCount: {
    label: 'Tình trạng tốt',
    color: 'var(--admin-primary, #1677ff)',
  },
  damagedCount: {
    label: 'Hư hỏng',
    color: 'var(--admin-danger-text, #c62828)',
  },
} satisfies ChartConfig;

function resolveOrgBarColor(
  kind: EquipmentOverviewOrganizationItem['orgKind'],
) {
  switch (kind) {
    case 'warehouse':
      return 'var(--admin-amber-primary, #fe9a00)';
    case 'external':
      return 'var(--admin-neutral-400, #a3a4b0)';
    case 'other':
      return 'var(--admin-neutral-300, #c2c3ca)';
    default:
      return 'var(--admin-primary, #1677ff)';
  }
}

export interface EquipmentOrganizationChartProps {
  data: EquipmentOverviewOrganizationItem[];
  onItemClick?: (item: EquipmentOverviewOrganizationItem) => void;
  height?: number;
  className?: string;
}

interface CustomTooltipPayloadItem {
  payload?: EquipmentOverviewOrganizationItem;
}

export function EquipmentOrganizationChart({
  data,
  onItemClick,
  height,
  className,
}: EquipmentOrganizationChartProps) {
  const computedHeight = height ?? Math.max(240, data.length * 36 + 32);

  return (
    <div className="space-y-2">
      <ChartTooltipStyleProvider style="compact">
        <ChartContainer
          config={chartConfig}
          className={cn('w-full aspect-auto', className)}
          style={{ height: computedHeight }}
        >
          <BarChart
            data={data}
            layout="vertical"
            margin={{ top: 4, right: 44, bottom: 4, left: 4 }}
            barCategoryGap={8}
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
              dataKey="shortName"
              tickLine={false}
              axisLine={false}
              width={126}
            />
            <ChartTooltip
              cursor={{ fill: 'var(--muted)', opacity: 0.45 }}
              content={({ active, payload }) => {
                const item = (
                  payload as CustomTooltipPayloadItem[] | undefined
                )?.[0]?.payload;
                if (!active || !item) return null;

                return (
                  <div className="min-w-48 rounded-[var(--radius-admin-card)] border border-border bg-popover px-3 py-2 text-xs text-popover-foreground shadow-md">
                    <div className="mb-1.5 font-medium text-foreground">
                      {item.name}
                    </div>
                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-4">
                        <span className="text-muted-foreground">
                          Tổng thiết bị
                        </span>
                        <span className="font-semibold tabular-nums">
                          {item.totalCount.toLocaleString('vi-VN')}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-4">
                        <span className="text-muted-foreground">Tốt</span>
                        <span className="tabular-nums">
                          {item.goodCount.toLocaleString('vi-VN')}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-4">
                        <span className="text-muted-foreground">Đang mượn</span>
                        <span className="tabular-nums">
                          {item.loanedCount.toLocaleString('vi-VN')}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-4">
                        <span className="text-muted-foreground">Hư hỏng</span>
                        <span className="font-medium text-destructive tabular-nums">
                          {item.damagedCount.toLocaleString('vi-VN')}
                        </span>
                      </div>
                      {item.orgKind !== 'warehouse' ? (
                        <div className="flex items-center justify-between gap-4 border-t border-border/70 pt-1">
                          <span className="text-muted-foreground">
                            Tới hạn kiểm định
                          </span>
                          <span className="font-medium tabular-nums">
                            {item.dueInspectionCount.toLocaleString('vi-VN')}
                          </span>
                        </div>
                      ) : null}
                    </div>
                  </div>
                );
              }}
            />
            <Bar
              dataKey="goodCount"
              stackId="units"
              className={onItemClick ? 'cursor-pointer' : undefined}
              onClick={(entry) => {
                const payload = (
                  entry as { payload?: EquipmentOverviewOrganizationItem }
                )?.payload;
                if (payload && onItemClick) onItemClick(payload);
              }}
            >
              {data.map((item) => (
                <Cell
                  key={item.orgKey}
                  fill={resolveOrgBarColor(item.orgKind)}
                />
              ))}
            </Bar>
            <Bar
              dataKey="damagedCount"
              stackId="units"
              fill="var(--color-damagedCount)"
              radius={[0, 4, 4, 0]}
              className={onItemClick ? 'cursor-pointer' : undefined}
              onClick={(entry) => {
                const payload = (
                  entry as { payload?: EquipmentOverviewOrganizationItem }
                )?.payload;
                if (payload && onItemClick) onItemClick(payload);
              }}
            >
              <LabelList
                dataKey="totalCount"
                position="right"
                formatter={(value: unknown) =>
                  Number(value).toLocaleString('vi-VN')
                }
                className="fill-foreground text-[11px] font-medium tabular-nums"
              />
            </Bar>
          </BarChart>
        </ChartContainer>
      </ChartTooltipStyleProvider>

      <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          <span
            className="size-2 shrink-0 rounded-[2px]"
            style={{ backgroundColor: 'var(--admin-primary, #1677ff)' }}
          />
          Đơn vị EPS
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span
            className="size-2 shrink-0 rounded-[2px]"
            style={{ backgroundColor: 'var(--admin-amber-primary, #fe9a00)' }}
          />
          Thiết bị kho
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span
            className="size-2 shrink-0 rounded-[2px]"
            style={{ backgroundColor: 'var(--admin-neutral-400, #a3a4b0)' }}
          />
          Đơn vị ngoài
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span
            className="size-2 shrink-0 rounded-[2px]"
            style={{ backgroundColor: 'var(--admin-danger-text, #c62828)' }}
          />
          Hư hỏng
        </span>
      </div>
    </div>
  );
}
