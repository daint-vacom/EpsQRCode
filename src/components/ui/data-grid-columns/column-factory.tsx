import type { ReactNode } from 'react';
import type {
  CellContext,
  ColumnDef,
  HeaderContext,
} from '@tanstack/react-table';
import { formatDate, formatDateTime, type DateInput } from '@/lib/date';
import {
  formatCurrency,
  formatNumber,
  formatPercent,
  type NumberFormatters,
} from '@/lib/format';
import { cn } from '@/lib/utils';
import { Checkbox } from '@/components/ui/checkbox';
import { DataGridColumnHeader } from '@/components/ui/data-grid-column-header';
import { RelativeTime } from '@/components/ui/relative-time';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { StatusBadge, type StatusBadgeConfig } from './status-badge';

type ColumnId = string;

interface BaseColumnOptions<TRow extends object> {
  id: ColumnId;
  header: ReactNode;
  headerClassName?: string;
  headerFilter?: ReactNode;
  headerFilterActive?: boolean;
  cellClassName?: string;
  visibility?: boolean;
  enableSorting?: boolean;
  size?: number;
  minSize?: number;
  maxSize?: number;
  get?: (row: TRow) => unknown;
}

type AccessorColumnOptions<TRow extends object, TValue> = Omit<
  BaseColumnOptions<TRow>,
  'get'
> & {
  get: (row: TRow) => TValue;
};

interface TextColumnOptions<TRow extends object> extends AccessorColumnOptions<
  TRow,
  string | null | undefined
> {
  tooltipOnTruncate?: boolean;
}

interface NumberColumnOptions<
  TRow extends object,
> extends AccessorColumnOptions<TRow, number | null | undefined> {
  options?: Intl.NumberFormatOptions;
}

interface PercentColumnOptions<
  TRow extends object,
> extends AccessorColumnOptions<TRow, number | null | undefined> {
  fractionDigits?: number;
}

interface DateColumnOptions<TRow extends object> extends AccessorColumnOptions<
  TRow,
  DateInput
> {
  mode?: 'date' | 'datetime' | 'relative';
}

interface BadgeColumnOptions<
  TRow extends object,
  TStatus extends string,
> extends AccessorColumnOptions<TRow, TStatus | string | null | undefined> {
  config: StatusBadgeConfig<TStatus>;
  badgeSize?: 'sm' | 'md' | 'lg';
}

interface EditableSelectColumnOptions<
  TRow extends object,
> extends AccessorColumnOptions<TRow, string | null | undefined> {
  options: { value: string; label: string }[];
  onEdit: (row: TRow, value: string) => void;
  placeholder?: string;
}

interface ActionsColumnOptions<TRow extends object> extends Omit<
  BaseColumnOptions<TRow>,
  'id' | 'header' | 'get'
> {
  id?: ColumnId;
  header?: ReactNode;
  cell: (row: TRow) => ReactNode;
}

interface CustomColumnOptions<TRow extends object> extends Omit<
  BaseColumnOptions<TRow>,
  'get'
> {
  cell: (row: TRow, context: CellContext<TRow, unknown>) => ReactNode;
}

function renderHeader<TRow extends object>(
  title: ReactNode,
  visibility = true,
) {
  return function Header(context: HeaderContext<TRow, unknown>) {
    return (
      <DataGridColumnHeader
        column={context.column}
        title={typeof title === 'string' ? title : undefined}
        visibility={visibility}
      />
    );
  };
}

function createMeta<TRow extends object>({
  header,
  headerClassName,
  headerFilter,
  headerFilterActive,
  cellClassName,
}: {
  header: ReactNode;
  headerClassName?: string;
  headerFilter?: ReactNode;
  headerFilterActive?: boolean;
  cellClassName?: string;
}): ColumnDef<TRow>['meta'] {
  return {
    headerTitle: typeof header === 'string' ? header : undefined,
    headerClassName,
    headerFilter,
    headerFilterActive,
    cellClassName,
  };
}

