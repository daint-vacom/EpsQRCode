const spec = {
  entity: 'AccountingDashboardOrganizationItem',
  modelImport: '../model/accounting-dashboard',
  componentName: 'AccountingOrganizationAssetsChart',
  chartKind: 'bar',
  xField: 'shortName',
  series: [
    {
      key: 'fixedAssetCount',
      label: 'TSCĐ',
      color: 'var(--admin-primary, #1677ff)',
      stackId: 'assets',
    },
    {
      key: 'toolEquipmentCount',
      label: 'CCDC',
      color: 'var(--admin-success-text, #388e2f)',
      stackId: 'assets',
    },
    {
      key: 'unassignedCount',
      label: 'Chưa phân loại',
      color: 'var(--admin-neutral-300, #c2c3ca)',
      stackId: 'assets',
    },
  ],
  includeLegend: true,
  tooltipStyle: 'compact',
  heightClassName: 'h-64 w-full aspect-auto',
  showGrid: true,
};

export default spec;
