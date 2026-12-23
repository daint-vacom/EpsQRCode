import { formatDate, formatDateTime } from '@/lib/date';

export type ReportMode = 'pivot' | 'group' | 'detail';
export type ReportDataType =
  'text' | 'number' | 'date' | 'datetime' | 'boolean' | 'enum' | 'uuid';
export type ReportTimeGrain = 'day' | 'month' | 'quarter' | 'year';
export type ReportFilterConjunction = 'and' | 'or';
export type ReportFilterOperator =
  | 'eq'
  | 'neq'
  | 'in'
  | 'notIn'
  | 'contains'
  | 'notContains'
  | 'startsWith'
  | 'gt'
  | 'gte'
  | 'lt'
  | 'lte'
  | 'between'
  | 'before'
  | 'after'
  | 'isEmpty'
  | 'isNotEmpty';
export type ReportSortDirection = 'asc' | 'desc';
export type ReportMeasureFormat = 'number' | 'currency';

export interface ReportFieldOption {
  value: string;
  labelKey: string;
}

export interface ReportFieldCapabilities {
  detail: boolean;
  dimension: boolean;
  columnPivot: boolean;
  filter: boolean;
  sort: boolean;
}

export interface ReportFieldMeta {
  id: string;
  labelField?: string;
  labelKey: string;
  groupKey: string;
  dataType: ReportDataType;
  format?: ReportMeasureFormat;
  selector?:
    | 'materialGroup'
    | 'materialModel'
    | 'epsDepartment'
    | 'custodian'
    | 'capitalSource';
  supportsDescendants?: boolean;
  timeGrains?: ReportTimeGrain[];
  options?: ReportFieldOption[];
  capabilities: ReportFieldCapabilities;
  operators: ReportFilterOperator[];
}

export interface ReportMeasureMeta {
  id: string;
  labelKey: string;
  format: ReportMeasureFormat;
  default?: boolean;
}

export interface ReportDatasetLimits {
  maxRowDimensions: number;
  maxColumnPivotValues: number;
  maxMeasures: number;
  maxSortRules: number;
  maxFilterRules: number;
  defaultPageSize: number;
  maxPageSize: number;
  maxGroups: number;
}

export interface ReportDatasetMeta {
  id: string;
  labelKey: string;
  defaultMode: ReportMode;
  limits: ReportDatasetLimits;
  fields: ReportFieldMeta[];
  measures: ReportMeasureMeta[];
}

export interface ReportCatalog {
  version: number;
  datasets: ReportDatasetMeta[];
}

export interface ReportFilterLeafRule {
  id: string;
  field: string;
  op: ReportFilterOperator;
  value?: unknown;
  includeDescendants?: boolean;
}

export interface ReportFilterGroup {
  id: string;
  conjunction: ReportFilterConjunction;
  rules: Array<ReportFilterLeafRule | ReportFilterGroup>;
}

export function isReportFilterGroup(
  item: ReportFilterLeafRule | ReportFilterGroup,
): item is ReportFilterGroup {
  return 'rules' in item;
}

export interface ReportDimensionInput {
  field: string;
  timeGrain?: ReportTimeGrain;
}

export interface ReportSortRule {
  id: string;
  target: 'dimension' | 'measure';
  field: string;
  dir: ReportSortDirection;
}

export interface ReportQueryInput {
  dataset: string;
  mode: ReportMode;
  columns: string[];
  rowDimensions: ReportDimensionInput[];
  columnDimension: ReportDimensionInput | null;
  measures: string[];
  filter: ReportFilterGroup;
  sort: ReportSortRule[];
  pagination: {
    page: number;
    pageSize: number;
  };
  options: {
    includeTotals: boolean;
    includeNullBucket: boolean;
  };
}

/** Saved payload stored in `saved_views.config.filters`. */
export interface PivotReportSavedFilters {
  dataset: string;
  mode: ReportMode;
  columns: string[];
  rowDimensions: ReportDimensionInput[];
  columnDimension: ReportDimensionInput | null;
  measures: string[];
  filter: ReportFilterGroup;
  sort: ReportSortRule[];
  pageSize: number;
  includeTotals: boolean;
  includeNullBucket: boolean;
}

export interface ReportColumnResultMeta {
  id: string;
  labelField?: string;
  timeGrain?: ReportTimeGrain;
  role: 'field' | 'dimension' | 'measure';
  dataType?: ReportDataType;
  format?: ReportMeasureFormat;
}

