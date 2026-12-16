import { useMemo, useRef } from 'react';
import type { MaterialGroup } from '@/project/material-groups/model/material-group';
import {
  getMaterialGroupDescendantIds,
  getMaterialGroupPath,
} from '@/project/material-groups/model/material-group-tree';
import { useMaterialModelsQuery } from '@/project/material-models/hooks/use-material-models';
import type { MaterialModel } from '@/project/material-models/model/material-model';
import { Plus, Trash2 } from 'lucide-react';
import { useIntl } from 'react-intl';
import { getApiErrorMessage } from '@/lib/errors';
import { Button } from '@/components/ui/button';
import { DatePickerInput } from '@/components/ui/inputs/date-picker-input';
import {
  MultiSelect,
  type MultiSelectOption,
} from '@/components/ui/multi-select';
import type { SelectOption } from '@/components/ui/option-select';
import { OptionSelect } from '@/components/ui/option-select';
import type { MaterialListFilters, MaterialStatus } from '../model/material';
import {
  getMaterialAssetTypeMessageId,
  MATERIAL_ASSET_TYPE_FILTER_VALUES,
  type MaterialAssetTypeFilterValue,
} from '../model/material-asset-type';

export type MaterialAdvancedFilterField =
  | 'groupIds'
  | 'modelIds'
  | 'assetTypes'
  | 'statuses'
  | 'scanStates'
  | 'updatedAt';

export interface MaterialAdvancedFilterRule {
  id: string;
  field: MaterialAdvancedFilterField | '';
  values: string[];
  updatedFrom: string;
  updatedTo: string;
}

export const EMPTY_MATERIAL_ADVANCED_FILTERS: MaterialAdvancedFilterRule[] = [];

const ADVANCED_FILTER_FIELDS: readonly MaterialAdvancedFilterField[] = [
  'groupIds',
  'modelIds',
  'assetTypes',
  'statuses',
  'scanStates',
  'updatedAt',
];

const FIELD_MESSAGE_IDS: Record<MaterialAdvancedFilterField, string> = {
  groupIds: 'project.materials.advancedFilters.fields.groupId',
  modelIds: 'project.materials.advancedFilters.fields.modelId',
  assetTypes: 'project.materials.advancedFilters.fields.assetTypes',
  statuses: 'project.materials.advancedFilters.fields.status',
  scanStates: 'project.materials.advancedFilters.fields.scanStates',
  updatedAt: 'project.materials.advancedFilters.fields.updatedAt',
};

export function toMaterialAdvancedFilters(
  rules: readonly MaterialAdvancedFilterRule[],
  groups: readonly MaterialGroup[],
): Pick<
  MaterialListFilters,
  | 'groupIds'
  | 'modelIds'
  | 'assetTypes'
  | 'statuses'
  | 'scanStates'
  | 'updatedFrom'
  | 'updatedTo'
> {
  const selectedGroupIds = new Set<string>();
  const modelIds = new Set<string>();
  const assetTypes = new Set<MaterialAssetTypeFilterValue>();
  const statuses = new Set<MaterialStatus>();
  const scanStates = new Set<'scanned' | 'not_scanned'>();
  const updatedAtRule = rules.find((rule) => rule.field === 'updatedAt');

  for (const rule of rules) {
    if (rule.field === 'groupIds') {
      for (const groupId of rule.values) {
        for (const descendantId of getMaterialGroupDescendantIds(
          groups,
          groupId,
        )) {
          selectedGroupIds.add(descendantId);
        }
      }
    } else if (rule.field === 'modelIds') {
      rule.values.forEach((modelId) => modelIds.add(modelId));
    } else if (rule.field === 'assetTypes') {
      rule.values.forEach((assetType) =>
        assetTypes.add(assetType as MaterialAssetTypeFilterValue),
      );
    } else if (rule.field === 'statuses') {
      rule.values.forEach((status) => statuses.add(status as MaterialStatus));
    } else if (rule.field === 'scanStates') {
      rule.values.forEach((scanState) =>
        scanStates.add(scanState as 'scanned' | 'not_scanned'),
      );
    }
  }

  return {
    groupIds: selectedGroupIds.size > 0 ? [...selectedGroupIds] : undefined,
    modelIds: modelIds.size > 0 ? [...modelIds] : undefined,
    assetTypes: assetTypes.size > 0 ? [...assetTypes] : undefined,
    statuses: statuses.size > 0 ? [...statuses] : undefined,
    scanStates: scanStates.size > 0 ? [...scanStates] : undefined,
    updatedFrom: updatedAtRule?.updatedFrom || undefined,
    updatedTo: updatedAtRule?.updatedTo || undefined,
  };
}

