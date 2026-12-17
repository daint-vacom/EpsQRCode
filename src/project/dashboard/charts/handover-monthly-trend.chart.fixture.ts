const spec = {
  entity: 'HandoverDashboardMonthlyPoint',
  modelImport: '../model/handover-dashboard',
  componentName: 'HandoverMonthlyTrendChart',
  chartKind: 'composed',
  xField: 'label',
  series: [
    {
      key: 'transferCount',
      label: 'Bàn giao',
      color: 'var(--admin-primary, #1677ff)',
      role: 'bar',
      stackId: 'handovers',
    },
    {
      key: 'loanCount',
      label: 'Cho mượn',
      color: 'var(--admin-violet-primary, #7f22fe)',
      role: 'bar',
      stackId: 'handovers',
    },
    {
      key: 'returnCount',
      label: 'Thu hồi',
      color: 'var(--admin-success-text, #388e2f)',
      role: 'bar',
      stackId: 'handovers',
    },
    {
      key: 'totalItems',
      label: 'Thiết bị luân chuyển',
      color: 'var(--admin-amber-primary, #fe9a00)',
      role: 'line',
    },
  ],
  includeLegend: true,
  tooltipStyle: 'compact',
  heightClassName: 'h-64 w-full aspect-auto',
  showGrid: true,
};

export default spec;
