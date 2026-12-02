import type { TableSpec } from '@/builders/table';

const spec: TableSpec = {
  entity: 'SafetyInspectionChecklistTemplateSelectionRow',
  modelImport: '../model/safety-inspection-checklist-template',
  specPath:
    'src/project/material-safety-inspections/table/safety-inspection-checklist-template-selection.table.fixture.ts',
  columns: [
    { kind: 'select' },
    {
      kind: 'custom',
      id: 'inspectionType',
      header: 'Loại kiểm định',
      headerMessageId:
        'project.materials.safetyInspectionTemplates.fields.type',
      size: 280,
    },
    {
      kind: 'text',
      id: 'name',
      field: 'name',
      header: 'Mẫu kiểm định',
      headerMessageId:
        'project.materials.safetyInspectionTemplates.fields.name',
      size: 280,
    },
    {
      kind: 'custom',
      id: 'interval',
      header: 'Thời hạn',
      headerMessageId:
        'project.materials.safetyInspectionTemplates.fields.interval',
      size: 140,
    },
    {
      kind: 'custom',
      id: 'contents',
      header: 'Nội dung',
      headerMessageId:
        'project.materials.safetyInspectionTemplates.fields.contents',
      size: 220,
    },
  ],
};

export default spec;
