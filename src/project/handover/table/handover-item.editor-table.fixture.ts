import type { EditorTableSpec } from '@/builders/editor-table';

const spec: EditorTableSpec = {
  entity: 'HandoverItemInput',
  componentName: 'HandoverItemsEditorTable',
  modelImport: '../model/handover',
  valuesType: 'HandoverFormValues',
  valuesImport: '../model/handover-form-schema',
  arrayName: 'items',
  specPath: 'src/project/handover/table/handover-item.editor-table.fixture.ts',
  tableMinWidthClass: 'min-w-[920px]',
  viewport: { mode: 'natural' },
  pagination: { pageSize: 10, sizes: [10, 25, 50] },
  toolbar: {
    title: 'Thiết bị bàn giao',
    addLabel: 'Thêm thiết bị',
  },
  actions: {
    enabled: true,
    header: '',
    widthClass: 'w-12',
    duplicate: false,
    insert: false,
    delete: true,
  },
  columns: [
    { kind: 'index', header: 'STT', widthClass: 'w-14' },
    {
      kind: 'custom',
      id: 'material',
      header: 'Thiết bị',
      widthClass: 'min-w-64',
    },
    {
      kind: 'custom',
      id: 'quantity',
      header: 'Số lượng',
      widthClass: 'w-24',
    },
    {
      kind: 'custom',
      id: 'condition',
      header: 'Tình trạng',
      widthClass: 'w-32',
    },
    {
      kind: 'custom',
      id: 'note',
      header: 'Ghi chú',
      widthClass: 'min-w-72',
    },
  ],
};

export default spec;
