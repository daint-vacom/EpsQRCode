import { useCallback, useMemo, useState } from 'react';
import { buildPath, ROUTES } from '@/constants/routes';
import { useHandoversQuery } from '@/project/handover/hooks/use-handovers';
import type {
  HandoverDocument,
  HandoverListFilters,
  HandoverStatus,
  HandoverType,
} from '@/project/handover/model/handover';
import { HANDOVER_PERMISSION_CODES } from '@/project/handover/model/handover-permissions';
import {
  HANDOVER_DOCUMENT_COLUMN_PINNING,
  useHandoverDocumentColumns,
} from '@/project/handover/table/handover.columns.generated';
import {
  getCoreRowModel,
  getPaginationRowModel,
  useReactTable,
  type PaginationState,
} from '@tanstack/react-table';
import { Plus } from 'lucide-react';
import { useIntl } from 'react-intl';
import { useNavigate } from 'react-router-dom';
import { getApiErrorMessage } from '@/lib/errors';
import { useUser } from '@/providers/user-provider';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTable,
  CardTitle,
} from '@/components/ui/card';
import { DataGrid } from '@/components/ui/data-grid';
import { DataGridHeader } from '@/components/ui/data-grid-header';
import { DataGridPagination } from '@/components/ui/data-grid-pagination';
import { DataGridTable } from '@/components/ui/data-grid-table';
import { ErrorState } from '@/components/ui/error-state';
import { SearchInput } from '@/components/ui/inputs/search-input';
import { OptionSelect } from '@/components/ui/option-select';
import { ScrollArea, ScrollBar } from '@/components/ui/scroll-area';

const DEFAULT_PAGE_SIZE = 10;

const HANDOVER_TYPES: readonly HandoverType[] = ['transfer', 'loan', 'return'];
const HANDOVER_STATUSES: readonly HandoverStatus[] = [
  'draft',
  'pending',
  'completed',
  'rejected',
  'cancelled',
];

