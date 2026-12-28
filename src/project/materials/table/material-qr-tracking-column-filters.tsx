import type { ColumnFilterBindings } from '@/project/shared/filters/filter-ast';
import type {
  DateRangeValue,
  NumberRangeValue,
} from '@/components/ui/filters/range-filter';

export const MATERIAL_QR_TRACKING_COLUMN_FILTER_BINDINGS = {
  availability: {
    kind: 'selectSearch',
    field: 'isActive',
    valueType: 'boolean',
  },
  qrCode: {
    kind: 'selectSearch',
    field: 'isQrScanned',
    valueType: 'boolean',
  },
  identity: {
    kind: 'search',
    field: ['code', 'displayName', 'serialNumber'],
  },
  scanCount: {
    kind: 'numberRange',
    field: 'qrScanCount',
  },
  lastPrintedAt: {
    kind: 'dateRange',
    field: 'lastPrintedAt',
  },
} satisfies ColumnFilterBindings;

export interface MaterialQrTrackingTableColumnFiltersParams {
  disabled?: boolean;
  availability: string;
  onAvailabilityChange: (value: string) => void;
  qrCode: string;
  onQrCodeChange: (value: string) => void;
  identity: string;
  onIdentityChange: (value: string) => void;
  scanCount: NumberRangeValue;
  onScanCountChange: (value: NumberRangeValue) => void;
  lastPrintedAt: DateRangeValue;
  onLastPrintedAtChange: (value: DateRangeValue) => void;
}
