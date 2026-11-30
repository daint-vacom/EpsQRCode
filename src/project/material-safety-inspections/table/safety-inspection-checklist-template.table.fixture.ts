import type { TableSpec } from '@/builders/table';

const spec: TableSpec = {
  entity: 'SafetyInspectionChecklistTemplateRow',
  modelImport: '../model/safety-inspection-checklist-template',
  specPath:
    'src/project/material-safety-inspections/table/safety-inspection-checklist-template.table.fixture.ts',
  columns: [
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
      size: 180,
    },
    {
      kind: 'custom',
      id: 'description',
      header: 'Mô tả',
      headerMessageId:
        'project.materials.safetyChecklistTemplates.fields.description',
      size: 360,
    },
    {
      kind: 'actions',
      header: '',
      actionPresets: ['edit', 'delete'],
      actionCount: 2,
    },
  ],
};

export default spec;