function createAccessorColumn<TRow extends object, TValue>({
  id,
  header,
  get,
  headerClassName,
  headerFilter,
  headerFilterActive,
  cellClassName,
  visibility,
  enableSorting,
  size,
  minSize,
  maxSize,
  cell,
}: AccessorColumnOptions<TRow, TValue> & {
  cell: (value: TValue, context: CellContext<TRow, unknown>) => ReactNode;
}): ColumnDef<TRow> {
  return {
    id,
    accessorFn: get,
    header: renderHeader(header, visibility),
    cell: (context) => cell(get(context.row.original), context),
    enableSorting,
    size,
    minSize,
    maxSize,
    meta: createMeta({
      header,
      headerClassName,
      headerFilter,
      headerFilterActive,
      cellClassName,
    }),
  };
}

export function createColumnHelpers<TRow extends object>(
  formatters: Pick<
    NumberFormatters,
    'formatNumber' | 'formatCurrency' | 'formatPercent'
  > = {
    formatNumber,
    formatCurrency,
    formatPercent,
  },
) {
  return {
    text(options: TextColumnOptions<TRow>): ColumnDef<TRow> {
      return createAccessorColumn({
        ...options,
        cell: (value) => {
          const label = value ?? '';
          const content = (
            <span className="whitespace-normal break-words">{label}</span>
          );

          if (!options.tooltipOnTruncate || !label) {
            return content;
          }

          return (
            <Tooltip>
              <TooltipTrigger asChild>{content}</TooltipTrigger>
              <TooltipContent variant="light">{label}</TooltipContent>
            </Tooltip>
          );
        },
      });
    },

    number(options: NumberColumnOptions<TRow>): ColumnDef<TRow> {
      return createAccessorColumn({
        ...options,
        headerClassName: cn('text-right', options.headerClassName),
        cellClassName: cn('text-right tabular-nums', options.cellClassName),
        cell: (value) => formatters.formatNumber(value, options.options),
      });
    },

    currency(
      options: AccessorColumnOptions<TRow, number | null | undefined>,
    ): ColumnDef<TRow> {
      return createAccessorColumn({
        ...options,
        headerClassName: cn('text-right', options.headerClassName),
        cellClassName: cn('text-right tabular-nums', options.cellClassName),
        cell: (value) => formatters.formatCurrency(value),
      });
    },

    percent(options: PercentColumnOptions<TRow>): ColumnDef<TRow> {
      return createAccessorColumn({
        ...options,
        headerClassName: cn('text-right', options.headerClassName),
        cellClassName: cn('text-right tabular-nums', options.cellClassName),
        cell: (value) =>
          formatters.formatPercent(value, options.fractionDigits),
      });
    },

    date(options: DateColumnOptions<TRow>): ColumnDef<TRow> {
      return createAccessorColumn({
        ...options,
        cell: (value) => {
          if (options.mode === 'relative') {
            return <RelativeTime value={value} />;
          }

          if (options.mode === 'datetime') {
            return formatDateTime(value) || '—';
          }

          return formatDate(value) || '—';
        },
      });
    },

    badge<TStatus extends string>(
      options: BadgeColumnOptions<TRow, TStatus>,
    ): ColumnDef<TRow> {
      return createAccessorColumn({
        ...options,
        cell: (value) => (
          <StatusBadge
            status={value}
            config={options.config}
            size={options.badgeSize ?? 'md'}
          />
        ),
      });
    },

    editableSelect(
      options: EditableSelectColumnOptions<TRow>,
    ): ColumnDef<TRow> {
      return createAccessorColumn({
        ...options,
        cellClassName: cn('min-w-[160px]', options.cellClassName),
        cell: (value, context) => (
          <Select
            value={value ?? ''}
            onValueChange={(next) => options.onEdit(context.row.original, next)}
          >
            <SelectTrigger size="sm">
              <SelectValue placeholder={options.placeholder} />
            </SelectTrigger>
            <SelectContent>
              {options.options.map((opt) => (
                <SelectItem key={opt.value} value={opt.value}>
                  {opt.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ),
      });
    },

    index({
      id = 'index',
      header = 'STT',
      headerClassName,
      cellClassName,
      visibility,
      size,
    }: {
      id?: ColumnId;
      header?: ReactNode;
      headerClassName?: string;
      cellClassName?: string;
      visibility?: boolean;
      size?: number;
    } = {}): ColumnDef<TRow> {
      return {
        id,
        header: renderHeader<TRow>(header, visibility),
        cell: ({ row, table }) => {
          const pageIndex = table.getState().pagination?.pageIndex ?? 0;
          const pageSize = table.getState().pagination?.pageSize ?? 0;
          return pageIndex * pageSize + row.index + 1;
        },
        size,
        meta: createMeta({
          header,
          headerClassName: cn('text-right', headerClassName),
          cellClassName: cn('text-right tabular-nums', cellClassName),
        }),
      };
    },

    select(): ColumnDef<TRow> {
      return {
        id: 'select',
        header: ({ table }) => {
          const pageRows = table
            .getPaginationRowModel()
            .rows.filter((row) => row.getCanSelect());
          const allSelected =
            pageRows.length > 0 &&
            pageRows.every(
              (row) => row.getIsSelected() || row.getIsAllSubRowsSelected(),
            );
          const someSelected = pageRows.some(
            (row) =>
              row.getIsSelected() ||
              row.getIsSomeSelected() ||
              row.getIsAllSubRowsSelected(),
          );

          return (
            <Checkbox
              checked={
                allSelected ? true : someSelected ? 'indeterminate' : false
              }
              onCheckedChange={(value) =>
                table.toggleAllPageRowsSelected(!!value)
              }
              aria-label="Chọn tất cả"
              size="sm"
            />
          );
        },
        cell: ({ row, table }) => (
          <Checkbox
            checked={
              row.getIsSelected() || row.getIsAllSubRowsSelected()
                ? true
                : row.getIsSomeSelected()
                  ? 'indeterminate'
                  : false
            }
            disabled={!row.getCanSelect()}
            onCheckedChange={(value) => {
              const selected = !!value;
              if (row.subRows.length === 0) {
                row.toggleSelected(selected);
                return;
              }

              table.setRowSelection((current) => {
                const next = { ...current };
                for (const leafRow of row.getLeafRows()) {
                  if (!leafRow.getCanSelect()) continue;
                  if (selected) next[leafRow.id] = true;
                  else delete next[leafRow.id];
                }
                if (row.getCanSelect()) {
                  if (selected) next[row.id] = true;
                  else delete next[row.id];
                }
                return next;
              });
            }}
            aria-label="Chọn dòng"
            size="sm"
          />
        ),
        enableSorting: false,
        enableHiding: false,
        size: 44,
        meta: createMeta({
          header: '',
          headerClassName: 'w-[44px] max-w-[44px]',
          cellClassName: 'w-[44px] max-w-[44px]',
        }),
      };
    },

    actions(options: ActionsColumnOptions<TRow>): ColumnDef<TRow> {
      const header = options.header ?? 'Thao tác';

      return {
        id: options.id ?? 'actions',
        header: renderHeader<TRow>(header, options.visibility),
        cell: ({ row }) => options.cell(row.original),
        enableSorting: false,
        enableHiding: false,
        size: options.size,
        minSize: options.minSize,
        maxSize: options.maxSize,
        meta: createMeta({
          header,
          headerClassName: options.headerClassName,
          // Keep action sizing independent of DataGrid density. The action
          // width helper reserves the compact 20px horizontal cell padding.
          cellClassName: cn('text-right', options.cellClassName, 'px-2.5'),
        }),
      };
    },

    custom(options: CustomColumnOptions<TRow>): ColumnDef<TRow> {
      return {
        id: options.id,
        header: renderHeader<TRow>(options.header, options.visibility),
        cell: (context) => options.cell(context.row.original, context),
        enableSorting: options.enableSorting,
        size: options.size,
        minSize: options.minSize,
        maxSize: options.maxSize,
        meta: createMeta(options),
      };
    },
  };
}
