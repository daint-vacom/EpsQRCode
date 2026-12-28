import type { ColumnFilterSpec } from '@/builders/column-filter';

const spec: ColumnFilterSpec = {
  componentName: 'MaterialModel',
  specPath:
    'src/project/material-models/table/material-model-column-filters.fixture.ts',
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
      type: 'search',
      name: 'identity',
      placeholder: '',
      ariaLabel: 'Tìm theo mã hoặc tên mẫu thiết bị',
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
      type: 'search',
      name: 'description',
      placeholder: '',
      ariaLabel: 'Tìm theo mô tả',
      className: 'min-w-0 w-full shrink-0 bg-background',
    },
  ],
};

export default spec;
