const spec = {
  entity: 'AccountingDashboardAgeBucketChartPoint',
  modelImport: '../model/accounting-dashboard',
  componentName: 'AccountingAgeBucketsChart',
  chartKind: 'bar',
  xField: 'label',
  series: [
    {
      key: 'value',
      label: 'Giá trị tài sản',
      color: 'var(--admin-primary, #1677ff)',
    },
  ],
  tooltipStyle: 'compact',
  heightClassName: 'h-64 w-full aspect-auto',
  showGrid: true,
};

export default spec;
