import type { ColumnFilterBindings } from '@/project/shared/filters/filter-ast';
import type { IntlShape } from 'react-intl';
import type { DateRangeValue } from '@/components/ui/filters/range-filter';
import type { MultiSelectOption } from '@/components/ui/multi-select';
import type { SafetyInspectionTypeOption } from '../model/safety-inspection';

export const SAFETY_INSPECTION_RESULT_FILTER_VALUES = [
  'in_progress',
  'passed',
  'failed',
] as const;

export const SAFETY_INSPECTION_COLUMN_FILTER_BINDINGS = {
  code: {
    kind: 'search',
    field: 'code',
  },
  inspectedAt: {
    kind: 'dateRange',
    field: 'inspectedAt',
  },
  material: {
    kind: 'search',
    field: ['materialCode', 'materialName'],
  },
  inspectionType: {
    kind: 'multiSelect',
    field: 'inspectionTypeId',
  },
  inspectorName: {
    kind: 'search',
    field: 'inspectorName',
  },
  result: {
    kind: 'custom',
    toRule: (value, ruleId) => {
      if (!Array.isArray(value)) return null;
      const selected = value
        .map((item) => (typeof item === 'string' ? item.trim() : ''))
        .filter(Boolean);
      if (selected.length === 0) return null;

      const hasInProgress = selected.includes('in_progress');
      const resultValues = selected.filter(
        (item) => item === 'passed' || item === 'failed',
      );

      if (hasInProgress && resultValues.length > 0) {
        return {
          id: ruleId,
          conjunction: 'or',
          rules: [
            {
              id: `${ruleId}:status`,
              field: 'status',
              op: 'eq',
              value: 'in_progress',
            },
            {
              id: `${ruleId}:overall`,
              field: 'overallResult',
              op: 'in',
              value: resultValues,
            },
          ],
        };
      }
      if (hasInProgress) {
        return {
          id: `${ruleId}:status`,
          field: 'status',
          op: 'eq',
          value: 'in_progress',
        };
      }
      if (resultValues.length > 0) {
        return {
          id: `${ruleId}:overall`,
          field: 'overallResult',
          op: 'in',
          value: resultValues,
        };
      }
      return null;
    },
  },
} satisfies ColumnFilterBindings;

export interface SafetyInspectionTableColumnFiltersParams {
  disabled?: boolean;
  code: string;
  onCodeChange: (value: string) => void;
  inspectedAt: DateRangeValue;
  onInspectedAtChange: (value: DateRangeValue) => void;
  material: string;
  onMaterialChange: (value: string) => void;
  inspectionTypeIds: string[];
  inspectionTypeOptions: MultiSelectOption[];
  inspectionTypesLoading?: boolean;
  onInspectionTypeIdsChange: (value: string[]) => void;
  inspectorName: string;
  onInspectorNameChange: (value: string) => void;
  results: string[];
  onResultsChange: (value: string[]) => void;
}

export function buildSafetyInspectionResultFilterOptions(
  intl: IntlShape,
): MultiSelectOption[] {
  return [
    {
      value: 'in_progress',
      label: intl.formatMessage({
        id: 'project.materials.safetyInspection.status.inProgress',
      }),
      searchableText: intl.formatMessage({
        id: 'project.materials.safetyInspection.status.inProgress',
      }),
    },
    {
      value: 'passed',
      label: intl.formatMessage({
        id: 'project.materials.safetyInspection.results.passed',
      }),
      searchableText: intl.formatMessage({
        id: 'project.materials.safetyInspection.results.passed',
      }),
    },
    {
      value: 'failed',
      label: intl.formatMessage({
        id: 'project.materials.safetyInspection.results.failed',
      }),
      searchableText: intl.formatMessage({
        id: 'project.materials.safetyInspection.results.failed',
      }),
    },
  ];
}

export function toSafetyInspectionTypeFilterOptions(
  types: readonly SafetyInspectionTypeOption[],
): MultiSelectOption[] {
  return types.map((type) => ({
    value: type.id,
    label: type.name,
    searchableText: type.name,
  }));
}
