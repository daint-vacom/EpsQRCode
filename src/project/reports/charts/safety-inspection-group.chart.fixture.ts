import type { ChartSpec } from '@/builders/chart';

const spec: ChartSpec = {
  entity: 'SafetyInspectionReportChartPoint',
  modelImport: '../model/safety-inspection-report',
  componentName: 'SafetyInspectionReportGroupChart',
  chartKind: 'bar',
  xField: 'modelName',
  yField: 'materialCount',
  series: [
    {
      key: 'materialCount',
      label: 'Số thiết bị được kiểm định',
      color: 'var(--admin-primary)',
    },
  ],
  tooltipStyle: 'compact',
  heightClassName: 'h-72 w-full aspect-auto',
  showGrid: true,
};

export default spec;
