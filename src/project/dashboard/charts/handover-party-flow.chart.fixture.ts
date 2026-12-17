const spec = {
  entity: 'HandoverDashboardPartyFlowPoint',
  modelImport: '../model/handover-dashboard',
  componentName: 'HandoverPartyFlowChart',
  chartKind: 'bar',
  xField: 'partyShortName',
  series: [
    {
      key: 'sentItemCount',
      label: 'Thiết bị giao đi',
      color: 'var(--admin-primary, #1677ff)',
    },
    {
      key: 'receivedItemCount',
      label: 'Thiết bị nhận về',
      color: 'var(--admin-success-text, #388e2f)',
    },
  ],
  includeLegend: true,
  tooltipStyle: 'compact',
  heightClassName: 'h-64 w-full aspect-auto',
  showGrid: true,
};

export default spec;
