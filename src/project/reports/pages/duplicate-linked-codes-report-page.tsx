import { useMemo, useState } from 'react';
import { ROUTES } from '@/constants/routes';
import { MATERIAL_MODEL_PERMISSION_CODES } from '@/project/material-models/model/material-model-permissions';
import { MATERIAL_PERMISSION_CODES } from '@/project/materials/model/material-permissions';
import {
  getCoreRowModel,
  getPaginationRowModel,
  useReactTable,
  type PaginationState,
} from '@tanstack/react-table';
import { ArrowLeft, ExternalLink, RefreshCw } from 'lucide-react';
import { useIntl } from 'react-intl';
import { useNavigate } from 'react-router-dom';
import { PROJECT_FEATURE_ICONS } from '@/config/project-feature-icons';
import { getApiErrorMessage } from '@/lib/errors';
import { cn } from '@/lib/utils';
import { useUser } from '@/providers/user-provider';
import { useWorkspace } from '@/providers/workspace-provider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardFooter, CardTable } from '@/components/ui/card';
import { DataGrid } from '@/components/ui/data-grid';
import { DataGridHeader } from '@/components/ui/data-grid-header';
import { DataGridHeaderMenu } from '@/components/ui/data-grid-header-menu';
import { DataGridPagination } from '@/components/ui/data-grid-pagination';
import { DataGridTable } from '@/components/ui/data-grid-table';
import { ErrorState } from '@/components/ui/error-state';
import { SearchInput } from '@/components/ui/inputs/search-input';
import { OptionSelect } from '@/components/ui/option-select';
import { PageHeader } from '@/components/ui/page-header';
import { ScrollArea, ScrollBar } from '@/components/ui/scroll-area';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { MaterialIdentity } from '@/components/material-identity';
import { DuplicateLinkedCodeDetailDialogShell } from '../components/duplicate-linked-code-detail-dialog-shell.generated';
import { useDuplicateLinkedCodesReportQuery } from '../hooks/use-duplicate-linked-codes-report';
import {
  EMPTY_DUPLICATE_LINKED_CODES_SUMMARY,
  type DuplicateLinkedCodeConflictScope,
  type DuplicateLinkedCodeGroup,
  type DuplicateLinkedCodesFilters,
} from '../model/duplicate-linked-codes-report';
import {
  DUPLICATE_LINKED_CODE_GROUP_COLUMN_PINNING,
  getDuplicateLinkedCodeEntityUrl,
  useDuplicateLinkedCodeGroupColumns,
} from '../table/duplicate-linked-code.columns.generated';

const DEFAULT_PAGE_SIZE = 25;
const TABLE_LAYOUT = {
  dense: true,
  fillColumn: { id: 'affectedRecords', minWidth: 320 },
};

const CONFLICT_SCOPES: readonly DuplicateLinkedCodeConflictScope[] = [
  'all',
  'within_record',
  'across_records',
  'mixed',
  'models_only',
  'materials_only',
];

