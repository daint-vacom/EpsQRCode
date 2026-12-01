/**
 * Scaffolded by chart-builder from `src/project/reports/charts/safety-inspection-group.chart.fixture.ts`. Run `npm run gen:chart` — do NOT hand-write this file.
 * You own this file now — wire data and callbacks to screen logic or override the presentation.
 * To change chart kind, series, or config, edit the spec and re-gen to a scratch path first.
 */
import { useLayoutEffect, useMemo, useRef, useState } from 'react';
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
import type {
  SafetyInspectionReportChartPoint,
  SafetyInspectionReportChartUnit,
} from '../model/safety-inspection-report';

const AXIS_TICK_FONT_SIZE = 11;
const AXIS_TICK_MARGIN = 10;
const AXIS_TICK_FIRST_LINE_OFFSET = 12;
const AXIS_TICK_CODE_NAME_GAP = 17;
const AXIS_TICK_LINE_HEIGHT = 13;
const CHART_MARGIN = { top: 24, right: 12, bottom: 8, left: 0 };
const Y_AXIS_WIDTH = 42;

function getModelChartColor(colorIndex: number) {
  const hue = (217.5 + colorIndex * 137.508) % 360;
  return `hsl(${hue} 72% 48%)`;
}

interface SafetyInspectionReportAxisTickProps {
  payload?: { value?: string };
  viewBox?: { width?: number };
  visibleTicksCount?: number;
  width?: number;
  x?: number;
  y?: number;
}

function wrapAxisLabel(value: string, maxCharacters: number) {
  const lines: string[] = [];
  let line = '';

  for (const word of value.split(/\s+/)) {
    if (!word) continue;

    if (line && line.length + word.length + 1 > maxCharacters) {
      lines.push(line);
      line = '';
    }

    if (word.length > maxCharacters) {
      if (line) lines.push(line);
      for (let index = 0; index < word.length; index += maxCharacters) {
        const chunk = word.slice(index, index + maxCharacters);
        if (index + maxCharacters < word.length) lines.push(chunk);
        else line = chunk;
      }
    } else {
      line = line ? `${line} ${word}` : word;
    }
  }

  if (line) lines.push(line);
  return lines;
}

function getMaxAxisLabelCharacters(categoryWidth: number) {
  return Math.max(12, Math.min(28, Math.floor((categoryWidth - 16) / 6)));
}

function getAxisLabelLines(value: string, categoryWidth: number) {
  const separatorIndex = value.indexOf(' · ');
  const modelCode = separatorIndex >= 0 ? value.slice(0, separatorIndex) : '';
  const modelName =
    separatorIndex >= 0 ? value.slice(separatorIndex + 3) : value;

  return [
    ...(modelCode ? [modelCode] : []),
    ...wrapAxisLabel(modelName, getMaxAxisLabelCharacters(categoryWidth)),
  ];
}

function getAxisHeight(lineCount: number) {
  if (lineCount === 0) return 0;

  const additionalLineHeight =
    lineCount > 1
      ? AXIS_TICK_CODE_NAME_GAP + (lineCount - 2) * AXIS_TICK_LINE_HEIGHT
      : 0;

  return Math.ceil(
    AXIS_TICK_FIRST_LINE_OFFSET +
      additionalLineHeight +
      AXIS_TICK_FONT_SIZE +
      4,
  );
}

function SafetyInspectionReportAxisTick({
  payload,
  viewBox,
  visibleTicksCount = 1,
  width = 0,
  x = 0,
  y = 0,
}: SafetyInspectionReportAxisTickProps) {
  const value = String(payload?.value ?? '');
  const categoryWidth =
    (viewBox?.width ?? width) / Math.max(visibleTicksCount, 1);
  const separatorIndex = value.indexOf(' · ');
  const modelCode = separatorIndex >= 0 ? value.slice(0, separatorIndex) : '';
  const lines = getAxisLabelLines(value, categoryWidth);

  return (
    <g transform={`translate(${x},${y})`}>
      <text
        x={0}
        y={0}
        dy={12}
        fontSize={AXIS_TICK_FONT_SIZE}
        textAnchor="middle"
      >
        {lines.map((line, index) => (
          <tspan
            key={`${index}-${line}`}
            x={0}
            dy={
              index === 0
                ? 0
                : index === 1 && modelCode
                  ? AXIS_TICK_CODE_NAME_GAP
                  : AXIS_TICK_LINE_HEIGHT
            }
            fill={
              index === 0 && modelCode ? 'var(--muted-foreground)' : undefined
            }
          >
            {line}
          </tspan>
        ))}
      </text>
    </g>
  );
}

interface SafetyInspectionReportBarLabelProps {
  value?: number | string;
  width?: number;
  x?: number;
  y?: number;
}

