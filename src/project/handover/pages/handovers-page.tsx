import { useCallback, useMemo, useState } from 'react';
import { ROUTES } from '@/constants/routes';
import { useCustodiansQuery } from '@/project/custodians/hooks/use-custodians';
import { FilterCountChips } from '@/project/shared/filter-count-chips';
import { useColumnFilterAst } from '@/project/shared/filters/use-column-filter-ast';
import { ProjectFilterModeSwitcher } from '@/project/shared/project-filter-mode.generated';
import {
  getCoreRowModel,
  getPaginationRowModel,
  useReactTable,
} from '@tanstack/react-table';
import type { PaginationState } from '@tanstack/react-table';
import { Plus } from 'lucide-react';
import { useIntl } from 'react-intl';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { PROJECT_FEATURE_ICONS } from '@/config/project-feature-icons';
import { getApiErrorMessage } from '@/lib/errors';
import { useUser } from '@/providers/user-provider';
import { useWorkspace } from '@/providers/workspace-provider';
import { Button } from '@/components/ui/button';
import { Card, CardFooter, CardTable } from '@/components/ui/card';
import { DataGrid } from '@/components/ui/data-grid';
import { DataGridHeader } from '@/components/ui/data-grid-header';
import { DataGridHeaderMenu } from '@/components/ui/data-grid-header-menu';
import { DataGridPagination } from '@/components/ui/data-grid-pagination';
import { DataGridTable } from '@/components/ui/data-grid-table';
import { ErrorState } from '@/components/ui/error-state';
import type { DateRangeValue } from '@/components/ui/filters/range-filter';
import { SearchInput } from '@/components/ui/inputs/search-input';
import { PageHeader } from '@/components/ui/page-header';
import { ScrollArea, ScrollBar } from '@/components/ui/scroll-area';
import {
  useHandoverFilterSummaryQuery,
  useHandoversQuery,
} from '../hooks/use-handovers';
import type { HandoverListFilters } from '../model/handover';
import { HANDOVER_PERMISSION_CODES } from '../model/handover-permissions';
import {
  HANDOVER_COLUMN_FILTER_BINDINGS,
  toHandoverPartyFilterOptions,
  type HandoverTableColumnFiltersParams,
} from '../table/handover-column-filters';
import {
  HANDOVER_DOCUMENT_COLUMN_PINNING,
  useHandoverDocumentColumns,
} from '../table/handover.columns.generated';

function isAuthorizationError(error: unknown) {
  if (typeof error !== 'object' || error === null) return false;
  const value = error as { status?: unknown; response?: { status?: unknown } };
  return (
    (value.status ?? value.response?.status) === 401 ||
    (value.status ?? value.response?.status) === 403
  );
}

