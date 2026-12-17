const spec = {
  entity: 'AccountingDashboardCapitalSourceChartPoint',
  modelImport: '../model/accounting-dashboard',
  componentName: 'AccountingCapitalSourcesChart',
  chartKind: 'donut',
  nameField: 'name',
  valueField: 'value',
  series: [
    {
      key: 'value',
      label: 'Nguồn vốn',
      color: 'var(--admin-primary, #1677ff)',
    },
  ],
  tooltipStyle: 'compact',
  heightClassName: 'h-48 w-full aspect-auto',
  showGrid: false,
};

export default spec;
