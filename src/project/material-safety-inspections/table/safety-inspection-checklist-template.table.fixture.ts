import type { TableSpec } from '@/builders/table';

const spec: TableSpec = {
  entity: 'SafetyInspectionChecklistTemplateRow',
  modelImport: '../model/safety-inspection-checklist-template',
  specPath:
    'src/project/material-safety-inspections/table/safety-inspection-checklist-template.table.fixture.ts',
  columns: [
    {
      kind: 'custom',
      id: 'inspectionType',
      header: 'Loại kiểm định',
      headerMessageId:
        'project.materials.safetyInspectionTemplates.fields.type',
      size: 220,
    },
    {
      kind: 'custom',
      id: 'name',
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
      size: 150,
    },
    {
      kind: 'custom',
      id: 'contents',
      header: 'Nội dung',
      headerMessageId:
        'project.materials.safetyInspectionTemplates.fields.contents',
      size: 180,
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
