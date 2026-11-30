import type { TableSpec } from '@/builders/table';

const spec: TableSpec = {
  entity: 'SafetyInspectionChecklistTemplateSelectionRow',
  modelImport: '../model/safety-inspection-checklist-template',
  specPath:
    'src/project/material-safety-inspections/table/safety-inspection-checklist-template-selection.table.fixture.ts',
  columns: [
    { kind: 'select' },
    {
      kind: 'text',
      id: 'name',
      field: 'name',
      header: 'Tên mẫu',
      headerMessageId: 'project.materials.safetyChecklistTemplates.fields.name',
      size: 300,
    },
    {
      kind: 'custom',
      id: 'contents',
      header: 'Nội dung',
      headerMessageId:
        'project.materials.safetyChecklistTemplates.fields.contents',
      size: 220,
    },
    {
      kind: 'custom',
      id: 'description',
      header: 'Mô tả',
      headerMessageId:
        'project.materials.safetyChecklistTemplates.fields.description',
      size: 360,
    },
  ],
};

export default spec;
