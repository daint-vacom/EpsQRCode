import type { TableSpec } from '@/builders/table';

const spec: TableSpec = {
  entity: 'MaterialSafetyInspectionQueueRow',
  modelImport: '../model/safety-inspection',
  hookName: 'useMaterialSafetyInspectionQueueColumns',
  specPath:
    'src/project/material-safety-inspections/table/safety-inspection-queue.table.fixture.ts',
  columns: [
    {
      kind: 'custom',
      id: 'status',
      header: 'Trạng thái',
      headerMessageId: 'project.materials.safetyInspection.queue.status',
      size: 165,
    },
    {
      kind: 'custom',
      id: 'qrCode',
      header: 'Mã QR',
      headerMessageId: 'project.materials.fields.qrCode',
      size: 90,
    },
    {
      kind: 'custom',
      id: 'identity',
      header: 'Thiết bị',
      headerMessageId: 'project.materials.fields.identity',
      size: 320,
      headerClassName: 'min-w-[260px]',
    },
    {
      kind: 'text',
      id: 'inspectionType',
      field: 'typeName',
      header: 'Loại kiểm định',
      headerMessageId: 'project.materials.safetyInspection.type',
      size: 200,
    },
    {
      kind: 'date',
      id: 'lastInspection',
      field: 'lastInspectedAt',
      header: 'Kiểm định lần cuối',
      headerMessageId:
        'project.materials.safetyInspection.queue.lastInspection',
      mode: 'date',
      size: 170,
    },
    {
      kind: 'custom',
      id: 'nextDue',
      header: 'Hạn kiểm định kế tiếp',
      headerMessageId: 'project.materials.safetyInspection.queue.nextDue',
      size: 190,
    },
    {
      kind: 'custom',
      id: 'startInspection',
      // The custom-column spec requires a non-empty header; whitespace keeps this header visually blank.
      header: ' ',
      size: 48,
      cellClassName: 'text-right',
    },
  ],
};

export default spec;
