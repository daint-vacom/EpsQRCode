import type { ColumnFilterBindings } from '@/project/shared/filters/filter-ast';
import type { IntlShape } from 'react-intl';
import type { DateRangeValue } from '@/components/ui/filters/range-filter';
import type { MultiSelectOption } from '@/components/ui/multi-select';
import { SafetyInspectionStatusBadge } from '../components/safety-inspection-schedule-cells';
import type {
  MaterialSafetyInspectionQueueRow,
  SafetyInspectionTypeOption,
} from '../model/safety-inspection';

export const SAFETY_INSPECTION_QUEUE_STATUSES: readonly MaterialSafetyInspectionQueueRow['status'][] =
  ['due', 'in_progress', 'upcoming'];

export const SAFETY_INSPECTION_QUEUE_COLUMN_FILTER_BINDINGS = {
  status: {
    kind: 'multiSelect',
    field: 'status',
  },
  identity: {
    kind: 'search',
    field: ['code', 'name'],
  },
  inspectionType: {
    kind: 'multiSelect',
    field: 'typeId',
  },
  lastInspection: {
    kind: 'dateRange',
    field: 'lastInspectedAt',
  },
  nextDue: {
    kind: 'dateRange',
    field: 'nextDueDate',
  },
} satisfies ColumnFilterBindings;

export interface SafetyInspectionQueueTableColumnFiltersParams {
  disabled?: boolean;
  statuses: string[];
  onStatusesChange: (value: string[]) => void;
  identity: string;
  onIdentityChange: (value: string) => void;
  inspectionTypeIds: string[];
  inspectionTypeOptions: MultiSelectOption[];
  inspectionTypesLoading?: boolean;
  onInspectionTypeIdsChange: (value: string[]) => void;
  lastInspection: DateRangeValue;
  onLastInspectionChange: (value: DateRangeValue) => void;
  nextDue: DateRangeValue;
  onNextDueChange: (value: DateRangeValue) => void;
}

export function buildSafetyInspectionQueueStatusFilterOptions(
  intl: IntlShape,
): MultiSelectOption[] {
  return SAFETY_INSPECTION_QUEUE_STATUSES.map((status) => ({
    value: status,
    label: <SafetyInspectionStatusBadge status={status} />,
    searchableText: intl.formatMessage({
      id: `project.materials.safetyInspection.queue.status.${status === 'in_progress' ? 'inProgress' : status}`,
    }),
    data: status,
  }));
}

export function toSafetyInspectionQueueTypeFilterOptions(
  types: readonly SafetyInspectionTypeOption[],
): MultiSelectOption[] {
  return types.map((type) => ({
    value: type.id,
    label: type.name,
    searchableText: type.name,
  }));
}
