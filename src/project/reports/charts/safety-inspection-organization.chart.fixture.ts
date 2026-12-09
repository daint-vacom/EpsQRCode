import type { ChartSpec } from '@/builders/chart';

const spec: ChartSpec = {
  entity: 'SafetyInspectionReportOrganizationChartPoint',
  modelImport: '../model/safety-inspection-report',
  componentName: 'SafetyInspectionReportOrganizationChart',
  chartKind: 'bar',
  xField: 'name',
  yField: 'completedMaterialCount',
  series: [
    {
      key: 'completedMaterialCount',
      label: 'Đã kiểm định',
      color: 'var(--admin-success-dot)',
      stackId: 'inspection-status',
    },
    {
      key: 'inProgressMaterialCount',
      label: 'Đang kiểm định',
      color: 'var(--admin-amber-primary)',
      stackId: 'inspection-status',
    },
    {
      key: 'notInspectedMaterialCount',
      label: 'Chưa kiểm định',
      color: 'var(--admin-red-primary)',
      stackId: 'inspection-status',
    },
  ],
  includeLegend: false,
  tooltipStyle: 'compact',
  heightClassName: 'h-72 w-full aspect-auto',
  showGrid: true,
};

export default spec;
