import { useMemo } from 'react';
import { useCustodiansQuery } from '@/project/custodians/hooks/use-custodians';
import { useMaterialGroupsQuery } from '@/project/material-groups/hooks/use-material-groups';
import { getMaterialGroupPath } from '@/project/material-groups/model/material-group-tree';
import { useMaterialModelsQuery } from '@/project/material-models/hooks/use-material-models';
import { useMaterialCapitalSourcesQuery } from '@/project/materials/hooks/use-material-capital-sources';
import { FolderPlus, Plus, Trash2 } from 'lucide-react';
import { useIntl } from 'react-intl';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { DatePickerInput } from '@/components/ui/inputs/date-picker-input';
import {
  MultiSelect,
  type MultiSelectOption,
} from '@/components/ui/multi-select';
import { OptionSelect, type SelectOption } from '@/components/ui/option-select';
import {
  createEmptyFilterGroup,
  createLocalReportId,
  getDefaultOperatorForField,
  isReportFilterGroup,
  type ReportDatasetMeta,
  type ReportFieldMeta,
  type ReportFilterConjunction,
  type ReportFilterGroup,
  type ReportFilterLeafRule,
  type ReportFilterOperator,
} from '../model/pivot-report';

interface NotionFilterBuilderProps {
  dataset: ReportDatasetMeta;
  value: ReportFilterGroup;
  onChange: (next: ReportFilterGroup) => void;
  disabled?: boolean;
  /** Nesting depth: 0 = root, 1 = single nested group (max allowed). */
  depth?: number;
}

const NO_VALUE_OPERATORS = new Set<ReportFilterOperator>([
  'isEmpty',
  'isNotEmpty',
]);
const MULTI_OPERATORS = new Set<ReportFilterOperator>(['in', 'notIn']);

function useSelectorOptions(dataset: ReportDatasetMeta, enabled: boolean) {
  const needsGroups = dataset.fields.some(
    (f) => f.selector === 'materialGroup',
  );
  const needsModels = dataset.fields.some(
    (f) => f.selector === 'materialModel',
  );
  const needsCustodians = dataset.fields.some(
    (f) => f.selector === 'epsDepartment' || f.selector === 'custodian',
  );
  const needsCapitalSources = dataset.fields.some(
    (f) => f.selector === 'capitalSource',
  );

  const groupsQuery = useMaterialGroupsQuery(enabled && needsGroups);
  const modelsQuery = useMaterialModelsQuery(enabled && needsModels);
  const custodiansQuery = useCustodiansQuery(false, enabled && needsCustodians);
  const capitalSourcesQuery = useMaterialCapitalSourcesQuery(
    enabled && needsCapitalSources,
  );

  return useMemo(() => {
    const groups = groupsQuery.data ?? [];
    const groupOptions: MultiSelectOption[] = groups.map((group) => {
      const path = getMaterialGroupPath(groups, group.id);
      return {
        value: group.id,
        label: path,
        searchableText: `${path} ${group.name} ${group.code}`,
      };
    });

    const modelOptions: MultiSelectOption[] = (modelsQuery.data ?? []).map(
      (model) => ({
        value: model.id,
        label: model.name,
        searchableText: `${model.name} ${model.code}`,
      }),
    );

    const custodians = custodiansQuery.data ?? [];
    const epsDepartmentOptions: MultiSelectOption[] = custodians
      .filter(
        (c) =>
          c.sourceType === 'eps_department' ||
          c.type === 'department' ||
          c.type === 'team',
      )
      .map((c) => ({
        value: c.id,
        label: c.name,
        searchableText: `${c.name} ${c.code ?? ''} ${c.shortName ?? ''}`,
      }));

    const custodianOptions: MultiSelectOption[] = custodians.map((c) => ({
      value: c.id,
      label: c.name,
      searchableText: `${c.name} ${c.code ?? ''} ${c.shortName ?? ''}`,
    }));

    const capitalSourceOptions: MultiSelectOption[] = (
      capitalSourcesQuery.data ?? []
    ).map((cs) => ({
      value: cs.id,
      label: cs.name,
      searchableText: `${cs.name} ${cs.code ?? ''}`,
    }));

    return {
      materialGroup: {
        options: groupOptions,
        loading: groupsQuery.isPending,
      },
      materialModel: {
        options: modelOptions,
        loading: modelsQuery.isPending,
      },
      epsDepartment: {
        options: epsDepartmentOptions,
        loading: custodiansQuery.isPending,
      },
      custodian: {
        options: custodianOptions,
        loading: custodiansQuery.isPending,
      },
      capitalSource: {
        options: capitalSourceOptions,
        loading: capitalSourcesQuery.isPending,
      },
    };
  }, [
    groupsQuery.data,
    groupsQuery.isPending,
    modelsQuery.data,
    modelsQuery.isPending,
    custodiansQuery.data,
    custodiansQuery.isPending,
    capitalSourcesQuery.data,
    capitalSourcesQuery.isPending,
  ]);
}

