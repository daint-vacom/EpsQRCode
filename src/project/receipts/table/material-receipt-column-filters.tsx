import type { Custodian } from '@/project/custodians/model/custodian';
import type { ColumnFilterBindings } from '@/project/shared/filters/filter-ast';
import type { IntlShape } from 'react-intl';
import type { DateRangeValue } from '@/components/ui/filters/range-filter';
import type { MultiSelectOption } from '@/components/ui/multi-select';
import type { MaterialReceiptStatus } from '../model/material-receipt';

export const MATERIAL_RECEIPT_STATUSES: readonly MaterialReceiptStatus[] = [
  'draft',
  'handover',
  'completed',
  'cancelled',
];

export const MATERIAL_RECEIPT_COLUMN_FILTER_BINDINGS = {
  receipt: {
    kind: 'search',
    field: 'code',
  },
  warehouse: {
    kind: 'multiSelect',
    field: 'warehouseId',
  },
  receivedOn: {
    kind: 'dateRange',
    field: 'receivedOn',
  },
  createdAt: {
    kind: 'dateRange',
    field: 'createdAt',
  },
  status: {
    kind: 'multiSelect',
    field: 'status',
  },
} satisfies ColumnFilterBindings;

export interface MaterialReceiptTableColumnFiltersParams {
  disabled?: boolean;
  receipt: string;
  onReceiptChange: (value: string) => void;
  warehouseIds: string[];
  warehouseOptions: MultiSelectOption[];
  warehousesLoading?: boolean;
  onWarehouseIdsChange: (value: string[]) => void;
  receivedOn: DateRangeValue;
  onReceivedOnChange: (value: DateRangeValue) => void;
  createdAt: DateRangeValue;
  onCreatedAtChange: (value: DateRangeValue) => void;
  statuses: string[];
  onStatusesChange: (value: string[]) => void;
}

export function buildMaterialReceiptStatusFilterOptions(
  intl: IntlShape,
): MultiSelectOption[] {
  return MATERIAL_RECEIPT_STATUSES.map((status) => ({
    value: status,
    label: intl.formatMessage({ id: `receipts.status.${status}` }),
    searchableText: intl.formatMessage({ id: `receipts.status.${status}` }),
    data: status,
  }));
}

export function toMaterialReceiptWarehouseFilterOptions(
  parties: readonly Custodian[],
): MultiSelectOption[] {
  return parties
    .filter((party) => party.type === 'warehouse')
    .map((warehouse) => ({
      value: warehouse.id,
      label: warehouse.name,
      searchableText: `${warehouse.name} ${warehouse.code ?? ''} ${warehouse.shortName ?? ''}`,
    }));
}
