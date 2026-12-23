import { useMemo } from 'react';
import {
  MaterialAssetTypeBadge,
  MaterialConditionBadge,
  MaterialStatusBadge,
} from '@/project/materials/components/material-value-badges';
import {
  getCoreRowModel,
  useReactTable,
  type ColumnDef,
  type PaginationState,
} from '@tanstack/react-table';
import { useIntl } from 'react-intl';
import { DataGrid } from '@/components/ui/data-grid';
import { DataGridPagination } from '@/components/ui/data-grid-pagination';
import { DataGridTable } from '@/components/ui/data-grid-table';
import {
  formatReportCellScalar,
  type ReportDatasetMeta,
  type ReportDetailResult,
} from '../model/pivot-report';

interface PivotDetailTableProps {
  dataset: ReportDatasetMeta;
  result: ReportDetailResult;
  isFetching?: boolean;
  onPaginationChange: (page: number, pageSize: number) => void;
}

export function PivotDetailTable({
  dataset,
  result,
  isFetching = false,
  onPaginationChange,
}: PivotDetailTableProps) {
  const intl = useIntl();

  const fieldMetaMap = useMemo(
    () => new Map(dataset.fields.map((f) => [f.id, f])),
    [dataset.fields],
  );

  const columns = useMemo<ColumnDef<Record<string, unknown>>[]>(
    () =>
      result.columns.map((col) => {
        const meta = fieldMetaMap.get(col.id);
        const header = meta
          ? intl.formatMessage({ id: meta.labelKey })
          : col.id;

        return {
          id: col.id,
          header,
          meta: { headerTitle: header },
          cell: ({ row }) => {
            const raw = col.labelField
              ? row.original[col.labelField]
              : row.original[col.id];

            if (col.id === 'condition') {
              return (
                <MaterialConditionBadge
                  value={typeof raw === 'string' ? raw : null}
                />
              );
            }
            if (col.id === 'status') {
              return (
                <MaterialStatusBadge
                  value={typeof raw === 'string' ? raw : null}
                />
              );
            }
            if (col.id === 'assetType') {
              return (
                <MaterialAssetTypeBadge
                  value={typeof raw === 'string' ? raw : null}
                  size="sm"
                  showEmpty
                />
              );
            }
            if (meta?.dataType === 'boolean') {
              if (raw === null || raw === undefined) return '—';
              const flag = raw === true || raw === 'true';
              return intl.formatMessage({
                id: flag
                  ? 'reports.pivot.boolean.true'
                  : 'reports.pivot.boolean.false',
              });
            }
            if (meta?.options && typeof raw === 'string') {
              const opt = meta.options.find((o) => o.value === raw);
              if (opt) return intl.formatMessage({ id: opt.labelKey });
            }
            const formatted = formatReportCellScalar(
              raw,
              col.dataType ?? meta?.dataType,
              meta?.format,
            );
            if (meta?.dataType === 'number') {
              return (
                <span className="block text-end tabular-nums">{formatted}</span>
              );
            }
            return formatted;
          },
        };
      }),
    [fieldMetaMap, intl, result.columns],
  );

  const pagination: PaginationState = {
    pageIndex: Math.max(0, result.pagination.page - 1),
    pageSize: result.pagination.pageSize,
  };
  const pageCount = Math.max(
    1,
    Math.ceil(result.pagination.total / result.pagination.pageSize),
  );

  const table = useReactTable({
    data: result.rows,
    columns,
    pageCount,
    state: { pagination },
    manualPagination: true,
    onPaginationChange: (updater) => {
      const next =
        typeof updater === 'function' ? updater(pagination) : updater;
      onPaginationChange(next.pageIndex + 1, next.pageSize);
    },
    getCoreRowModel: getCoreRowModel(),
  });

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-md border border-border bg-card">
      <DataGrid
        table={table}
        recordCount={result.pagination.total}
        isLoading={false}
        isFetching={isFetching}
        emptyMessage={intl.formatMessage({ id: 'reports.pivot.empty.title' })}
      >
        <div className="min-h-0 flex-1 overflow-auto">
          <DataGridTable />
        </div>
        <div className="shrink-0 border-t border-border px-3 py-2">
          <DataGridPagination sizes={[25, 50, 100, 200]} />
        </div>
      </DataGrid>
    </div>
  );
}
