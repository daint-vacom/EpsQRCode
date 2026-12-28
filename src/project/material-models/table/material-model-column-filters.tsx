import type { MaterialGroup } from '@/project/material-groups/model/material-group';
import { toMaterialGroupFilterOptions } from '@/project/materials/table/material-column-filters';
import type { ColumnFilterBindings } from '@/project/shared/filters/filter-ast';
import type { MultiSelectOption } from '@/components/ui/multi-select';

export const MATERIAL_MODEL_COLUMN_FILTER_BINDINGS = {
  availability: {
    kind: 'selectSearch',
    field: 'isActive',
    valueType: 'boolean',
  },
  identity: {
    kind: 'search',
    field: ['code', 'name'],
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
  description: {
    kind: 'search',
    field: 'description',
  },
} satisfies ColumnFilterBindings;

export interface MaterialModelTableColumnFiltersParams {
  disabled?: boolean;
  availability: string;
  onAvailabilityChange: (value: string) => void;
  identity: string;
  onIdentityChange: (value: string) => void;
  assetTypes: string[];
  onAssetTypesChange: (value: string[]) => void;
  groupIds: string[];
  groupOptions: MultiSelectOption[];
  groupsLoading?: boolean;
  onGroupIdsChange: (value: string[]) => void;
  description: string;
  onDescriptionChange: (value: string) => void;
}

export function toMaterialModelGroupFilterOptions(
  groups: readonly MaterialGroup[],
): MultiSelectOption[] {
  return toMaterialGroupFilterOptions(groups);
}