export interface ReportMeta {
  truncated: boolean;
  columnPivotTruncated: boolean;
  executedAt: Date | string;
}

export interface ReportDetailResult {
  dataset: string;
  mode: 'detail';
  columns: ReportColumnResultMeta[];
  rows: Record<string, unknown>[];
  totals: null;
  pagination: {
    page: number;
    pageSize: number;
    total: number;
  };
  meta: ReportMeta;
}

export interface ReportGroupResult {
  dataset: string;
  mode: 'group';
  columns: ReportColumnResultMeta[];
  rows: Record<string, unknown>[];
  totals: Record<string, number | null> | null;
  pagination: {
    page: number;
    pageSize: number;
    total: number;
  };
  meta: ReportMeta;
}

export interface ReportPivotColumn {
  key: string;
  label: string;
}

export interface ReportPivotRow {
  dimensions: Record<string, string>;
  cells: Record<string, Record<string, number | null>>;
  rowTotals: Record<string, number | null>;
}

export interface ReportPivotResult {
  dataset: string;
  mode: 'pivot';
  rowDimensions: ReportColumnResultMeta[];
  pivotDimension: {
    id: string;
    labelField?: string;
    timeGrain?: ReportTimeGrain;
    dataType?: ReportDataType;
  };
  pivotColumns: ReportPivotColumn[];
  measures: ReportColumnResultMeta[];
  rows: ReportPivotRow[];
  columnTotals: Record<string, Record<string, number | null>>;
  grandTotals: Record<string, number | null>;
  meta: ReportMeta;
}

export type ReportResult =
  ReportDetailResult | ReportGroupResult | ReportPivotResult;

export const PIVOT_REPORT_SAVED_VIEW_RESOURCE = 'pivot_report:materials';

let nextLocalId = 0;
export function createLocalReportId(prefix: string): string {
  nextLocalId += 1;
  return `${prefix}-${Date.now()}-${nextLocalId}`;
}

export function createEmptyFilterGroup(
  conjunction: ReportFilterConjunction = 'and',
): ReportFilterGroup {
  return {
    id: createLocalReportId('grp'),
    conjunction,
    rules: [],
  };
}

export function createDefaultReportQuery(
  dataset = 'materials',
): ReportQueryInput {
  return {
    dataset,
    mode: 'pivot',
    columns: [
      'code',
      'displayName',
      'orgDepartmentId',
      'rootGroupId',
      'assetType',
      'condition',
      'status',
      'effectiveUnitPrice',
      'placedIntoServiceDate',
    ],
    rowDimensions: [{ field: 'orgDepartmentId' }],
    columnDimension: { field: 'assetType' },
    measures: ['materialCount', 'totalValue'],
    filter: createEmptyFilterGroup('and'),
    sort: [
      {
        id: 'default-sort-1',
        target: 'measure',
        field: 'materialCount',
        dir: 'desc',
      },
    ],
    pagination: { page: 1, pageSize: 50 },
    options: { includeTotals: true, includeNullBucket: true },
  };
}

export function countFilterLeafRules(group: ReportFilterGroup): number {
  let count = 0;
  for (const item of group.rules) {
    if (isReportFilterGroup(item)) {
      count += countFilterLeafRules(item);
    } else if (item.field) {
      count += 1;
    }
  }
  return count;
}

function isRuleComplete(rule: ReportFilterLeafRule): boolean {
  if (!rule.field || !rule.op) return false;
  if (rule.op === 'isEmpty' || rule.op === 'isNotEmpty') return true;
  if (rule.value === undefined || rule.value === null) return false;
  if (typeof rule.value === 'string') return rule.value.trim().length > 0;
  if (Array.isArray(rule.value)) {
    if (rule.op === 'between') {
      return rule.value.some(
        (v) => v !== undefined && v !== null && String(v).trim().length > 0,
      );
    }
    return rule.value.length > 0;
  }
  return true;
}

/** Strips incomplete draft filter rows before sending to the API. */
export function sanitizeFilterGroupForQuery(group: ReportFilterGroup): {
  conjunction: ReportFilterConjunction;
  rules: unknown[];
} {
  const rules: unknown[] = [];
  for (const item of group.rules) {
    if (isReportFilterGroup(item)) {
      const sanitized = sanitizeFilterGroupForQuery(item);
      if (sanitized.rules.length > 0) rules.push(sanitized);
    } else if (isRuleComplete(item)) {
      rules.push({
        field: item.field,
        op: item.op,
        ...(item.op === 'isEmpty' || item.op === 'isNotEmpty'
          ? {}
          : { value: item.value }),
        ...(item.includeDescendants ? { includeDescendants: true } : {}),
      });
    }
  }
  return { conjunction: group.conjunction, rules };
}