interface MaterialAdvancedFilterBuilderProps {
  rules: MaterialAdvancedFilterRule[];
  groups: readonly MaterialGroup[];
  groupsLoading?: boolean;
  groupsError?: unknown;
  onRetryGroups?: () => void;
  enabled?: boolean;
  disabled?: boolean;
  onChange: (rules: MaterialAdvancedFilterRule[]) => void;
}

function getModelOptions(
  models: readonly MaterialModel[],
): MultiSelectOption<MaterialModel>[] {
  return models.map((model) => ({
    value: model.id,
    label: model.name,
    searchableText: `${model.name} ${model.code} ${(model.externalCodes ?? []).join(' ')}`,
    data: model,
  }));
}

export function MaterialAdvancedFilterBuilder({
  rules,
  groups,
  groupsLoading = false,
  groupsError,
  onRetryGroups,
  enabled = true,
  disabled = false,
  onChange,
}: MaterialAdvancedFilterBuilderProps) {
  const intl = useIntl();
  const nextRuleId = useRef(0);
  const modelsQuery = useMaterialModelsQuery(enabled && !disabled);
  const groupOptions = useMemo<MultiSelectOption<MaterialGroup>[]>(
    () =>
      groups.map((group) => {
        const path = getMaterialGroupPath(groups, group.id);
        return {
          value: group.id,
          label: path,
          searchableText: `${path} ${group.name} ${group.code}`,
          data: group,
        };
      }),
    [groups],
  );
  const modelOptions = useMemo(
    () => getModelOptions(modelsQuery.data ?? []),
    [modelsQuery.data],
  );
  const assetTypeOptions = useMemo<MultiSelectOption[]>(
    () =>
      MATERIAL_ASSET_TYPE_FILTER_VALUES.map((assetType) => ({
        value: assetType,
        label: intl.formatMessage({
          id: getMaterialAssetTypeMessageId(
            assetType === 'unassigned' ? null : assetType,
          ),
        }),
      })),
    [intl],
  );
  const statusOptions = useMemo<MultiSelectOption[]>(
    () =>
      (['available', 'loaned'] as const).map((status) => ({
        value: status,
        label: intl.formatMessage({
          id: `project.materials.status.${status}`,
        }),
      })),
    [intl],
  );
  const scanStateOptions = useMemo<MultiSelectOption[]>(
    () =>
      (['scanned', 'not_scanned'] as const).map((scanState) => ({
        value: scanState,
        label: intl.formatMessage({
          id: `project.materialQrTracking.filters.${scanState}`,
        }),
      })),
    [intl],
  );
  const fieldOptions = useMemo<SelectOption[]>(
    () =>
      ADVANCED_FILTER_FIELDS.map((field) => ({
        value: field,
        label: intl.formatMessage({ id: FIELD_MESSAGE_IDS[field] }),
      })),
    [intl],
  );
  const usedFields = new Set(
    rules.flatMap((rule) => (rule.field ? [rule.field] : [])),
  );
  const hasAvailableFields = ADVANCED_FILTER_FIELDS.some(
    (field) => !usedFields.has(field),
  );

  const fieldLabel = (id: string) => intl.formatMessage({ id });
  const updateRule = (
    ruleId: string,
    updates: Partial<Omit<MaterialAdvancedFilterRule, 'id'>>,
  ) => {
    onChange(
      rules.map((rule) =>
        rule.id === ruleId ? { ...rule, ...updates } : rule,
      ),
    );
  };
  const addRule = () => {
    onChange([
      ...rules,
      {
        id: `material-advanced-filter-${nextRuleId.current++}`,
        field: '',
        values: [],
        updatedFrom: '',
        updatedTo: '',
      },
    ]);
  };

  const renderValueInput = (rule: MaterialAdvancedFilterRule) => {
    if (rule.field === 'groupIds') {
      return (
        <MultiSelect
          ariaLabel={fieldLabel(FIELD_MESSAGE_IDS.groupIds)}
          value={rule.values}
          onChange={(values) => updateRule(rule.id, { values })}
          options={groupOptions}
          placeholder={fieldLabel(
            'project.materials.advancedFilters.placeholders.groups',
          )}
          searchPlaceholder={fieldLabel(
            'project.materials.advancedFilters.search',
          )}
          emptyMessage={fieldLabel(
            'project.materials.advancedFilters.emptyGroups',
          )}
          loading={groupsLoading}
          loadingMessage={fieldLabel('common.state.loading')}
          errorMessage={
            groupsError ? getApiErrorMessage(groupsError) : undefined
          }
          onRetry={onRetryGroups}
          retryLabel={fieldLabel('common.actions.retry')}
          disabled={disabled}
          size="md"
          showSelectedOptionWrapper
          selectedOptionsLayout="fit"
          className="min-w-0"
        />
      );
    }

    if (rule.field === 'modelIds') {
      return (
        <MultiSelect
          ariaLabel={fieldLabel(FIELD_MESSAGE_IDS.modelIds)}
          value={rule.values}
          onChange={(values) => updateRule(rule.id, { values })}
          options={modelOptions}
          placeholder={fieldLabel(
            'project.materials.advancedFilters.placeholders.models',
          )}
          searchPlaceholder={fieldLabel(
            'project.materials.advancedFilters.search',
          )}
          emptyMessage={fieldLabel(
            'project.materials.advancedFilters.emptyModels',
          )}
          loading={modelsQuery.isPending && modelsQuery.isFetching}
          loadingMessage={fieldLabel('common.state.loading')}
          errorMessage={
            modelsQuery.isError
              ? getApiErrorMessage(modelsQuery.error)
              : undefined
          }
          onRetry={() => void modelsQuery.refetch({ cancelRefetch: false })}
          retryLabel={fieldLabel('common.actions.retry')}
          disabled={disabled}
          size="md"
          showSelectedOptionWrapper
          selectedOptionsLayout="fit"
          className="min-w-0"
        />
      );
    }

    if (rule.field === 'assetTypes') {
      return (
        <MultiSelect
          ariaLabel={fieldLabel(FIELD_MESSAGE_IDS.assetTypes)}
          value={rule.values}
          onChange={(values) => updateRule(rule.id, { values })}
          options={assetTypeOptions}
          placeholder={fieldLabel(
            'project.materials.advancedFilters.placeholders.assetTypes',
          )}
          searchPlaceholder={fieldLabel(
            'project.materials.advancedFilters.search',
          )}
          emptyMessage={fieldLabel(
            'project.materials.advancedFilters.emptyValues',
          )}
          disabled={disabled}
          size="md"
          showSelectedOptionWrapper
          selectedOptionsLayout="fit"
          className="min-w-0"
        />
      );
    }

    if (rule.field === 'statuses') {
      return (
        <MultiSelect
          ariaLabel={fieldLabel(FIELD_MESSAGE_IDS.statuses)}
          value={rule.values}
          onChange={(values) => updateRule(rule.id, { values })}
          options={statusOptions}
          placeholder={fieldLabel(
            'project.materials.advancedFilters.placeholders.statuses',
          )}
          searchPlaceholder={fieldLabel(
            'project.materials.advancedFilters.search',
          )}
          emptyMessage={fieldLabel(
            'project.materials.advancedFilters.emptyValues',
          )}
          disabled={disabled}
          size="md"
          showSelectedOptionWrapper
          selectedOptionsLayout="fit"
          className="min-w-0"
        />
      );
    }

    if (rule.field === 'scanStates') {
      return (
        <MultiSelect
          ariaLabel={fieldLabel(FIELD_MESSAGE_IDS.scanStates)}
          value={rule.values}
          onChange={(values) => updateRule(rule.id, { values })}
          options={scanStateOptions}
          placeholder={fieldLabel(
            'project.materials.advancedFilters.placeholders.scanStates',
          )}
          searchPlaceholder={fieldLabel(
            'project.materials.advancedFilters.search',
          )}
          emptyMessage={fieldLabel(
            'project.materials.advancedFilters.emptyValues',
          )}
          disabled={disabled}
          size="md"
          showSelectedOptionWrapper
          selectedOptionsLayout="fit"
          className="min-w-0"
        />
      );
    }

    if (rule.field === 'updatedAt') {
      return (
        <div className="grid min-w-0 grid-cols-2 gap-2">
          <DatePickerInput
            aria-label={fieldLabel(
              'project.materials.advancedFilters.fields.updatedFrom',
            )}
            placeholder={fieldLabel(
              'project.materials.advancedFilters.fields.updatedFrom',
            )}
            value={rule.updatedFrom}
            onChange={(value) =>
              updateRule(rule.id, {
                updatedFrom: typeof value === 'string' ? value : '',
              })
            }
            valueMode="iso-date"
            variant="md"
            calendarLabel={fieldLabel(
              'project.materials.advancedFilters.fields.updatedFrom',
            )}
            className="w-full min-w-0"
            disabled={disabled}
          />
          <DatePickerInput
            aria-label={fieldLabel(
              'project.materials.advancedFilters.fields.updatedTo',
            )}
            placeholder={fieldLabel(
              'project.materials.advancedFilters.fields.updatedTo',
            )}
            value={rule.updatedTo}
            onChange={(value) =>
              updateRule(rule.id, {
                updatedTo: typeof value === 'string' ? value : '',
              })
            }
            valueMode="iso-date"
            variant="md"
            calendarLabel={fieldLabel(
              'project.materials.advancedFilters.fields.updatedTo',
            )}
            className="w-full min-w-0"
            disabled={disabled}
          />
        </div>
      );
    }

    return null;
  };

  return (
    <div className="grid min-w-0 gap-4">
      {rules.length > 0 ? (
        <div className="grid min-w-0 gap-3">
          {rules.map((rule) => {
            const otherFields = new Set(
              rules
                .filter((candidate) => candidate.id !== rule.id)
                .flatMap((candidate) =>
                  candidate.field ? [candidate.field] : [],
                ),
            );
            const options = fieldOptions
              .map((option) => ({
                ...option,
                disabled: otherFields.has(
                  option.value as MaterialAdvancedFilterField,
                ),
              }))
              .sort(
                (left, right) =>
                  Number(left.disabled ?? false) -
                  Number(right.disabled ?? false),
              );

            return (
              <div
                key={rule.id}
                className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] gap-2 md:grid-cols-[minmax(12rem,0.8fr)_minmax(0,1.6fr)_auto]"
              >
                <OptionSelect
                  ariaLabel={fieldLabel(
                    'project.materials.advancedFilters.field',
                  )}
                  value={rule.field}
                  onChange={(field) =>
                    updateRule(rule.id, {
                      field: field as MaterialAdvancedFilterField | '',
                      values: [],
                      updatedFrom: '',
                      updatedTo: '',
                    })
                  }
                  options={options}
                  placeholder={fieldLabel(
                    'project.materials.advancedFilters.chooseField',
                  )}
                  searchPlaceholder={fieldLabel(
                    'project.materials.advancedFilters.fieldSearch',
                  )}
                  searchable
                  emptyMessage={fieldLabel(
                    'project.materials.advancedFilters.emptyFields',
                  )}
                  disabled={disabled}
                  size="md"
                  className="min-w-0"
                />
                <Button
                  type="button"
                  variant="destructive"
                  appearance="ghost"
                  mode="icon"
                  size="icon"
                  aria-label={fieldLabel(
                    'project.materials.advancedFilters.remove',
                  )}
                  onClick={() =>
                    onChange(
                      rules.filter((candidate) => candidate.id !== rule.id),
                    )
                  }
                  disabled={disabled}
                  className="col-start-2 row-start-1 md:col-start-auto md:row-start-auto"
                >
                  <Trash2 aria-hidden="true" />
                </Button>
                <div className="col-span-2 min-w-0 md:col-span-1 md:col-start-2 md:row-start-1">
                  {renderValueInput(rule)}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">
          {fieldLabel('project.materials.advancedFilters.empty')}
        </p>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button
          type="button"
          variant="outline"
          size="md"
          onClick={addRule}
          disabled={disabled || !hasAvailableFields}
        >
          <Plus aria-hidden="true" />
          {fieldLabel('project.materials.advancedFilters.addCondition')}
        </Button>
        <Button
          type="button"
          variant="destructive"
          appearance="ghost"
          size="md"
          onClick={() => onChange(EMPTY_MATERIAL_ADVANCED_FILTERS)}
          disabled={disabled || rules.length === 0}
        >
          <Trash2 aria-hidden="true" />
          {fieldLabel('project.materials.advancedFilters.clearAll')}
        </Button>
      </div>
    </div>
  );
}
