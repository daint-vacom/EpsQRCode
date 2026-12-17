const spec = {
  entity: 'AccountingDashboardMonthlyReceiptPoint',
  modelImport: '../model/accounting-dashboard',
  componentName: 'AccountingMonthlyReceiptsChart',
  chartKind: 'composed',
  xField: 'label',
  series: [
    {
      key: 'fixedAssetCount',
      label: 'TSCĐ',
      color: 'var(--admin-primary, #1677ff)',
      role: 'bar',
      stackId: 'receipts',
    },
    {
      key: 'toolEquipmentCount',
      label: 'CCDC',
      color: 'var(--admin-success-text, #388e2f)',
      role: 'bar',
      stackId: 'receipts',
    },
    {
      key: 'unassignedCount',
      label: 'Chưa phân loại',
      color: 'var(--admin-neutral-300, #c2c3ca)',
      role: 'bar',
      stackId: 'receipts',
    },
    {
      key: 'totalValue',
      label: 'Giá trị nhập (VNĐ)',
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
