import type { Custodian } from '@/project/custodians/model/custodian';
import type { MaterialGroup } from '@/project/material-groups/model/material-group';
import { getMaterialGroupPath } from '@/project/material-groups/model/material-group-tree';
import type { ColumnFilterBindings } from '@/project/shared/filters/filter-ast';
import type { IntlShape } from 'react-intl';
import type { MultiSelectOption } from '@/components/ui/multi-select';
import type { SelectOption } from '@/components/ui/option-select';
import {
  MaterialAssetTypeBadge,
  MaterialConditionBadge,
} from '../components/material-value-badges';
import {
  getMaterialAssetTypeMessageId,
  MATERIAL_ASSET_TYPE_FILTER_VALUES,
} from '../model/material-asset-type';

export const MATERIAL_COLUMN_FILTER_BINDINGS = {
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
  assetType: {
    kind: 'multiSelect',
    field: 'assetType',
  },
  group: {
    kind: 'multiSelect',
    field: 'groupId',
    includeDescendants: true,
  },
  custody: {
    kind: 'custom',
    toRule: (value, ruleId) => {
      if (!Array.isArray(value)) return null;
      const partyIds = value
        .map((item) => (typeof item === 'string' ? item.trim() : ''))
        .filter(Boolean);
      if (partyIds.length === 0) return null;

      return {
        id: ruleId,
        conjunction: 'or',
        rules: [
          {
            id: `${ruleId}:loaned`,
            conjunction: 'and',
            rules: [
              {
                id: `${ruleId}:loaned:status`,
                field: 'status',
                op: 'eq',
                value: 'loaned',
              },
              {
                id: `${ruleId}:loaned:party`,
                field: 'borrowerPartyId',
                op: 'in',
                value: partyIds,
              },
            ],
          },
          {
            id: `${ruleId}:owned`,
            conjunction: 'and',
            rules: [
              {
                id: `${ruleId}:owned:status`,
                field: 'status',
                op: 'neq',
                value: 'loaned',
              },
              {
                id: `${ruleId}:owned:party`,
                field: 'ownerPartyId',
                op: 'in',
                value: partyIds,
              },
            ],
          },
        ],
      };
    },
  },
  condition: {
    kind: 'multiSelect',
    field: 'condition',
  },
} satisfies ColumnFilterBindings;

export interface MaterialTableColumnFiltersParams {
  disabled?: boolean;
  availability: string;
  onAvailabilityChange: (value: string) => void;
  qrCode: string;
  onQrCodeChange: (value: string) => void;
  identity: string;
  onIdentityChange: (value: string) => void;
  assetTypes: string[];
  onAssetTypesChange: (value: string[]) => void;
  groupIds: string[];
  groupOptions: MultiSelectOption[];
  groupsLoading?: boolean;
  onGroupIdsChange: (value: string[]) => void;
  custodyPartyIds: string[];
  custodyOptions: MultiSelectOption[];
  custodyLoading?: boolean;
  onCustodyPartyIdsChange: (value: string[]) => void;
  conditions: string[];
  onConditionsChange: (value: string[]) => void;
}

export function buildMaterialAvailabilityFilterOptions(
  intl: IntlShape,
): SelectOption[] {
  return [
    {
      value: 'true',
      label: intl.formatMessage({ id: 'project.materials.filters.inUse' }),
    },
    {
      value: 'false',
      label: intl.formatMessage({ id: 'project.materials.filters.notInUse' }),
    },
  ];
}

export function buildMaterialQrCodeFilterOptions(
  intl: IntlShape,
): SelectOption[] {
  return [
    {
      value: 'true',
      label: intl.formatMessage({
        id: 'project.materialQrTracking.filters.scanned',
      }),
    },
    {
      value: 'false',
      label: intl.formatMessage({
        id: 'project.materialQrTracking.filters.not_scanned',
      }),
    },
  ];
}

export function buildMaterialAssetTypeFilterOptions(
  intl: IntlShape,
): MultiSelectOption[] {
  return MATERIAL_ASSET_TYPE_FILTER_VALUES.map((value) => {
    const assetType = value === 'unassigned' ? null : value;
    const text = intl.formatMessage({
      id: getMaterialAssetTypeMessageId(assetType),
    });
    return {
      value,
      label: <MaterialAssetTypeBadge value={assetType} showEmpty />,
      searchableText: text,
      data: value,
    };
  });
}

export function buildMaterialConditionFilterOptions(
  intl: IntlShape,
): MultiSelectOption[] {
  return (['good', 'damaged'] as const).map((value) => ({
    value,
    label: <MaterialConditionBadge value={value} />,
    searchableText: intl.formatMessage({
      id: `project.materials.condition.${value}`,
    }),
    data: value,
  }));
}

export function toMaterialGroupFilterOptions(
  groups: readonly MaterialGroup[],
): MultiSelectOption[] {
  return groups.map((group) => {
    const path = getMaterialGroupPath(groups, group.id);
    return {
      value: group.id,
      label: path,
      searchableText: `${path} ${group.name} ${group.code}`,
    };
  });
}

export function toMaterialCustodyFilterOptions(
  parties: readonly Custodian[],
): MultiSelectOption[] {
  return parties.map((party) => ({
    value: party.id,
    label: party.name,
    searchableText: `${party.name} ${party.code ?? ''} ${party.shortName ?? ''}`,
  }));
}
