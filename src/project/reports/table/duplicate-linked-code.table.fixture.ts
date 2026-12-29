import type { TableSpec } from '@/builders/table';

const spec: TableSpec = {
  entity: 'DuplicateLinkedCodeGroup',
  modelImport: '../model/duplicate-linked-codes-report',
  specPath: 'src/project/reports/table/duplicate-linked-code.table.fixture.ts',
  columns: [
    {
      kind: 'custom',
      id: 'displayValue',
      header: 'Giá trị mã trùng',
      headerMessageId: 'reports.duplicateLinkedCodes.columns.value',
      size: 200,
    },
    {
      kind: 'number',
      id: 'occurrenceCount',
      header: 'Lượt trùng',
      headerMessageId: 'reports.duplicateLinkedCodes.columns.occurrenceCount',
      field: 'occurrenceCount',
      size: 110,
    },
    {
      kind: 'custom',
      id: 'conflictTypes',
      header: 'Phân loại trùng',
      headerMessageId: 'reports.duplicateLinkedCodes.columns.conflictTypes',
      size: 220,
    },
    {
      kind: 'custom',
      id: 'labels',
      header: 'Loại mã liên quan',
      headerMessageId: 'reports.duplicateLinkedCodes.columns.labels',
      size: 200,
    },
    {
      kind: 'custom',
      id: 'affectedRecords',
      header: 'Bản ghi bị ảnh hưởng',
      headerMessageId: 'reports.duplicateLinkedCodes.columns.affectedRecords',
      size: 420,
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