function getDefaultValueForOperator(
  field: ReportFieldMeta,
  op: ReportFilterOperator,
): unknown {
  if (NO_VALUE_OPERATORS.has(op)) return undefined;
  if (MULTI_OPERATORS.has(op)) return [];
  if (op === 'between') return ['', ''];
  if (field.dataType === 'boolean') return true;
  return '';
}

export function NotionFilterBuilder({
  dataset,
  value,
  onChange,
  disabled = false,
  depth = 0,
}: NotionFilterBuilderProps) {
  const intl = useIntl();
  const selectorOptions = useSelectorOptions(dataset, !disabled && depth === 0);

  const filterableFields = useMemo(
    () => dataset.fields.filter((f) => f.capabilities.filter),
    [dataset.fields],
  );
  const fieldMap = useMemo(
    () => new Map(filterableFields.map((f) => [f.id, f])),
    [filterableFields],
  );
  const fieldSelectOptions = useMemo<SelectOption[]>(
    () =>
      filterableFields.map((field) => ({
        value: field.id,
        label: intl.formatMessage({ id: field.labelKey }),
      })),
    [filterableFields, intl],
  );
  const conjunctionOptions = useMemo<SelectOption[]>(
    () => [
      {
        value: 'and',
        label: intl.formatMessage({ id: 'reports.pivot.filter.and' }),
      },
      {
        value: 'or',
        label: intl.formatMessage({ id: 'reports.pivot.filter.or' }),
      },
    ],
    [intl],
  );
  const booleanOptions = useMemo<SelectOption[]>(
    () => [
      {
        value: 'true',
        label: intl.formatMessage({ id: 'reports.pivot.boolean.true' }),
      },
      {
        value: 'false',
        label: intl.formatMessage({ id: 'reports.pivot.boolean.false' }),
      },
    ],
    [intl],
  );

  const updateRule = (
    ruleId: string,
    nextItem: ReportFilterLeafRule | ReportFilterGroup,
  ) => {
    onChange({
      ...value,
      rules: value.rules.map((item) => (item.id === ruleId ? nextItem : item)),
    });
  };

  const removeRule = (ruleId: string) => {
    onChange({
      ...value,
      rules: value.rules.filter((item) => item.id !== ruleId),
    });
  };

  const addLeafRule = () => {
    const firstField = filterableFields[0];
    if (!firstField) return;
    const defaultOp = getDefaultOperatorForField(firstField);
    onChange({
      ...value,
      rules: [
        ...value.rules,
        {
          id: createLocalReportId('rule'),
          field: firstField.id,
          op: defaultOp,
          value: getDefaultValueForOperator(firstField, defaultOp),
          includeDescendants: Boolean(firstField.supportsDescendants),
        },
      ],
    });
  };

  const addNestedGroup = () => {
    const group = createEmptyFilterGroup(
      value.conjunction === 'and' ? 'or' : 'and',
    );
    const firstField = filterableFields[0];
    if (firstField) {
      const defaultOp = getDefaultOperatorForField(firstField);
      group.rules.push({
        id: createLocalReportId('rule'),
        field: firstField.id,
        op: defaultOp,
        value: getDefaultValueForOperator(firstField, defaultOp),
        includeDescendants: Boolean(firstField.supportsDescendants),
      });
    }
    onChange({
      ...value,
      rules: [...value.rules, group],
    });
  };

  const renderValueControl = (
    rule: ReportFilterLeafRule,
    field: ReportFieldMeta,
  ) => {
    if (NO_VALUE_OPERATORS.has(rule.op)) {
      return (
        <span className="flex h-8 items-center text-xs text-muted-foreground">
          {intl.formatMessage({ id: 'reports.pivot.filter.noValueNeeded' })}
        </span>
      );
    }

    if (field.dataType === 'boolean') {
      return (
        <OptionSelect
          ariaLabel={intl.formatMessage({ id: field.labelKey })}
          options={booleanOptions}
          value={rule.value === false ? 'false' : 'true'}
          onValueChange={(next) =>
            updateRule(rule.id, { ...rule, value: next === 'true' })
          }
          disabled={disabled}
          size="md"
          clearable={false}
          searchable={false}
        />
      );
    }

    if (field.dataType === 'enum' && field.options) {
      const opts: MultiSelectOption[] = field.options.map((opt) => ({
        value: opt.value,
        label: intl.formatMessage({ id: opt.labelKey }),
      }));
      if (MULTI_OPERATORS.has(rule.op)) {
        return (
          <MultiSelect
            ariaLabel={intl.formatMessage({ id: field.labelKey })}
            options={opts}
            value={Array.isArray(rule.value) ? (rule.value as string[]) : []}
            onChange={(values) =>
              updateRule(rule.id, { ...rule, value: values })
            }
            disabled={disabled}
            size="md"
            showSelectedOptionWrapper
            selectedOptionsLayout="fit"
            className="min-w-0"
          />
        );
      }
      return (
        <OptionSelect
          ariaLabel={intl.formatMessage({ id: field.labelKey })}
          options={opts}
          value={typeof rule.value === 'string' ? rule.value : ''}
          onValueChange={(next) =>
            updateRule(rule.id, { ...rule, value: next })
          }
          disabled={disabled}
          size="md"
          clearable={false}
          searchable={false}
        />
      );
    }

    if (field.dataType === 'uuid' && field.selector) {
      const entry = selectorOptions[field.selector];
      const opts = entry?.options ?? [];
      const control = MULTI_OPERATORS.has(rule.op) ? (
        <MultiSelect
          ariaLabel={intl.formatMessage({ id: field.labelKey })}
          options={opts}
          value={Array.isArray(rule.value) ? (rule.value as string[]) : []}
          onChange={(values) => updateRule(rule.id, { ...rule, value: values })}
          disabled={disabled}
          loading={entry?.loading}
          size="md"
          showSelectedOptionWrapper
          selectedOptionsLayout="fit"
          className="min-w-0"
        />
      ) : (
        <OptionSelect
          ariaLabel={intl.formatMessage({ id: field.labelKey })}
          options={opts}
          value={typeof rule.value === 'string' ? rule.value : ''}
          onValueChange={(next) =>
            updateRule(rule.id, { ...rule, value: next })
          }
          disabled={disabled}
          loading={entry?.loading}
          size="md"
          searchable
        />
      );

      if (!field.supportsDescendants) return control;
      return (
        <div className="flex min-w-0 flex-col gap-1.5">
          {control}
          <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <Checkbox
              checked={Boolean(rule.includeDescendants)}
              onCheckedChange={(checked) =>
                updateRule(rule.id, {
                  ...rule,
                  includeDescendants: checked === true,
                })
              }
              disabled={disabled}
            />
            <span>
              {intl.formatMessage({
                id: 'reports.pivot.filter.includeDescendants',
              })}
            </span>
          </label>
        </div>
      );
    }

    if (field.dataType === 'date' || field.dataType === 'datetime') {
      if (rule.op === 'between') {
        const pair = Array.isArray(rule.value) ? rule.value : ['', ''];
        const from = typeof pair[0] === 'string' ? pair[0] : '';
        const to = typeof pair[1] === 'string' ? pair[1] : '';
        return (
          <div className="grid min-w-0 grid-cols-2 gap-1.5">
            <DatePickerInput
              aria-label={intl.formatMessage({
                id: 'reports.pivot.filter.from',
              })}
              value={from}
              onChange={(next) =>
                updateRule(rule.id, {
                  ...rule,
                  value: [typeof next === 'string' ? next : '', to],
                })
              }
              valueMode="iso-date"
              variant="md"
              calendarLabel={intl.formatMessage({ id: field.labelKey })}
              disabled={disabled}
              className="min-w-0"
            />
            <DatePickerInput
              aria-label={intl.formatMessage({ id: 'reports.pivot.filter.to' })}
              value={to}
              onChange={(next) =>
                updateRule(rule.id, {
                  ...rule,
                  value: [from, typeof next === 'string' ? next : ''],
                })
              }
              valueMode="iso-date"
              variant="md"
              calendarLabel={intl.formatMessage({ id: field.labelKey })}
              disabled={disabled}
              className="min-w-0"
            />
          </div>
        );
      }
      return (
        <DatePickerInput
          aria-label={intl.formatMessage({ id: field.labelKey })}
          value={typeof rule.value === 'string' ? rule.value : ''}
          onChange={(next) =>
            updateRule(rule.id, {
              ...rule,
              value: typeof next === 'string' ? next : '',
            })
          }
          valueMode="iso-date"
          variant="md"
          calendarLabel={intl.formatMessage({ id: field.labelKey })}
          disabled={disabled}
          className="min-w-0"
        />
      );
    }

    if (field.dataType === 'number') {
      if (rule.op === 'between') {
        const pair = Array.isArray(rule.value) ? rule.value : ['', ''];
        return (
          <div className="grid min-w-0 grid-cols-2 gap-1.5">
            <Input
              type="number"
              variant="md"
              aria-label={intl.formatMessage({
                id: 'reports.pivot.filter.min',
              })}
              value={
                pair[0] === undefined || pair[0] === null ? '' : String(pair[0])
              }
              onChange={(e) =>
                updateRule(rule.id, {
                  ...rule,
                  value: [e.target.value, pair[1] ?? ''],
                })
              }
              disabled={disabled}
            />
            <Input
              type="number"
              variant="md"
              aria-label={intl.formatMessage({
                id: 'reports.pivot.filter.max',
              })}
              value={
                pair[1] === undefined || pair[1] === null ? '' : String(pair[1])
              }
              onChange={(e) =>
                updateRule(rule.id, {
                  ...rule,
                  value: [pair[0] ?? '', e.target.value],
                })
              }
              disabled={disabled}
            />
          </div>
        );
      }
      return (
        <Input
          type="number"
          variant="md"
          aria-label={intl.formatMessage({ id: field.labelKey })}
          value={
            rule.value === undefined || rule.value === null
              ? ''
              : String(rule.value)
          }
          onChange={(e) =>
            updateRule(rule.id, { ...rule, value: e.target.value })
          }
          disabled={disabled}
        />
      );
    }

    return (
      <Input
        type="text"
        variant="md"
        aria-label={intl.formatMessage({ id: field.labelKey })}
        value={typeof rule.value === 'string' ? rule.value : ''}
        onChange={(e) =>
          updateRule(rule.id, { ...rule, value: e.target.value })
        }
        disabled={disabled}
      />
    );
  };

  return (
    <div
      className={
        depth > 0
          ? 'flex flex-col gap-2 rounded-md border border-border bg-muted/30 p-2.5'
          : 'flex flex-col gap-2.5'
      }
    >
      {value.rules.length === 0 ? (
        <p className="text-xs text-muted-foreground">
          {intl.formatMessage({ id: 'reports.pivot.filter.empty' })}
        </p>
      ) : (
        value.rules.map((item, idx) => {
          const isNested = isReportFilterGroup(item);
          return (
            <div key={item.id} className="flex items-start gap-2">
              <div className="w-[72px] shrink-0 pt-0.5">
                {idx === 0 ? (
                  <span className="flex h-8 items-center justify-end pr-2 text-xs font-medium text-muted-foreground">
                    {intl.formatMessage({ id: 'reports.pivot.filter.where' })}
                  </span>
                ) : idx === 1 ? (
                  <OptionSelect
                    ariaLabel={intl.formatMessage({
                      id: 'reports.pivot.filter.conjunction',
                    })}
                    options={conjunctionOptions}
                    value={value.conjunction}
                    onValueChange={(next) =>
                      onChange({
                        ...value,
                        conjunction: (next === 'or'
                          ? 'or'
                          : 'and') as ReportFilterConjunction,
                      })
                    }
                    disabled={disabled}
                    size="md"
                    clearable={false}
                    searchable={false}
                  />
                ) : (
                  <span className="flex h-8 items-center justify-end pr-2 text-xs text-muted-foreground">
                    {intl.formatMessage({
                      id:
                        value.conjunction === 'or'
                          ? 'reports.pivot.filter.or'
                          : 'reports.pivot.filter.and',
                    })}
                  </span>
                )}
              </div>

              {isNested ? (
                <div className="flex min-w-0 flex-1 items-start gap-1.5">
                  <div className="min-w-0 flex-1">
                    <NotionFilterBuilder
                      dataset={dataset}
                      value={item}
                      onChange={(nextGroup) => updateRule(item.id, nextGroup)}
                      disabled={disabled}
                      depth={depth + 1}
                    />
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-8 shrink-0 text-muted-foreground hover:text-destructive"
                    aria-label={intl.formatMessage({
                      id: 'reports.pivot.filter.removeGroup',
                    })}
                    disabled={disabled}
                    onClick={() => removeRule(item.id)}
                  >
                    <Trash2 aria-hidden="true" className="size-4" />
                  </Button>
                </div>
              ) : (
                (() => {
                  const field = fieldMap.get(item.field) ?? filterableFields[0];
                  if (!field) return null;
                  const opOptions: SelectOption[] = field.operators.map(
                    (op) => ({
                      value: op,
                      label: intl.formatMessage({
                        id: `reports.pivot.filter.op.${op}`,
                      }),
                    }),
                  );
                  return (
                    <div className="grid min-w-0 flex-1 grid-cols-[minmax(140px,1fr)_minmax(120px,0.8fr)_minmax(180px,1.5fr)_auto] items-start gap-2">
                      <OptionSelect
                        ariaLabel={intl.formatMessage({
                          id: 'reports.pivot.filter.field',
                        })}
                        options={fieldSelectOptions}
                        value={item.field}
                        onValueChange={(nextFieldId) => {
                          const nextField = fieldMap.get(nextFieldId);
                          if (!nextField) return;
                          const nextOp = getDefaultOperatorForField(nextField);
                          updateRule(item.id, {
                            ...item,
                            field: nextField.id,
                            op: nextOp,
                            value: getDefaultValueForOperator(
                              nextField,
                              nextOp,
                            ),
                            includeDescendants: Boolean(
                              nextField.supportsDescendants,
                            ),
                          });
                        }}
                        disabled={disabled}
                        size="md"
                        clearable={false}
                        searchable
                      />
                      <OptionSelect
                        ariaLabel={intl.formatMessage({
                          id: 'reports.pivot.filter.operator',
                        })}
                        options={opOptions}
                        value={item.op}
                        onValueChange={(nextOp) => {
                          const typedOp = nextOp as ReportFilterOperator;
                          updateRule(item.id, {
                            ...item,
                            op: typedOp,
                            value: getDefaultValueForOperator(field, typedOp),
                          });
                        }}
                        disabled={disabled}
                        size="md"
                        clearable={false}
                        searchable={false}
                      />
                      <div className="min-w-0">
                        {renderValueControl(item, field)}
                      </div>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="size-8 shrink-0 text-muted-foreground hover:text-destructive"
                        aria-label={intl.formatMessage({
                          id: 'reports.pivot.filter.removeRule',
                        })}
                        disabled={disabled}
                        onClick={() => removeRule(item.id)}
                      >
                        <Trash2 aria-hidden="true" className="size-4" />
                      </Button>
                    </div>
                  );
                })()
              )}
            </div>
          );
        })
      )}

      <div className="flex flex-wrap items-center gap-2 pt-1">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={
            disabled || value.rules.length >= dataset.limits.maxFilterRules
          }
          onClick={addLeafRule}
        >
          <Plus aria-hidden="true" className="size-3.5" />
          {intl.formatMessage({ id: 'reports.pivot.filter.addRule' })}
        </Button>
        {depth === 0 ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={disabled}
            onClick={addNestedGroup}
          >
            <FolderPlus aria-hidden="true" className="size-3.5" />
            {intl.formatMessage({ id: 'reports.pivot.filter.addGroup' })}
          </Button>
        ) : null}
        {depth === 0 && value.rules.length > 0 ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="ms-auto text-muted-foreground hover:text-destructive"
            disabled={disabled}
            onClick={() =>
              onChange({
                ...value,
                rules: [],
              })
            }
          >
            {intl.formatMessage({ id: 'reports.pivot.filter.clearAll' })}
          </Button>
        ) : null}
      </div>
    </div>
  );
}
