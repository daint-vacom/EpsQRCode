import type { ChartSpec } from '@/builders/chart';

const spec: ChartSpec = {
  entity: 'SafetyInspectionReportStatusChartPoint',
  modelImport: '../model/safety-inspection-report',
  componentName: 'SafetyInspectionReportStatusChart',
  chartKind: 'donut',
  nameField: 'name',
  valueField: 'value',
  series: [
    {
      key: 'value',
      label: 'Thiết bị',
      color: 'var(--admin-red-primary)',
    },
  ],
  tooltipStyle: 'compact',
  heightClassName: 'h-48 w-full aspect-auto',
  showGrid: false,
};

export default spec;
