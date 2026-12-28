import type { ColumnFilterSpec } from '@/builders/column-filter';

const spec: ColumnFilterSpec = {
  componentName: 'SafetyInspection',
  specPath:
    'src/project/material-safety-inspections/table/safety-inspection-column-filters.fixture.ts',
  fields: [
    {
      type: 'search',
      name: 'code',
      placeholder: '',
      ariaLabel: 'Tìm theo mã phiếu kiểm định',
      className: 'min-w-0 w-full shrink-0 bg-background',
    },
    {
      type: 'dateRange',
      name: 'inspectedAt',
      label: 'Ngày kiểm định',
      placeholder: '',
      ariaLabel: 'Lọc theo ngày kiểm định',
    },
    {
      type: 'search',
      name: 'material',
      placeholder: '',
      ariaLabel: 'Tìm theo mã hoặc tên thiết bị',
      className: 'min-w-0 w-full shrink-0 bg-background',
    },
    {
      type: 'multiSelect',
      name: 'inspectionType',
      placeholder: '',
      searchPlaceholder: 'Tìm loại kiểm định...',
      maxChips: 0,
      className: 'h-7 min-h-7 min-w-0 rounded-md bg-background px-2.5 text-xs',
    },
    {
      type: 'search',
      name: 'inspectorName',
      placeholder: '',
      ariaLabel: 'Tìm theo người kiểm định',
      className: 'min-w-0 w-full shrink-0 bg-background',
    },
    {
      type: 'multiSelect',
      name: 'result',
      placeholder: '',
      searchPlaceholder: 'Tìm kết quả kiểm định...',
      maxChips: 0,
      className: 'h-7 min-h-7 min-w-0 rounded-md bg-background px-2.5 text-xs',
    },
  ],
};

export default spec;
