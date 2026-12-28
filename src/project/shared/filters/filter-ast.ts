import {
  countFilterLeafRules,
  createEmptyFilterGroup,
  createLocalReportId,
  isReportFilterGroup,
  sanitizeFilterGroupForQuery,
  type ReportFilterConjunction,
  type ReportFilterGroup,
  type ReportFilterLeafRule,
  type ReportFilterOperator,
} from '@/project/reports/model/pivot-report';

export {
  countFilterLeafRules,
  createEmptyFilterGroup,
  createLocalReportId,
  isReportFilterGroup,
  sanitizeFilterGroupForQuery,
  type ReportFilterConjunction,
  type ReportFilterGroup,
  type ReportFilterLeafRule,
  type ReportFilterOperator,
};

export type ColumnFilterRangeValue =
  | readonly [
      string | number | null | undefined,
      string | number | null | undefined,
    ]
  | { min?: number; max?: number }
  | { from?: string; to?: string };

export type ColumnFilterScalarValue =
  string | number | boolean | null | undefined;

export type ColumnFilterValue =
  ColumnFilterScalarValue | readonly string[] | ColumnFilterRangeValue;

export interface SearchColumnFilterBinding {
  kind: 'search';
  /** Single whitelisted field ID or multiple field IDs combined with OR. */
  field: string | readonly string[];
  op?: 'contains' | 'startsWith' | 'eq';
}

export interface SelectColumnFilterBinding {
  kind: 'selectSearch';
  field: string;
  op?: 'eq' | 'neq';
  valueType?: 'string' | 'boolean' | 'number';
  includeDescendants?: boolean;
}

export interface MultiSelectColumnFilterBinding {
  kind: 'multiSelect';
  field: string;
  op?: 'in' | 'notIn';
  includeDescendants?: boolean;
}

export interface NumberRangeColumnFilterBinding {
  kind: 'numberRange';
  field: string;
}

export interface DateRangeColumnFilterBinding {
  kind: 'dateRange';
  field: string;
}

export interface CustomColumnFilterBinding<TValue = unknown> {
  kind: 'custom';
  isActive?: (value: TValue) => boolean;
  toRule: (
    value: TValue,
    ruleId: string,
  ) => ReportFilterLeafRule | ReportFilterGroup | null;
}

export type ColumnFilterBinding =
  | SearchColumnFilterBinding
  | SelectColumnFilterBinding
  | MultiSelectColumnFilterBinding
  | NumberRangeColumnFilterBinding
  | DateRangeColumnFilterBinding
  | CustomColumnFilterBinding;

export type ColumnFilterBindings = Record<string, ColumnFilterBinding>;

export type ColumnFilterValues<TBindings extends ColumnFilterBindings> = {
  [K in keyof TBindings]?: ColumnFilterValue;
};

function parseRangeValue(value: ColumnFilterValue): [string, string] | null {
  if (Array.isArray(value)) {
    const start =
      value[0] === null || value[0] === undefined
        ? ''
        : String(value[0]).trim();
    const end =
      value[1] === null || value[1] === undefined
        ? ''
        : String(value[1]).trim();
    if (!start && !end) return null;
    return [start, end];
  }

  if (typeof value === 'object' && value !== null) {
    const rawStart =
      'min' in value ? value.min : 'from' in value ? value.from : undefined;
    const rawEnd =
      'max' in value ? value.max : 'to' in value ? value.to : undefined;
    const start =
      rawStart === null || rawStart === undefined
        ? ''
        : String(rawStart).trim();
    const end =
      rawEnd === null || rawEnd === undefined ? '' : String(rawEnd).trim();
    if (!start && !end) return null;
    return [start, end];
  }

  return null;
}

function buildRangeRule(
  ruleId: string,
  field: string,
  value: ColumnFilterValue,
  parseEndpoint: (raw: string) => string | number | null,
): ReportFilterLeafRule | null {
  const range = parseRangeValue(value);
  if (!range) return null;
  const [rawStart, rawEnd] = range;
  const start = rawStart ? parseEndpoint(rawStart) : null;
  const end = rawEnd ? parseEndpoint(rawEnd) : null;

  if (start !== null && end !== null) {
    return { id: ruleId, field, op: 'between', value: [start, end] };
  }
  if (start !== null) {
    return { id: ruleId, field, op: 'gte', value: start };
  }
  if (end !== null) {
    return { id: ruleId, field, op: 'lte', value: end };
  }
  return null;
}