function SafetyInspectionReportBarLabel({
  value,
  width = 0,
  x = 0,
  y = 0,
}: SafetyInspectionReportBarLabelProps) {
  const count = Number(value);
  if (!Number.isFinite(count) || count <= 0) return null;

  return (
    <text
      x={x + width / 2}
      y={y - 6}
      fill="var(--foreground)"
      fontSize={12}
      textAnchor="middle"
    >
      {count}
    </text>
  );
}

export interface SafetyInspectionReportGroupChartProps {
  data: SafetyInspectionReportChartPoint[];
  units: SafetyInspectionReportChartUnit[];
  countLabel: string;
  className?: string;
}

export function SafetyInspectionReportGroupChart({
  data,
  units,
  countLabel,
  className,
}: SafetyInspectionReportGroupChartProps) {
  const chartWidthRef = useRef<HTMLDivElement>(null);
  const [chartWidth, setChartWidth] = useState(0);
  const chartConfig = useMemo(
    () =>
      ({
        materialCount: {
          label: countLabel,
          color: 'var(--admin-primary)',
        },
      }) satisfies ChartConfig,
    [countLabel],
  );
  const xAxisHeight = useMemo(() => {
    if (!data.length) return 0;

    const plotWidth = Math.max(
      1,
      chartWidth - CHART_MARGIN.left - CHART_MARGIN.right - Y_AXIS_WIDTH,
    );
    const categoryWidth = plotWidth / data.length;
    const maxLineCount = data.reduce(
      (max, point) =>
        Math.max(max, getAxisLabelLines(point.modelName, categoryWidth).length),
      0,
    );

    return getAxisHeight(maxLineCount);
  }, [chartWidth, data]);

  useLayoutEffect(() => {
    const container = chartWidthRef.current;
    if (!container) return;

    const updateWidth = (width: number) => {
      const nextWidth = Math.round(width);
      if (nextWidth > 0) {
        setChartWidth((currentWidth) =>
          currentWidth === nextWidth ? currentWidth : nextWidth,
        );
      }
    };

    updateWidth(container.getBoundingClientRect().width);
    if (typeof ResizeObserver === 'undefined') return;

    const observer = new ResizeObserver(([entry]) => {
      if (entry) updateWidth(entry.contentRect.width);
    });
    observer.observe(container);

    return () => observer.disconnect();
  }, []);

  return (
    <ChartTooltipStyleProvider style="compact">
      <div ref={chartWidthRef} className="w-full min-w-0">
        <ChartContainer
          config={chartConfig}
          className={cn('h-80 w-full aspect-auto', className)}
        >
          <BarChart data={data} margin={CHART_MARGIN}>
            <CartesianGrid vertical={false} />
            <XAxis
              dataKey="modelName"
              type="category"
              interval={0}
              height={xAxisHeight}
              tick={<SafetyInspectionReportAxisTick />}
              tickMargin={AXIS_TICK_MARGIN}
              tickLine={false}
              axisLine={false}
            />
            <YAxis
              type="number"
              allowDecimals={false}
              tickLine={false}
              axisLine={false}
              width={Y_AXIS_WIDTH}
            />
            <ChartTooltip
              content={
                <ChartTooltipContent
                  formatter={(value, _name, item) => {
                    const point =
                      item.payload as SafetyInspectionReportChartPoint;

                    return (
                      <div className="grid max-h-56 max-w-80 gap-1.5 overflow-y-auto">
                        <div className="flex justify-between gap-4">
                          <span className="text-muted-foreground">
                            {countLabel}
                          </span>
                          <span className="font-mono font-medium tabular-nums text-foreground">
                            {Number(value).toLocaleString()}
                          </span>
                        </div>
                        {units.map((unit) => (
                          <div
                            key={unit.unitId}
                            className="flex justify-between gap-4"
                          >
                            <span className="min-w-0 whitespace-normal break-words text-muted-foreground">
                              {unit.unitName}
                            </span>
                            <span className="shrink-0 font-mono tabular-nums text-foreground">
                              {(
                                point.unitCounts[unit.seriesKey] ?? 0
                              ).toLocaleString()}
                            </span>
                          </div>
                        ))}
                      </div>
                    );
                  }}
                />
              }
            />
            <Bar
              dataKey="materialCount"
              fill="var(--color-materialCount)"
              maxBarSize={180}
              radius={[4, 4, 0, 0]}
            >
              <LabelList
                dataKey="materialCount"
                position="top"
                content={<SafetyInspectionReportBarLabel />}
              />
              {data.map((point) => (
                <Cell
                  key={point.modelId}
                  fill={getModelChartColor(point.colorIndex)}
                />
              ))}
            </Bar>
          </BarChart>
        </ChartContainer>
      </div>
    </ChartTooltipStyleProvider>
  );
}
