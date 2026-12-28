import type { ColumnFilterSpec } from '@/builders/column-filter';

const spec: ColumnFilterSpec = {
  componentName: 'MaterialQrTracking',
  specPath:
    'src/project/materials/table/material-qr-tracking-column-filters.fixture.ts',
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
      type: 'numberRange',
      name: 'scanCount',
      label: 'Lượt quét',
      placeholder: '',
      ariaLabel: 'Lọc theo lượt quét',
    },
    {
      type: 'dateRange',
      name: 'lastPrintedAt',
      label: 'Ngày in',
      placeholder: '',
      ariaLabel: 'Lọc theo ngày in',
    },
  ],
};

export default spec;
