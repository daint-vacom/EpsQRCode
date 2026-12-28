import type { ColumnFilterSpec } from '@/builders/column-filter';

const spec: ColumnFilterSpec = {
  componentName: 'MaterialReceipt',
  specPath:
    'src/project/receipts/table/material-receipt-column-filters.fixture.ts',
  fields: [
    {
      type: 'search',
      name: 'receipt',
      placeholder: '',
      ariaLabel: 'Tìm theo mã phiếu nhập',
      className: 'min-w-0 w-full shrink-0 bg-background',
    },
    {
      type: 'multiSelect',
      name: 'warehouse',
      placeholder: '',
      searchPlaceholder: 'Tìm kho nhập...',
      maxChips: 0,
      className: 'h-7 min-h-7 min-w-0 rounded-md bg-background px-2.5 text-xs',
    },
    {
      type: 'dateRange',
      name: 'receivedOn',
      label: 'Ngày nhập',
      placeholder: '',
      ariaLabel: 'Lọc theo ngày nhập',
    },
    {
      type: 'dateRange',
      name: 'createdAt',
      label: 'Ngày tạo',
      placeholder: '',
      ariaLabel: 'Lọc theo ngày tạo phiếu nhập',
    },
    {
      type: 'multiSelect',
      name: 'status',
      placeholder: '',
      searchPlaceholder: 'Tìm trạng thái...',
      maxChips: 0,
      className: 'h-7 min-h-7 min-w-0 rounded-md bg-background px-2.5 text-xs',
    },
  ],
};

export default spec;