export function DuplicateLinkedCodesReportPage() {
  const intl = useIntl();
  const navigate = useNavigate();
  const { hasPermission } = useUser();
  const { isPermissionsPending } = useWorkspace();
  const canView =
    hasPermission(MATERIAL_PERMISSION_CODES.view) ||
    hasPermission(MATERIAL_MODEL_PERMISSION_CODES.view);

  const [search, setSearch] = useState('');
  const [conflictScope, setConflictScope] =
    useState<DuplicateLinkedCodeConflictScope>('all');
  const [pagination, setPagination] = useState<PaginationState>({
    pageIndex: 0,
    pageSize: DEFAULT_PAGE_SIZE,
  });
  const [selectedGroup, setSelectedGroup] =
    useState<DuplicateLinkedCodeGroup | null>(null);

  const filters = useMemo<DuplicateLinkedCodesFilters>(
    () => ({
      search: search.trim() || undefined,
      conflictScope,
      page: pagination.pageIndex + 1,
      pageSize: pagination.pageSize,
    }),
    [conflictScope, pagination.pageIndex, pagination.pageSize, search],
  );

  const reportQuery = useDuplicateLinkedCodesReportQuery(
    filters,
    !isPermissionsPending && canView,
  );

  const summary =
    reportQuery.data?.summary ?? EMPTY_DUPLICATE_LINKED_CODES_SUMMARY;
  const items = reportQuery.data?.items ?? [];
  const total = reportQuery.data?.total ?? 0;
  const hasActiveFilters = Boolean(search.trim()) || conflictScope !== 'all';

  const scopeOptions = useMemo(
    () =>
      CONFLICT_SCOPES.map((scope) => ({
        value: scope,
        label: intl.formatMessage({
          id: `reports.duplicateLinkedCodes.scopes.${scope}`,
        }),
      })),
    [intl],
  );

  const columns = useDuplicateLinkedCodeGroupColumns({
    onView: setSelectedGroup,
  });

  const table = useReactTable({
    data: items,
    columns,
    getRowId: (row) => row.normalizedValue,
    getCoreRowModel: getCoreRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    manualPagination: true,
    rowCount: total,
    state: {
      pagination,
      columnPinning: DUPLICATE_LINKED_CODE_GROUP_COLUMN_PINNING,
    },
    onPaginationChange: setPagination,
  });

  const handleScopeChange = (nextScope: DuplicateLinkedCodeConflictScope) => {
    setConflictScope(nextScope);
    setPagination((current) =>
      current.pageIndex === 0 ? current : { ...current, pageIndex: 0 },
    );
  };

  const summaryCards: Array<{
    key: string;
    label: string;
    value: number;
    targetScope?: DuplicateLinkedCodeConflictScope;
    tone?: 'default' | 'warning' | 'destructive';
  }> = [
    {
      key: 'duplicateCodes',
      label: intl.formatMessage({
        id: 'reports.duplicateLinkedCodes.summary.duplicateCodes',
      }),
      value: summary.duplicateCodeCount,
      targetScope: 'all',
      tone: summary.duplicateCodeCount > 0 ? 'destructive' : 'default',
    },
    {
      key: 'withinRecord',
      label: intl.formatMessage({
        id: 'reports.duplicateLinkedCodes.summary.withinRecord',
      }),
      value: summary.withinRecordCodeCount,
      targetScope: 'within_record',
      tone: summary.withinRecordCodeCount > 0 ? 'warning' : 'default',
    },
    {
      key: 'acrossRecords',
      label: intl.formatMessage({
        id: 'reports.duplicateLinkedCodes.summary.acrossRecords',
      }),
      value: summary.acrossRecordsCodeCount,
      targetScope: 'across_records',
    },
    {
      key: 'mixed',
      label: intl.formatMessage({
        id: 'reports.duplicateLinkedCodes.summary.mixed',
      }),
      value: summary.mixedEntityCodeCount,
      targetScope: 'mixed',
    },
    {
      key: 'affectedModels',
      label: intl.formatMessage({
        id: 'reports.duplicateLinkedCodes.summary.affectedModels',
      }),
      value: summary.affectedModelCount,
    },
    {
      key: 'affectedMaterials',
      label: intl.formatMessage({
        id: 'reports.duplicateLinkedCodes.summary.affectedMaterials',
      }),
      value: summary.affectedMaterialCount,
    },
  ];

  const isLoading = isPermissionsPending || (canView && reportQuery.isPending);

  return (
    <div className="flex h-full min-h-0 flex-col gap-admin-page-section p-4 lg:p-5">
      <PageHeader
        leading={
          <Button
            type="button"
            variant="ghost"
            mode="icon"
            size="md"
            aria-label={intl.formatMessage({
              id: 'reports.duplicateLinkedCodes.back',
            })}
            onClick={() => navigate(ROUTES.PROJECT.REPORTS)}
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
          </Button>
        }
        title={intl.formatMessage({ id: 'reports.duplicateLinkedCodes.title' })}
        icon={PROJECT_FEATURE_ICONS.duplicateLinkedCodesReport}
        actions={
          <Button
            type="button"
            variant="outline"
            size="md"
            disabled={
              !canView || isPermissionsPending || reportQuery.isFetching
            }
            onClick={() => void reportQuery.refetch()}
          >
            <RefreshCw
              className={cn('size-4', reportQuery.isFetching && 'animate-spin')}
              aria-hidden="true"
            />
            {intl.formatMessage({
              id: 'reports.duplicateLinkedCodes.actions.refresh',
            })}
          </Button>
        }
      />

      {canView && !reportQuery.isError ? (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
          {summaryCards.map((card) => {
            const isActive =
              card.targetScope !== undefined &&
              conflictScope === card.targetScope;
            const content = (
              <>
                <span className="text-xs font-medium text-muted-foreground">
                  {card.label}
                </span>
                {isLoading ? (
                  <Skeleton className="mt-1.5 h-7 w-14 rounded" />
                ) : (
                  <span
                    className={cn(
                      'mt-1 block text-xl font-semibold tabular-nums',
                      card.tone === 'destructive'
                        ? 'text-destructive'
                        : card.tone === 'warning'
                          ? 'text-[var(--color-warning-accent,var(--color-amber-600))]'
                          : 'text-foreground',
                    )}
                  >
                    {card.value}
                  </span>
                )}
              </>
            );

            if (card.targetScope) {
              return (
                <button
                  key={card.key}
                  type="button"
                  onClick={() => handleScopeChange(card.targetScope!)}
                  className={cn(
                    'rounded-lg border bg-card px-4 py-3 text-left transition-colors hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                    isActive
                      ? 'border-primary ring-1 ring-primary/20'
                      : 'border-border',
                  )}
                >
                  {content}
                </button>
              );
            }

            return (
              <div
                key={card.key}
                className="rounded-lg border border-border bg-card px-4 py-3"
              >
                {content}
              </div>
            );
          })}
        </div>
      ) : null}

      <DataGrid
        table={table}
        recordCount={total}
        isLoading={isLoading}
        isFetching={reportQuery.isFetching}
        emptyMessage={intl.formatMessage({
          id: hasActiveFilters
            ? 'reports.duplicateLinkedCodes.empty.search'
            : 'reports.duplicateLinkedCodes.empty.list',
        })}
        tableLayout={TABLE_LAYOUT}
      >
        <Card className="min-h-[28rem] min-w-0 flex-1 overflow-hidden">
          <DataGridHeader
            variant="stats"
            recordCountLabel={intl.formatMessage({
              id: 'reports.duplicateLinkedCodes.list.recordCountLabel',
            })}
            stats={
              <div className="flex min-w-0 flex-wrap items-center gap-2">
                <SearchInput
                  aria-label={intl.formatMessage({
                    id: 'reports.duplicateLinkedCodes.filters.search',
                  })}
                  placeholder={intl.formatMessage({
                    id: 'reports.duplicateLinkedCodes.filters.search',
                  })}
                  value={search}
                  className="w-72 shrink-0"
                  onSearch={(value) => {
                    setSearch(value);
                    setPagination((current) =>
                      current.pageIndex === 0
                        ? current
                        : { ...current, pageIndex: 0 },
                    );
                  }}
                />
                <OptionSelect
                  value={conflictScope}
                  onChange={(value) =>
                    handleScopeChange(value as DuplicateLinkedCodeConflictScope)
                  }
                  options={scopeOptions}
                  ariaLabel={intl.formatMessage({
                    id: 'reports.duplicateLinkedCodes.filters.scope',
                  })}
                  searchable={false}
                  size="md"
                  className="w-48"
                  disabled={!canView || isPermissionsPending}
                />
              </div>
            }
            toolbar={<DataGridHeaderMenu table={table} />}
          />
          <CardTable className="min-h-0 flex-1">
            {!isPermissionsPending && !canView ? (
              <ErrorState
                title={intl.formatMessage({
                  id: 'reports.duplicateLinkedCodes.errors.loadTitle',
                })}
                description={intl.formatMessage({
                  id: 'reports.duplicateLinkedCodes.errors.authorization',
                })}
              />
            ) : reportQuery.isError ? (
              <ErrorState
                title={intl.formatMessage({
                  id: 'reports.duplicateLinkedCodes.errors.loadTitle',
                })}
                description={getApiErrorMessage(reportQuery.error, {
                  fallbackMessage: intl.formatMessage({
                    id: 'reports.duplicateLinkedCodes.errors.load',
                  }),
                })}
                onRetry={() => void reportQuery.refetch()}
              />
            ) : (
              <ScrollArea className="h-full">
                <DataGridTable />
                <ScrollBar orientation="horizontal" />
              </ScrollArea>
            )}
          </CardTable>
          <CardFooter className="justify-between">
            {canView && !isPermissionsPending && !reportQuery.isError ? (
              <DataGridPagination />
            ) : null}
          </CardFooter>
        </Card>
      </DataGrid>

      <DuplicateLinkedCodeDetailDialogShell
        open={selectedGroup !== null}
        onOpenChange={(open) => !open && setSelectedGroup(null)}
        onCancel={() => setSelectedGroup(null)}
        title={
          selectedGroup
            ? intl.formatMessage(
                { id: 'reports.duplicateLinkedCodes.dialog.title' },
                { value: selectedGroup.displayValue },
              )
            : undefined
        }
        description={
          selectedGroup
            ? intl.formatMessage(
                { id: 'reports.duplicateLinkedCodes.dialog.summary' },
                {
                  occurrences: selectedGroup.occurrenceCount,
                  entities: selectedGroup.entityCount,
                  models: selectedGroup.modelCount,
                  materials: selectedGroup.materialCount,
                },
              )
            : undefined
        }
      >
        {selectedGroup ? (
          <div className="overflow-x-auto rounded-md border border-border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>
                    {intl.formatMessage({
                      id: 'reports.duplicateLinkedCodes.dialog.columns.entity',
                    })}
                  </TableHead>
                  <TableHead className="w-40">
                    {intl.formatMessage({
                      id: 'reports.duplicateLinkedCodes.dialog.columns.label',
                    })}
                  </TableHead>
                  <TableHead className="w-40">
                    {intl.formatMessage({
                      id: 'reports.duplicateLinkedCodes.dialog.columns.value',
                    })}
                  </TableHead>
                  <TableHead className="w-20 text-center">
                    {intl.formatMessage({
                      id: 'reports.duplicateLinkedCodes.dialog.columns.position',
                    })}
                  </TableHead>
                  <TableHead className="w-48">
                    {intl.formatMessage({
                      id: 'reports.duplicateLinkedCodes.dialog.columns.context',
                    })}
                  </TableHead>
                  <TableHead className="w-12" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {selectedGroup.entries.map((entry) => (
                  <TableRow
                    key={`${entry.entityType}:${entry.entityId}:${entry.entryIndex}`}
                  >
                    <TableCell>
                      <div className="flex flex-col gap-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge
                            variant={
                              entry.entityType === 'model'
                                ? 'primary'
                                : 'secondary'
                            }
                            appearance="light"
                            size="sm"
                          >
                            {intl.formatMessage({
                              id:
                                entry.entityType === 'model'
                                  ? 'reports.duplicateLinkedCodes.badges.model'
                                  : 'reports.duplicateLinkedCodes.badges.material',
                            })}
                          </Badge>
                          {entry.isWithinRecordDuplicate ? (
                            <Badge
                              variant="warning"
                              appearance="light"
                              size="sm"
                            >
                              {intl.formatMessage({
                                id: 'reports.duplicateLinkedCodes.badges.withinRecordEntry',
                              })}
                            </Badge>
                          ) : null}
                          {!entry.isActive ? (
                            <Badge
                              variant="secondary"
                              appearance="outline"
                              size="sm"
                            >
                              {intl.formatMessage({
                                id: 'reports.duplicateLinkedCodes.badges.inactive',
                              })}
                            </Badge>
                          ) : null}
                        </div>
                        <MaterialIdentity
                          name={entry.entityName}
                          code={entry.entityCode}
                          size="sm"
                        />
                      </div>
                    </TableCell>
                    <TableCell className="text-sm text-foreground">
                      {entry.label || '—'}
                    </TableCell>
                    <TableCell className="font-mono text-sm font-medium text-foreground">
                      {entry.value}
                    </TableCell>
                    <TableCell className="text-center font-mono text-xs text-muted-foreground">
                      #{entry.entryIndex}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {entry.entityType === 'material' ? (
                        <div className="space-y-0.5">
                          {entry.modelCode ? (
                            <p>
                              {intl.formatMessage(
                                {
                                  id: 'reports.duplicateLinkedCodes.dialog.modelPrefix',
                                },
                                { code: entry.modelCode },
                              )}
                            </p>
                          ) : null}
                          {entry.ownerName ? <p>{entry.ownerName}</p> : null}
                          {!entry.modelCode && !entry.ownerName ? '—' : null}
                        </div>
                      ) : (
                        '—'
                      )}
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        type="button"
                        variant="ghost"
                        mode="icon"
                        size="sm"
                        asChild
                      >
                        <a
                          href={getDuplicateLinkedCodeEntityUrl(entry)}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={intl.formatMessage({
                            id: 'reports.duplicateLinkedCodes.actions.openEntity',
                          })}
                        >
                          <ExternalLink className="size-4" aria-hidden="true" />
                        </a>
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        ) : null}
      </DuplicateLinkedCodeDetailDialogShell>
    </div>
  );
}
