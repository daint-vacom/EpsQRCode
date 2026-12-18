import type { TableSpec } from '@/builders/table';

const spec: TableSpec = {
  entity: 'SafetyInspectionListRow',
  modelImport: '../model/safety-inspection',
  hookName: 'useSafetyInspectionListColumns',
  specPath:
    'src/project/material-safety-inspections/table/safety-inspection-list.table.fixture.ts',
  columns: [
    {
      kind: 'text',
      id: 'code',
      field: 'code',
      header: 'Mã phiếu',
      headerMessageId: 'project.materials.safetyInspection.list.code',
      size: 175,
    },
    {
      kind: 'date',
      id: 'inspectedAt',
      field: 'inspectedAt',
      header: 'Ngày kiểm định',
      headerMessageId: 'project.materials.safetyInspection.list.inspectedAt',
      mode: 'date',
      size: 190,
    },
    {
      kind: 'custom',
      id: 'material',
      header: 'Thiết bị',
      headerMessageId: 'project.materials.safetyInspection.list.material',
      size: 310,
      headerClassName: 'min-w-[250px]',
    },
    {
      kind: 'text',
      id: 'inspectionType',
      field: 'inspectionTypeName',
      header: 'Loại kiểm định',
      headerMessageId: 'project.materials.safetyInspection.type',
      size: 200,
    },
    {
      kind: 'text',
      id: 'inspectorName',
      field: 'inspectorName',
      header: 'Người thực hiện',
      headerMessageId: 'project.materials.safetyInspection.list.inspector',
      sizePreset: 'medium',
    },
    {
      kind: 'custom',
      id: 'result',
      header: 'Kết quả',
      headerMessageId: 'project.materials.safetyInspection.list.result',
      sizePreset: 'short',
    },
    {
      kind: 'actions',
      header: '',
      actionPresets: ['view'],
      actionCount: 1,
    },
  ],
};

export default spec;
