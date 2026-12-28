const spec = {
  entity: 'EquipmentOverviewOrganizationItem',
  modelImport: '../model/equipment-overview-dashboard',
  componentName: 'EquipmentOrganizationChart',
  chartKind: 'bar',
  xField: 'shortName',
  series: [
    {
      key: 'goodCount',
      label: 'Tình trạng tốt',
      color: 'var(--admin-primary, #1677ff)',
      stackId: 'units',
    },
    {
      key: 'damagedCount',
      label: 'Hư hỏng',
      color: 'var(--admin-danger-text, #c62828)',
      stackId: 'units',
    },
  ],
  includeLegend: true,
  tooltipStyle: 'compact',
  heightClassName: 'h-72 w-full aspect-auto',
  showGrid: true,
};

export default spec;
