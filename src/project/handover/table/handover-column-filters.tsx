import type { Custodian } from '@/project/custodians/model/custodian';
import type { ColumnFilterBindings } from '@/project/shared/filters/filter-ast';
import type { IntlShape } from 'react-intl';
import type { DateRangeValue } from '@/components/ui/filters/range-filter';
import type { MultiSelectOption } from '@/components/ui/multi-select';
import type { HandoverStatus, HandoverType } from '../model/handover';

export const HANDOVER_TYPES: readonly HandoverType[] = [
  'transfer',
  'loan',
  'return',
];

export const HANDOVER_STATUSES: readonly HandoverStatus[] = [
  'draft',
  'pending',
  'completed',
  'rejected',
  'cancelled',
];

export const HANDOVER_COLUMN_FILTER_BINDINGS = {
  createdAt: {
    kind: 'dateRange',
    field: 'createdAt',
  },
  code: {
    kind: 'search',
    field: 'code',
  },
  type: {
    kind: 'multiSelect',
    field: 'type',
  },
  senderParty: {
    kind: 'multiSelect',
    field: 'senderPartyId',
  },
  recipientParty: {
    kind: 'multiSelect',
    field: 'recipientPartyId',
  },
  status: {
    kind: 'multiSelect',
    field: 'status',
  },
} satisfies ColumnFilterBindings;

export interface HandoverTableColumnFiltersParams {
  disabled?: boolean;
  createdAt: DateRangeValue;
  onCreatedAtChange: (value: DateRangeValue) => void;
  code: string;
  onCodeChange: (value: string) => void;
  types: string[];
  onTypesChange: (value: string[]) => void;
  senderPartyIds: string[];
  onSenderPartyIdsChange: (value: string[]) => void;
  recipientPartyIds: string[];
  onRecipientPartyIdsChange: (value: string[]) => void;
  partyOptions: MultiSelectOption[];
  partiesLoading?: boolean;
  statuses: string[];
  onStatusesChange: (value: string[]) => void;
}

export function buildHandoverTypeFilterOptions(
  intl: IntlShape,
): MultiSelectOption[] {
  return HANDOVER_TYPES.map((type) => ({
    value: type,
    label: intl.formatMessage({ id: `project.handover.type.${type}` }),
    searchableText: intl.formatMessage({ id: `project.handover.type.${type}` }),
    data: type,
  }));
}

export function buildHandoverStatusFilterOptions(
  intl: IntlShape,
): MultiSelectOption[] {
  return HANDOVER_STATUSES.map((status) => ({
    value: status,
    label: intl.formatMessage({ id: `project.handover.status.${status}` }),
    searchableText: intl.formatMessage({
      id: `project.handover.status.${status}`,
    }),
    data: status,
  }));
}

export function toHandoverPartyFilterOptions(
  parties: readonly Custodian[],
): MultiSelectOption[] {
  return parties.map((party) => ({
    value: party.id,
    label: party.name,
    searchableText: `${party.name} ${party.code ?? ''} ${party.shortName ?? ''}`,
  }));
}
