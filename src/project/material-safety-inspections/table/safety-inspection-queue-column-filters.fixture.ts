import type { ColumnFilterSpec } from '@/builders/column-filter';

const spec: ColumnFilterSpec = {
  componentName: 'SafetyInspectionQueue',
  specPath:
    'src/project/material-safety-inspections/table/safety-inspection-queue-column-filters.fixture.ts',
  fields: [
    {
      type: 'multiSelect',
      name: 'status',
      placeholder: '',
      searchPlaceholder: 'Tìm trạng thái...',
      maxChips: 0,
      className: 'h-7 min-h-7 min-w-0 rounded-md bg-background px-2.5 text-xs',
    },
    {
      type: 'search',
      name: 'identity',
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
      type: 'dateRange',
      name: 'lastInspection',
      label: 'Lần gần nhất',
      placeholder: '',
      ariaLabel: 'Lọc theo lần kiểm định gần nhất',
    },
    {
      type: 'dateRange',
      name: 'nextDue',
      label: 'Hạn tiếp theo',
      placeholder: '',
      ariaLabel: 'Lọc theo hạn kiểm định tiếp theo',
    },
  ],
};

export default spec;
