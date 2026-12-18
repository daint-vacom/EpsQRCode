const spec = {
  componentName: 'SafetyInspectionSpreadsheetExportDialogShell',
  specPath:
    'src/project/material-safety-inspections/components/safety-inspection-spreadsheet-export.dialog.fixture.ts',
  title: 'Xuất phiếu kiểm định ra Excel',
  titleMessageId: 'project.materials.safetyInspection.spreadsheet.exportTitle',
  width: '2xl',
  actions: [
    {
      name: 'export',
      label: 'Xuất phiếu kiểm định',
      labelMessageId:
        'project.materials.safetyInspection.spreadsheet.exportNow',
      variant: 'primary',
      icon: 'Download',
      loadingProp: 'isExporting',
      loadingMessageId:
        'project.materials.safetyInspection.spreadsheet.exporting',
      disabledProp: 'exportDisabled',
    },
  ],
} as const;

export default spec;
