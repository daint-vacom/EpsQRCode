import type { TableSpec } from '@/builders/table';

const spec: TableSpec = {
  entity: 'SafetyInspectionImportPreviewRow',
  modelImport: '../spreadsheet/safety-inspection-spreadsheet-import',
  specPath:
    'src/project/material-safety-inspections/table/safety-inspection-spreadsheet-import-preview.table.fixture.ts',
  columns: [
    { kind: 'select' },
    {
      kind: 'custom',
      id: 'status',
      header: 'Kiểm tra',
      headerMessageId:
        'project.materials.safetyInspection.spreadsheet.previewStatus',
      size: 220,
      pin: 'left',
    },
    {
      kind: 'custom',
      id: 'source',
      header: 'Tệp / Sheet',
      headerMessageId:
        'project.materials.safetyInspection.spreadsheet.previewFile',
      size: 190,
    },
    {
      kind: 'custom',
      id: 'material',
      header: 'Thiết bị',
      headerMessageId:
        'project.materials.safetyInspection.spreadsheet.previewMaterial',
      size: 260,
    },
    {
      kind: 'text',
      id: 'inspectionTypeName',
      field: 'inspectionTypeName',
      header: 'Loại kiểm định',
      headerMessageId:
        'project.materials.safetyInspection.spreadsheet.previewType',
      size: 180,
    },
    {
      kind: 'date',
      id: 'inspectedAt',
      field: 'inspectedAt',
      header: 'Ngày kiểm tra',
      headerMessageId:
        'project.materials.safetyInspection.spreadsheet.previewDate',
      mode: 'date',
      size: 140,
    },
    {
      kind: 'text',
      id: 'inspectorName',
      field: 'inspectorName',
      header: 'Người kiểm tra',
      headerMessageId:
        'project.materials.safetyInspection.spreadsheet.previewInspector',
      size: 180,
    },
    {
      kind: 'custom',
      id: 'checklistProgress',
      header: 'Checklist',
      headerMessageId:
        'project.materials.safetyInspection.spreadsheet.previewChecklist',
      size: 130,
    },
    {
      kind: 'custom',
      id: 'overallResult',
      header: 'Kết luận',
      headerMessageId:
        'project.materials.safetyInspection.spreadsheet.previewResult',
      size: 140,
    },
  ],
};

export default spec;
