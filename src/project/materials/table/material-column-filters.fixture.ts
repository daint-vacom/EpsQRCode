import type { ColumnFilterSpec } from '@/builders/column-filter';

const spec: ColumnFilterSpec = {
  componentName: 'Material',
  specPath: 'src/project/materials/table/material-column-filters.fixture.ts',
  fields: [
    {
      type: 'selectSearch',
      name: 'availability',
      placeholder: '',
      searchPlaceholder: 'Tìm trạng thái sử dụng...',
      ariaLabel: 'Lọc theo sử dụng',
      className: 'h-7 min-h-7 min-w-0 rounded-md bg-background px-2.5 text-xs',
    },
    {
      type: 'selectSearch',
      name: 'qrCode',
      placeholder: '',
      searchPlaceholder: 'Tìm trạng thái quét QR...',
      ariaLabel: 'Lọc theo mã QR',
      className: 'h-7 min-h-7 min-w-0 rounded-md bg-background px-2.5 text-xs',
    },
    {
      type: 'search',
      name: 'identity',
      placeholder: '',
      ariaLabel: 'Tìm theo mã, tên hoặc số sê-ri',
      className: 'min-w-0 w-full shrink-0 bg-background',
    },
    {
      type: 'multiSelect',
      name: 'assetType',
      placeholder: '',
      searchPlaceholder: 'Tìm loại thiết bị...',
      maxChips: 0,
      className: 'h-7 min-h-7 min-w-0 rounded-md bg-background px-2.5 text-xs',
    },
    {
      type: 'multiSelect',
      name: 'group',
      placeholder: '',
      searchPlaceholder: 'Tìm nhóm thiết bị...',
      maxChips: 0,
      className: 'h-7 min-h-7 min-w-0 rounded-md bg-background px-2.5 text-xs',
    },
    {
      type: 'multiSelect',
      name: 'custody',
      placeholder: '',
      searchPlaceholder: 'Tìm đơn vị đang giữ...',
      maxChips: 0,
      className: 'h-7 min-h-7 min-w-0 rounded-md bg-background px-2.5 text-xs',
    },
    {
      type: 'multiSelect',
      name: 'condition',
      placeholder: '',
      searchPlaceholder: 'Tìm tình trạng...',
      maxChips: 0,
      className: 'h-7 min-h-7 min-w-0 rounded-md bg-background px-2.5 text-xs',
    },
  ],
};

export default spec;
