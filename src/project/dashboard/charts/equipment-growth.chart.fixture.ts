const spec = {
  entity: 'EquipmentOverviewGrowthPoint',
  modelImport: '../model/equipment-overview-dashboard',
  componentName: 'EquipmentGrowthChart',
  chartKind: 'bar',
  xField: 'label',
  series: [
    {
      key: 'epsCount',
      label: 'Đơn vị EPS',
      color: 'var(--admin-primary, #1677ff)',
      stackId: 'equipment',
    },
    {
      key: 'warehouseCount',
      label: 'Thiết bị kho',
      color: 'var(--admin-amber-primary, #fe9a00)',
      stackId: 'equipment',
    },
    {
      key: 'externalCount',
      label: 'Đơn vị ngoài',
      color: 'var(--admin-neutral-400, #a3a4b0)',
      stackId: 'equipment',
    },
    {
      key: 'otherCount',
      label: 'Khác',
      color: 'var(--admin-neutral-300, #c2c3ca)',
      stackId: 'equipment',
    },
  ],
  includeLegend: true,
  tooltipStyle: 'compact',
  heightClassName: 'h-72 w-full aspect-auto',
  showGrid: true,
};

export default spec;
