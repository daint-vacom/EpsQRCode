/**
 * Scaffolded by chart-builder from `src/project/dashboard/charts/accounting-organization-assets.chart.fixture.ts`. Run `npm run gen:chart` — do NOT hand-write this file.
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
  ChartTooltipContent,
  ChartTooltipStyleProvider,
  type ChartConfig,
} from '@/components/ui/chart';
import {
  formatCompactVnd,
  type AccountingDashboardOrganizationItem,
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
    label: 'Nguyên giá (VNĐ)',
    color: 'var(--admin-primary, #1677ff)',
  },
} satisfies ChartConfig;

export interface AccountingOrganizationAssetsChartProps {
  data: AccountingDashboardOrganizationItem[];
  metricMode: 'value' | 'count';
  height?: number;
  className?: string;
}

export function AccountingOrganizationAssetsChart({
  data,
  metricMode,
  height,
  className,
}: AccountingOrganizationAssetsChartProps) {
  const computedHeight = height ?? Math.max(220, data.length * 36 + 32);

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
          margin={{
            top: 4,
            right: metricMode === 'value' ? 76 : 24,
            bottom: 4,
            left: 0,
          }}
          barCategoryGap={8}
        >
          <CartesianGrid horizontal={false} />
          <XAxis
            type="number"
            tickLine={false}
            axisLine={false}
            allowDecimals={false}
            tickFormatter={(value) =>
              metricMode === 'value'
                ? formatCompactVnd(Number(value))
                : Number(value).toLocaleString('vi-VN')
            }
          />
          <YAxis
            type="category"
            dataKey="shortName"
            tickLine={false}
            axisLine={false}
            width={116}
          />
          <ChartTooltip content={<ChartTooltipContent />} />
          {metricMode === 'count' ? (
            <>
              <ChartLegend content={<ChartLegendContent />} />
              <Bar
                dataKey="fixedAssetCount"
                stackId="assets"
                fill="var(--color-fixedAssetCount)"
                radius={[0, 0, 0, 0]}
                maxBarSize={20}
              />
              <Bar
                dataKey="toolEquipmentCount"
                stackId="assets"
                fill="var(--color-toolEquipmentCount)"
                radius={[0, 0, 0, 0]}
                maxBarSize={20}
              />
              <Bar
                dataKey="unassignedCount"
                stackId="assets"
                fill="var(--color-unassignedCount)"
                radius={[0, 4, 4, 0]}
                maxBarSize={20}
              />
            </>
          ) : (
            <Bar
              dataKey="totalValue"
              fill="var(--color-totalValue)"
              radius={[0, 4, 4, 0]}
              maxBarSize={20}
            >
              <LabelList
                dataKey="totalValue"
                position="right"
                fill="var(--foreground)"
                fontSize={11}
                formatter={(value) => formatCompactVnd(Number(value))}
              />
            </Bar>
          )}
        </BarChart>
      </ChartContainer>
    </ChartTooltipStyleProvider>
  );
}
