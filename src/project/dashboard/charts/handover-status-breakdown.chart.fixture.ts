const spec = {
  entity: 'HandoverDashboardStatusPoint',
  modelImport: '../model/handover-dashboard',
  componentName: 'HandoverStatusBreakdownChart',
  chartKind: 'donut',
  nameField: 'name',
  valueField: 'value',
  series: [
    {
      key: 'value',
      label: 'Phiếu bàn giao',
      color: 'var(--admin-primary, #1677ff)',
    },
  ],
  tooltipStyle: 'compact',
  heightClassName: 'h-48 w-full aspect-auto',
  showGrid: false,
};

export default spec;