function coerceSelectValue(
  raw: ColumnFilterValue,
  valueType: SelectColumnFilterBinding['valueType'],
): string | number | boolean | null {
  if (raw === null || raw === undefined || Array.isArray(raw)) return null;
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return null;
    if (valueType === 'boolean') {
      if (trimmed === 'true') return true;
      if (trimmed === 'false') return false;
      return null;
    }
    if (valueType === 'number') {
      const parsed = Number(trimmed);
      return Number.isFinite(parsed) ? parsed : null;
    }
    return trimmed;
  }
  if (typeof raw === 'boolean' || typeof raw === 'number') {
    if (typeof raw === 'number' && !Number.isFinite(raw)) return null;
    return raw;
  }
  return null;
}

function compileBindingRule(
  columnId: string,
  binding: ColumnFilterBinding,
  value: ColumnFilterValue,
): ReportFilterLeafRule | ReportFilterGroup | null {
  const ruleId = `col:${columnId}`;

  switch (binding.kind) {
    case 'search': {
      if (typeof value !== 'string') return null;
      const trimmed = value.trim();
      if (!trimmed) return null;
      const op = binding.op ?? 'contains';
      if (Array.isArray(binding.field)) {
        const fields = binding.field.filter(Boolean);
        if (fields.length === 0) return null;
        if (fields.length === 1) {
          return { id: ruleId, field: fields[0], op, value: trimmed };
        }
        return {
          id: ruleId,
          conjunction: 'or',
          rules: fields.map((field) => ({
            id: `${ruleId}:${field}`,
            field,
            op,
            value: trimmed,
          })),
        };
      }
      return { id: ruleId, field: binding.field, op, value: trimmed };
    }

    case 'selectSearch': {
      const coerced = coerceSelectValue(value, binding.valueType);
      if (coerced === null) return null;
      return {
        id: ruleId,
        field: binding.field,
        op: binding.op ?? 'eq',
        value: coerced,
        ...(binding.includeDescendants ? { includeDescendants: true } : {}),
      };
    }

    case 'multiSelect': {
      if (!Array.isArray(value)) return null;
      const items = value
        .map((item) => (typeof item === 'string' ? item.trim() : ''))
        .filter(Boolean);
      if (items.length === 0) return null;
      return {
        id: ruleId,
        field: binding.field,
        op: binding.op ?? 'in',
        value: items,
        ...(binding.includeDescendants ? { includeDescendants: true } : {}),
      };
    }

    case 'numberRange': {
      return buildRangeRule(ruleId, binding.field, value, (raw) => {
        const parsed = Number(raw);
        return Number.isFinite(parsed) ? parsed : null;
      });
    }

    case 'dateRange': {
      return buildRangeRule(ruleId, binding.field, value, (raw) =>
        /^\d{4}-\d{2}-\d{2}$/.test(raw) ? raw : null,
      );
    }

    case 'custom': {
      return binding.toRule(value, ruleId);
    }
  }
}

export function buildColumnFilterAst<TBindings extends ColumnFilterBindings>(
  bindings: TBindings,
  values: ColumnFilterValues<TBindings>,
): ReportFilterGroup {
  const rules: Array<ReportFilterLeafRule | ReportFilterGroup> = [];

  for (const columnId of Object.keys(bindings)) {
    const binding = bindings[columnId];
    const value = values[columnId];
    if (value === undefined) continue;
    const compiled = compileBindingRule(columnId, binding, value);
    if (compiled) {
      rules.push(compiled);
    }
  }

  return {
    id: 'column-filters',
    conjunction: 'and',
    rules,
  };
}

export function countActiveColumnFilters<
  TBindings extends ColumnFilterBindings,
>(bindings: TBindings, values: ColumnFilterValues<TBindings>): number {
  let count = 0;

  for (const columnId of Object.keys(bindings)) {
    const binding = bindings[columnId];
    const value = values[columnId];
    if (value === undefined) continue;
    if (binding.kind === 'custom' && binding.isActive) {
      if (binding.isActive(value)) count += 1;
      continue;
    }
    if (compileBindingRule(columnId, binding, value)) {
      count += 1;
    }
  }

  return count;
}

/**
 * Combines multiple filter groups under a single root AND group.
 * Top-level AND groups are flattened onto the root to keep AST nesting depth
 * within backend limits (max depth 2 on `pivot_materials_compile_filter`).
 */
export function mergeFilterGroups(
  ...groups: Array<ReportFilterGroup | null | undefined>
): ReportFilterGroup {
  const rules: Array<ReportFilterLeafRule | ReportFilterGroup> = [];

  for (const group of groups) {
    if (!group || group.rules.length === 0) continue;
    if (group.conjunction === 'and') {
      rules.push(...group.rules);
    } else {
      rules.push(group);
    }
  }

  return {
    id: 'merged-filters',
    conjunction: 'and',
    rules,
  };
}