export function buildReportQueryPayload(
  query: ReportQueryInput,
): Record<string, unknown> {
  return {
    dataset: query.dataset,
    mode: query.mode,
    columns: query.mode === 'detail' ? query.columns : [],
    rowDimensions: query.mode === 'detail' ? [] : query.rowDimensions,
    columnDimension: query.mode === 'pivot' ? query.columnDimension : null,
    measures: query.mode === 'detail' ? [] : query.measures,
    filter: sanitizeFilterGroupForQuery(query.filter),
    sort: query.sort.map(({ target, field, dir }) => ({ target, field, dir })),
    pagination: query.pagination,
    options: query.options,
  };
}

export function toSavedFilters(
  query: ReportQueryInput,
): PivotReportSavedFilters {
  return {
    dataset: query.dataset,
    mode: query.mode,
    columns: query.columns,
    rowDimensions: query.rowDimensions,
    columnDimension: query.columnDimension,
    measures: query.measures,
    filter: query.filter,
    sort: query.sort,
    pageSize: query.pagination.pageSize,
    includeTotals: query.options.includeTotals,
    includeNullBucket: query.options.includeNullBucket,
  };
}

export function fromSavedFilters(
  saved: Partial<PivotReportSavedFilters> | undefined,
): ReportQueryInput {
  const fallback = createDefaultReportQuery(saved?.dataset ?? 'materials');
  if (!saved) return fallback;
  return {
    dataset: saved.dataset || fallback.dataset,
    mode: saved.mode ?? fallback.mode,
    columns:
      Array.isArray(saved.columns) && saved.columns.length > 0
        ? saved.columns
        : fallback.columns,
    rowDimensions: Array.isArray(saved.rowDimensions)
      ? saved.rowDimensions
      : fallback.rowDimensions,
    columnDimension:
      saved.columnDimension !== undefined
        ? saved.columnDimension
        : fallback.columnDimension,
    measures:
      Array.isArray(saved.measures) && saved.measures.length > 0
        ? saved.measures
        : fallback.measures,
    filter:
      saved.filter && Array.isArray(saved.filter.rules)
        ? saved.filter
        : fallback.filter,
    sort: Array.isArray(saved.sort) ? saved.sort : fallback.sort,
    pagination: {
      page: 1,
      pageSize: saved.pageSize ?? fallback.pagination.pageSize,
    },
    options: {
      includeTotals: saved.includeTotals ?? fallback.options.includeTotals,
      includeNullBucket:
        saved.includeNullBucket ?? fallback.options.includeNullBucket,
    },
  };
}

export function formatReportMeasureValue(
  value: number | null | undefined,
  format: ReportMeasureFormat | undefined,
): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '—';
  if (format === 'currency') {
    return `${new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 0 }).format(value)} đ`;
  }
  return new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2 }).format(
    value,
  );
}

export function formatReportCellScalar(
  value: unknown,
  dataType: ReportDataType | undefined,
  format?: ReportMeasureFormat,
): string {
  if (
    value === null ||
    value === undefined ||
    value === '' ||
    value === '__null__'
  ) {
    return '—';
  }
  if (dataType === 'date') {
    return typeof value === 'string' || value instanceof Date
      ? formatDate(value)
      : String(value);
  }
  if (dataType === 'datetime') {
    return typeof value === 'string' || value instanceof Date
      ? formatDateTime(value)
      : String(value);
  }
  if (dataType === 'number') {
    return formatReportMeasureValue(Number(value), format);
  }
  return String(value);
}

export function getDefaultOperatorForField(
  field: ReportFieldMeta,
): ReportFilterOperator {
  if (field.operators.length === 0) return 'eq';
  if (field.dataType === 'text' && field.operators.includes('contains')) {
    return 'contains';
  }
  if (
    (field.dataType === 'enum' || field.dataType === 'uuid') &&
    field.operators.includes('in')
  ) {
    return 'in';
  }
  if (
    (field.dataType === 'date' || field.dataType === 'datetime') &&
    field.operators.includes('between')
  ) {
    return 'between';
  }
  return field.operators[0];
}