export function MaterialHandoverHistoryPanel({
  materialId,
  canCreateHandover = false,
}: {
  materialId: string;
  canCreateHandover?: boolean;
}) {
  const intl = useIntl();
  const navigate = useNavigate();
  const { hasPermission } = useUser();
  const canViewHandovers = hasPermission(HANDOVER_PERMISSION_CODES.view);
  const canManageHandovers =
    canCreateHandover && hasPermission(HANDOVER_PERMISSION_CODES.manage);

  const [search, setSearch] = useState('');
  const [type, setType] = useState<HandoverType | ''>('');
  const [status, setStatus] = useState<HandoverStatus | ''>('');
  const [pagination, setPagination] = useState<PaginationState>({
    pageIndex: 0,
    pageSize: DEFAULT_PAGE_SIZE,
  });

  const filters = useMemo<HandoverListFilters>(
    () => ({
      materialId,
      search: search.trim() || undefined,
      type: type || undefined,
      status: status || undefined,
      page: pagination.pageIndex + 1,
      pageSize: pagination.pageSize,
    }),
    [
      materialId,
      pagination.pageIndex,
      pagination.pageSize,
      search,
      status,
      type,
    ],
  );

  const handoversQuery = useHandoversQuery(filters, canViewHandovers);
  const items = handoversQuery.data?.items ?? [];
  const total = handoversQuery.data?.total ?? 0;
  const hasActiveFilters = Boolean(search.trim() || type || status);

  const handleView = useCallback(
    (handover: HandoverDocument) => {
      navigate(buildPath(ROUTES.PROJECT.HANDOVER_DETAIL, { id: handover.id }));
    },
    [navigate],
  );

  const columns = useHandoverDocumentColumns({
    onView: handleView,
    showViewLabel: true,
  });

  const table = useReactTable({
    data: items,
    columns,
    getRowId: (row) => row.id,
    getCoreRowModel: getCoreRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    manualPagination: true,
    rowCount: total,
    state: {
      pagination,
      columnPinning: HANDOVER_DOCUMENT_COLUMN_PINNING,
    },
    onPaginationChange: setPagination,
  });

  const typeOptions = useMemo(
    () => [
      {
        value: '',
        label: intl.formatMessage({
          id: 'project.materials.handoverHistory.allTypes',
        }),
      },
      ...HANDOVER_TYPES.map((item) => ({
        value: item,
        label: intl.formatMessage({ id: `project.handover.type.${item}` }),
      })),
    ],
    [intl],
  );

  const statusOptions = useMemo(
    () => [
      {
        value: '',
        label: intl.formatMessage({
          id: 'project.handover.labels.filterStatusPlaceholder',
        }),
      },
      ...HANDOVER_STATUSES.map((item) => ({
        value: item,
        label: intl.formatMessage({ id: `project.handover.status.${item}` }),
      })),
    ],
    [intl],
  );

  return (
    <Card className="overflow-hidden">
      <CardHeader className="flex-row items-center justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <CardTitle>
            {intl.formatMessage({
              id: 'project.materials.handoverHistory.title',
            })}
          </CardTitle>
          <CardDescription>
            {intl.formatMessage({
              id: 'project.materials.handoverHistory.description',
            })}
          </CardDescription>
        </div>
        {canManageHandovers ? (
          <Button
            type="button"
            size="md"
            onClick={() =>
              navigate(
                `${ROUTES.PROJECT.HANDOVER_CREATE}?materialId=${encodeURIComponent(materialId)}`,
              )
            }
          >
            <Plus />
            {intl.formatMessage({
              id: 'project.materials.actions.createHandover',
            })}
          </Button>
        ) : null}
      </CardHeader>

      <DataGrid
        table={table}
        recordCount={total}
        isLoading={canViewHandovers && handoversQuery.isPending}
        isFetching={handoversQuery.isFetching}
        emptyMessage={intl.formatMessage({
          id: hasActiveFilters
            ? 'project.handover.empty.search'
            : 'project.materials.handoverHistory.empty',
        })}
        tableLayout={{ dense: true }}
      >
        <DataGridHeader
          variant="stats"
          recordCountLabel={intl.formatMessage({
            id: 'project.handover.labels.listCount',
          })}
          stats={
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <SearchInput
                aria-label={intl.formatMessage({
                  id: 'project.handover.labels.search',
                })}
                placeholder={intl.formatMessage({
                  id: 'project.handover.columns.code',
                })}
                value={search}
                className="w-56 shrink-0"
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
                ariaLabel={intl.formatMessage({
                  id: 'project.handover.labels.filterType',
                })}
                value={type}
                onChange={(value) => {
                  setType(value as HandoverType | '');
                  setPagination((current) =>
                    current.pageIndex === 0
                      ? current
                      : { ...current, pageIndex: 0 },
                  );
                }}
                options={typeOptions}
                searchable={false}
                size="md"
                className="w-44"
                disabled={!canViewHandovers}
              />
              <OptionSelect
                ariaLabel={intl.formatMessage({
                  id: 'project.handover.labels.filterStatus',
                })}
                value={status}
                onChange={(value) => {
                  setStatus(value as HandoverStatus | '');
                  setPagination((current) =>
                    current.pageIndex === 0
                      ? current
                      : { ...current, pageIndex: 0 },
                  );
                }}
                options={statusOptions}
                searchable={false}
                size="md"
                className="w-48"
                disabled={!canViewHandovers}
              />
            </div>
          }
        />

        <CardTable className="min-h-0">
          {!canViewHandovers ? (
            <ErrorState
              title={intl.formatMessage({
                id: 'project.handover.errors.noViewPermission',
              })}
              description={intl.formatMessage({
                id: 'project.handover.errors.unauthorized',
              })}
            />
          ) : handoversQuery.isError ? (
            <ErrorState
              title={intl.formatMessage({
                id: 'project.materials.errors.loadHandoversTitle',
              })}
              description={getApiErrorMessage(handoversQuery.error)}
              onRetry={() => void handoversQuery.refetch()}
            />
          ) : (
            <ScrollArea className="w-full">
              <DataGridTable />
              <ScrollBar orientation="horizontal" />
            </ScrollArea>
          )}
        </CardTable>

        {canViewHandovers && !handoversQuery.isError && total > 0 ? (
          <CardFooter className="justify-between">
            <DataGridPagination />
          </CardFooter>
        ) : null}
      </DataGrid>
    </Card>
  );
}