export function HandoversPage() {
  const intl = useIntl();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { hasPermission } = useUser();
  const { isPermissionsPending } = useWorkspace();
  const canView = hasPermission(HANDOVER_PERMISSION_CODES.view);
  const canManage = hasPermission(HANDOVER_PERMISSION_CODES.manage);
  const initialStatus = searchParams.get('status') ?? '';
  const initialType = searchParams.get('type') ?? '';
  const initialRelationship = searchParams.get('relationship') ?? '';
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState(initialStatus);
  const [type, setType] = useState(initialType);
  const [relationship, setRelationship] = useState(initialRelationship);
  const filterModes = [
    {
      value: 'relationship',
      label: intl.formatMessage({
        id: 'project.management.filters.relationship',
      }),
    },
    {
      value: 'status',
      label: intl.formatMessage({
        id: 'project.management.filters.status',
      }),
    },
    {
      value: 'type',
      label: intl.formatMessage({
        id: 'project.management.filters.type',
      }),
    },
  ] satisfies { value: string; label: string }[];
  const [selectedFilterMode, setFilterMode] = useState<
    (typeof filterModes)[number]['value'] | undefined
  >(() =>
    initialStatus
      ? 'status'
      : initialType
        ? 'type'
        : initialRelationship
          ? 'relationship'
          : undefined,
  );
  const filterMode = selectedFilterMode ?? filterModes[0].value;
  const [pagination, setPagination] = useState<PaginationState>({
    pageIndex: 0,
    pageSize: 20,
  });
  const { pageIndex, pageSize } = pagination;
  const handleResetPageIndex = useCallback(() => {
    setPagination((current) =>
      current.pageIndex === 0 ? current : { ...current, pageIndex: 0 },
    );
  }, []);
  const columnFilters = useColumnFilterAst(HANDOVER_COLUMN_FILTER_BINDINGS, {
    onFilterChange: handleResetPageIndex,
  });
  const hasColumnFilter = columnFilters.sanitizedAst.rules.length > 0;
  const filters = useMemo<HandoverListFilters>(
    () => ({
      search: search.trim() || undefined,
      relationship: relationship || undefined,
      status: (status || undefined) as HandoverListFilters['status'],
      type: (type || undefined) as HandoverListFilters['type'],
      ...(hasColumnFilter ? { filter: columnFilters.sanitizedAst } : {}),
      page: pageIndex + 1,
      pageSize,
    }),
    [
      columnFilters.sanitizedAst,
      hasColumnFilter,
      relationship,
      search,
      status,
      type,
      pageIndex,
      pageSize,
    ],
  );
  const query = useHandoversQuery(filters, isPermissionsPending || canView);
  const summaryQuery = useHandoverFilterSummaryQuery(
    search.trim(),
    !isPermissionsPending && canView,
    hasColumnFilter ? columnFilters.sanitizedAst : undefined,
  );
  const partiesQuery = useCustodiansQuery(
    false,
    !isPermissionsPending && canView,
  );
  const partyFilterOptions = useMemo(
    () => toHandoverPartyFilterOptions(partiesQuery.data ?? []),
    [partiesQuery.data],
  );
  const tableColumnFilters = useMemo<HandoverTableColumnFiltersParams>(
    () => ({
      disabled: isPermissionsPending || !canView,
      createdAt: (columnFilters.values.createdAt ?? {}) as DateRangeValue,
      onCreatedAtChange: (value) => columnFilters.setValue('createdAt', value),
      code:
        typeof columnFilters.values.code === 'string'
          ? columnFilters.values.code
          : '',
      onCodeChange: (value) => columnFilters.setValue('code', value),
      types: Array.isArray(columnFilters.values.type)
        ? (columnFilters.values.type as string[])
        : [],
      onTypesChange: (value) => columnFilters.setValue('type', value),
      senderPartyIds: Array.isArray(columnFilters.values.senderParty)
        ? (columnFilters.values.senderParty as string[])
        : [],
      onSenderPartyIdsChange: (value) =>
        columnFilters.setValue('senderParty', value),
      recipientPartyIds: Array.isArray(columnFilters.values.recipientParty)
        ? (columnFilters.values.recipientParty as string[])
        : [],
      onRecipientPartyIdsChange: (value) =>
        columnFilters.setValue('recipientParty', value),
      partyOptions: partyFilterOptions,
      partiesLoading: partiesQuery.isPending,
      statuses: Array.isArray(columnFilters.values.status)
        ? (columnFilters.values.status as string[])
        : [],
      onStatusesChange: (value) => columnFilters.setValue('status', value),
    }),
    [
      canView,
      columnFilters,
      isPermissionsPending,
      partiesQuery.isPending,
      partyFilterOptions,
    ],
  );
  const summary = summaryQuery.data;
  const records = query.data?.items ?? [];
  const onView = useCallback(
    (row: (typeof records)[number]) =>
      navigate(ROUTES.PROJECT.HANDOVER_DETAIL.replace(':id', row.id)),
    [navigate],
  );
  const columns = useHandoverDocumentColumns({
    onView,
    columnFilters: tableColumnFilters,
  });
  const table = useReactTable({
    data: records,
    columns,
    getRowId: (row) => row.id,
    getCoreRowModel: getCoreRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    manualPagination: true,
    pageCount: Math.ceil((query.data?.total ?? 0) / pageSize),
    state: {
      columnPinning: HANDOVER_DOCUMENT_COLUMN_PINNING,
      pagination,
    },
    onPaginationChange: setPagination,
  });
  const emptyMessage =
    search.trim() || status || type || hasColumnFilter
      ? intl.formatMessage({ id: 'project.handover.empty.search' })
      : intl.formatMessage({ id: 'project.handover.empty.list' });

  const setFilter = (setter: (value: string) => void) => (value: string) => {
    setter(value);
    setPagination((current) => ({ ...current, pageIndex: 0 }));
  };

  return (
    <div className="flex h-full min-h-0 flex-col gap-admin-page-section p-4 lg:p-5">
      <PageHeader
        title={intl.formatMessage({ id: 'project.handover.page.title' })}
        icon={PROJECT_FEATURE_ICONS.handovers}
        actions={
          canManage ? (
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="primary"
                size="md"
                onClick={() => navigate(ROUTES.PROJECT.HANDOVER_CREATE)}
              >
                <Plus />
                {intl.formatMessage({ id: 'project.handover.actions.create' })}
              </Button>
            </div>
          ) : null
        }
      />
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        <ProjectFilterModeSwitcher
          value={filterMode}
          onValueChange={(value) => {
            setFilterMode(
              filterModes.find((option) => option.value === value)?.value,
            );
            setRelationship('');
            setStatus('');
            setType('');
            setPagination((current) => ({ ...current, pageIndex: 0 }));
          }}
          options={filterModes}
          className="shrink-0"
          disabled={!canView || isPermissionsPending}
        />
        <span
          className="hidden h-5 w-px bg-border sm:block"
          aria-hidden="true"
        />

        {filterMode === 'relationship' ? (
          <FilterCountChips
            ariaLabel={intl.formatMessage({
              id: 'project.management.filters.relationship',
            })}
            value={relationship}
            onValueChange={setFilter(setRelationship)}
            options={[
              {
                value: '',
                label: intl.formatMessage({
                  id: 'project.management.filters.all',
                }),
                count: summary?.total,
              },
              {
                value: 'relatedToMe',
                label: intl.formatMessage({
                  id: 'project.management.filters.relatedToMe',
                }),
                count: summary?.relatedToMe,
              },
              {
                value: 'needsAction',
                label: intl.formatMessage({
                  id: 'project.management.filters.needsAction',
                }),
                count: summary?.needsAction,
              },
            ]}
          />
        ) : (
          <FilterCountChips
            ariaLabel={intl.formatMessage({
              id: `project.management.filters.${filterMode}`,
            })}
            value={filterMode === 'status' ? status : type}
            onValueChange={(value) => {
              if (filterMode === 'status') setFilter(setStatus)(value);
              else setFilter(setType)(value);
            }}
            disabled={!canView || isPermissionsPending}
            options={
              filterMode === 'status'
                ? [
                    {
                      value: '',
                      label: intl.formatMessage({
                        id: 'project.management.filters.all',
                      }),
                      count: summary?.total,
                    },
                    ...(
                      [
                        'draft',
                        'pending',
                        'completed',
                        'rejected',
                        'cancelled',
                      ] as const
                    ).map((value) => ({
                      value,
                      label: intl.formatMessage({
                        id: `project.handover.status.${value}`,
                      }),
                      count: summary?.[value],
                    })),
                  ]
                : [
                    {
                      value: '',
                      label: intl.formatMessage({
                        id: 'project.management.filters.all',
                      }),
                      count: summary?.total,
                    },
                    ...(['transfer', 'loan', 'return'] as const).map(
                      (value) => ({
                        value,
                        label: intl.formatMessage({
                          id: `project.handover.type.${value}`,
                        }),
                        count: summary?.[value],
                      }),
                    ),
                  ]
            }
          />
        )}
      </div>
      <DataGrid
        table={table}
        recordCount={query.data?.total ?? 0}
        isLoading={isPermissionsPending || (canView && query.isPending)}
        isFetching={query.isFetching}
        emptyMessage={emptyMessage}
        tableLayout={{ dense: true }}
      >
        <Card className="min-h-[32rem] min-w-0 flex-1 overflow-hidden">
          <DataGridHeader
            variant="stats"
            recordCountLabel={intl.formatMessage({
              id: 'project.handover.labels.listCount',
            })}
            stats={
              <div className="flex min-w-0 flex-col gap-2">
                <div className="flex min-w-0 flex-wrap items-center gap-2">
                  <SearchInput
                    aria-label={intl.formatMessage({
                      id: 'project.handover.labels.search',
                    })}
                    placeholder={intl.formatMessage({
                      id: 'project.handover.labels.search',
                    })}
                    value={search}
                    onSearch={setFilter(setSearch)}
                    className="w-64 shrink-0"
                  />
                </div>
              </div>
            }
            toolbar={<DataGridHeaderMenu table={table} />}
          />
          <CardTable className="min-h-0 flex-1">
            {!isPermissionsPending && !canView ? (
              <ErrorState
                title={intl.formatMessage({
                  id: 'project.handover.errors.noViewPermission',
                })}
                description={intl.formatMessage({
                  id: 'project.handover.errors.contactAdmin',
                })}
              />
            ) : query.isError ? (
              <ErrorState
                title={intl.formatMessage({
                  id: 'project.handover.errors.loadTitle',
                })}
                description={
                  isAuthorizationError(query.error)
                    ? intl.formatMessage({
                        id: 'project.handover.errors.unauthorized',
                      })
                    : getApiErrorMessage(query.error)
                }
                onRetry={() => void query.refetch()}
              />
            ) : (
              <ScrollArea className="h-full">
                <DataGridTable />
                <ScrollBar orientation="horizontal" />
              </ScrollArea>
            )}
          </CardTable>
          <CardFooter className="justify-between">
            <DataGridPagination />
          </CardFooter>
        </Card>
      </DataGrid>
    </div>
  );
}
