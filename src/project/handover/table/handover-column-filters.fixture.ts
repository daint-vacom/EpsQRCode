import type { ColumnFilterSpec } from '@/builders/column-filter';

const spec: ColumnFilterSpec = {
  componentName: 'Handover',
  specPath: 'src/project/handover/table/handover-column-filters.fixture.ts',
  fields: [
    {
      type: 'dateRange',
      name: 'createdAt',
      label: 'Ngày tạo',
      placeholder: '',
      ariaLabel: 'Lọc theo ngày tạo phiếu',
    },
    {
      type: 'search',
      name: 'code',
      placeholder: '',
      ariaLabel: 'Tìm theo mã phiếu bàn giao',
      className: 'min-w-0 w-full shrink-0 bg-background',
    },
    {
      type: 'multiSelect',
      name: 'type',
      placeholder: '',
      searchPlaceholder: 'Tìm loại phiếu...',
      maxChips: 0,
      className: 'h-7 min-h-7 min-w-0 rounded-md bg-background px-2.5 text-xs',
    },
    {
      type: 'multiSelect',
      name: 'senderParty',
      placeholder: '',
      searchPlaceholder: 'Tìm bên giao...',
      maxChips: 0,
      className: 'h-7 min-h-7 min-w-0 rounded-md bg-background px-2.5 text-xs',
    },
    {
      type: 'multiSelect',
      name: 'recipientParty',
      placeholder: '',
      searchPlaceholder: 'Tìm bên nhận...',
      maxChips: 0,
      className: 'h-7 min-h-7 min-w-0 rounded-md bg-background px-2.5 text-xs',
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
