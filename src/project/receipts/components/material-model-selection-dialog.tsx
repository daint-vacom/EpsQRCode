import { useEffect, useMemo, useState } from 'react';
import { MaterialGroupFilterTree } from '@/project/material-groups/components/material-group-filter-tree';
import { useMaterialGroupsQuery } from '@/project/material-groups/hooks/use-material-groups';
import { getMaterialGroupDescendantIds } from '@/project/material-groups/model/material-group-tree';
import { useMaterialModelsQuery } from '@/project/material-models/hooks/use-material-models';
import type { MaterialModel } from '@/project/material-models/model/material-model';
import { MaterialSelectionDialogShell } from '@/project/materials/components/material-selection-dialog-shell.generated';
import {
  getCoreRowModel,
  getPaginationRowModel,
  useReactTable,
} from '@tanstack/react-table';
import type { PaginationState, RowSelectionState } from '@tanstack/react-table';
import { useIntl } from 'react-intl';
import { getApiErrorMessage } from '@/lib/errors';
import { cn } from '@/lib/utils';
import { Card, CardFooter, CardTable } from '@/components/ui/card';
import { DataGrid } from '@/components/ui/data-grid';
import { DataGridHeader } from '@/components/ui/data-grid-header';
import { DataGridPagination } from '@/components/ui/data-grid-pagination';
import { DataGridTable } from '@/components/ui/data-grid-table';
import { ErrorState } from '@/components/ui/error-state';
import { SearchInput } from '@/components/ui/inputs/search-input';
import { PageLoading } from '@/components/ui/loading';
import {
  MATERIAL_MODEL_COLUMN_PINNING,
  useMaterialModelColumns,
} from '../table/material-receipt-model-selection.columns.generated';

const PAGE_SIZE = 10;
const EMPTY_SELECTED_MODEL_IDS: readonly string[] = [];

interface MaterialModelSelectionDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: (models: MaterialModel[]) => void;
  selectionMode?: 'multiple' | 'single';
  groupIds?: readonly string[];
  selectedModelIds?: readonly string[];
}

export function MaterialModelSelectionDialog({
  open,
  onOpenChange,
  onConfirm,
  selectionMode = 'multiple',
  groupIds,
  selectedModelIds = EMPTY_SELECTED_MODEL_IDS,
}: MaterialModelSelectionDialogProps) {
  const intl = useIntl();
  const [search, setSearch] = useState('');
  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(null);
  const [pagination, setPagination] = useState<PaginationState>({
    pageIndex: 0,
    pageSize: PAGE_SIZE,
  });
  const [rowSelection, setRowSelection] = useState<RowSelectionState>({});
  const showGroupFilter = !groupIds;
  const query = useMaterialModelsQuery(open);
  const groupsQuery = useMaterialGroupsQuery(open && showGroupFilter);
  const groups = useMemo(() => groupsQuery.data ?? [], [groupsQuery.data]);
  const baseColumns = useMaterialModelColumns();
  const columns = useMemo(
    () =>
      selectionMode === 'single'
        ? baseColumns.map((column) =>
            column.id === 'select' ? { ...column, header: () => null } : column,
          )
        : baseColumns,
    [baseColumns, selectionMode],
  );
  const groupIdSet = useMemo(
    () => (groupIds ? new Set(groupIds) : undefined),
    [groupIds],
  );
  const selectableModels = useMemo(
    () =>
      (query.data ?? []).filter(
        (model) =>
          model.isActive &&
          (!groupIdSet || groupIdSet.has(model.groupId ?? '')),
      ),
    [groupIdSet, query.data],
  );
  const groupCountByNode = useMemo(() => {
    const parentById = new Map(
      groups.map((group) => [group.id, group.parentId] as const),
    );
    const counts = new Map<string, number>();
    for (const model of selectableModels) {
      let currentGroupId = model.groupId;
      const visited = new Set<string>();
      while (currentGroupId && !visited.has(currentGroupId)) {
        visited.add(currentGroupId);
        counts.set(currentGroupId, (counts.get(currentGroupId) ?? 0) + 1);
        currentGroupId = parentById.get(currentGroupId) ?? null;
      }
    }
    return counts;
  }, [groups, selectableModels]);
  const selectedGroupDescendantIds = useMemo(
    () =>
      selectedGroupId
        ? getMaterialGroupDescendantIds(groups, selectedGroupId)
        : null,
    [groups, selectedGroupId],
  );
  const items = useMemo(() => {
    const keyword = search.trim().toLocaleLowerCase();
    return selectableModels.filter((model) => {
      if (
        selectedGroupDescendantIds &&
        (!model.groupId || !selectedGroupDescendantIds.has(model.groupId))
      ) {
        return false;
      }
      return (
        !keyword ||
        `${model.name} ${model.code} ${model.externalCodes.join(' ')}`
          .toLocaleLowerCase()
          .includes(keyword)
      );
    });
  }, [search, selectableModels, selectedGroupDescendantIds]);

  useEffect(() => {
    if (!open) return;
    setSearch('');
    setSelectedGroupId(null);
    setPagination({ pageIndex: 0, pageSize: PAGE_SIZE });
    setRowSelection(
      (selectionMode === 'single'
        ? selectedModelIds.slice(0, 1)
        : selectedModelIds
      ).reduce<RowSelectionState>((current, id) => {
        current[id] = true;
        return current;
      }, {}),
    );
  }, [open, selectedModelIds, selectionMode]);

  const table = useReactTable({
    data: items,
    columns,
    getRowId: (row) => row.id,
    getCoreRowModel: getCoreRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    rowCount: items.length,
    enableRowSelection: true,
    state: {
      columnPinning: MATERIAL_MODEL_COLUMN_PINNING,
      pagination,
      rowSelection,
    },
    onPaginationChange: setPagination,
    onRowSelectionChange: (updater) => {
      setRowSelection((current) => {
        const next = typeof updater === 'function' ? updater(current) : updater;
        if (selectionMode !== 'single') return next;

        const selectedIds = Object.keys(next).filter((id) => next[id]);
        if (selectedIds.length <= 1) return next;

        const newlySelectedId = selectedIds.find((id) => !current[id]);
        return { [newlySelectedId ?? selectedIds[0]]: true };
      });
    },
  });
  const selectedCount = Object.values(rowSelection).filter(Boolean).length;

  const handleConfirm = () => {
    const selectedIds = new Set(
      Object.entries(rowSelection)
        .filter(([, selected]) => selected)
        .map(([id]) => id),
    );
    onConfirm(selectableModels.filter((model) => selectedIds.has(model.id)));
    onOpenChange(false);
  };

  return (
    <MaterialSelectionDialogShell
      open={open}
      onOpenChange={onOpenChange}
      onConfirm={handleConfirm}
      confirmLabel={
        selectedCount > 0
          ? intl.formatMessage(
              { id: 'receipts.modelSelection.confirmCount' },
              { count: selectedCount },
            )
          : intl.formatMessage({ id: 'receipts.modelSelection.confirm' })
      }
      confirmDisabled={selectedCount === 0 || query.isPending || query.isError}
      title={intl.formatMessage({
        id: 'receipts.dialogs.modelSelectionTitle',
      })}
      contentClassName={
        showGroupFilter
          ? 'h-[min(90dvh,760px)] w-[min(96vw,76rem)] max-w-none'
          : 'h-[min(90dvh,760px)] w-[min(96vw,64rem)] max-w-none'
      }
    >
      <div
        className={cn(
          'flex h-full min-h-0 flex-col',
          showGroupFilter && 'gap-3 p-3 lg:flex-row',
        )}
      >
        {showGroupFilter ? (
          <Card className="flex h-60 min-h-0 shrink-0 flex-col overflow-hidden lg:h-full lg:w-64">
            {groupsQuery.isPending ? (
              <PageLoading
                label={intl.formatMessage({ id: 'common.state.loading' })}
              />
            ) : groupsQuery.isError ? (
              <ErrorState
                title={intl.formatMessage({
                  id: 'materialGroups.errors.loadTitle',
                })}
                description={getApiErrorMessage(groupsQuery.error)}
                onRetry={() => void groupsQuery.refetch()}
              />
            ) : (
              <MaterialGroupFilterTree
                groups={groups}
                selectedGroupId={selectedGroupId}
                onSelectGroup={(nextGroupId) => {
                  setSelectedGroupId(nextGroupId);
                  setPagination((current) => ({ ...current, pageIndex: 0 }));
                }}
                countMode="models"
                countByNode={groupCountByNode}
                allCount={selectableModels.length}
                className="h-full"
              />
            )}
          </Card>
        ) : null}
        <DataGrid
          table={table}
          recordCount={items.length}
          isLoading={query.isPending}
          isFetching={query.isFetching}
          emptyMessage={intl.formatMessage({
            id:
              search.trim() || selectedGroupId
                ? 'materialModels.empty.search'
                : 'materialModels.empty.list',
          })}
          tableLayout={{ dense: true }}
        >
          <Card
            className={cn(
              'flex h-full min-h-0 min-w-0 flex-1 flex-col overflow-hidden',
              !showGroupFilter && 'border-0 shadow-none',
            )}
          >
            <DataGridHeader
              className="shrink-0"
              variant="stats"
              recordCountLabel={intl.formatMessage({
                id: 'receipts.modelSelection.recordCount',
              })}
              stats={
                <SearchInput
                  aria-label={intl.formatMessage({
                    id: 'materialModels.filters.searchPlaceholder',
                  })}
                  value={search}
                  className="w-72 shrink-0"
                  onSearch={(value) => {
                    setSearch(value);
                    setPagination((current) => ({ ...current, pageIndex: 0 }));
                  }}
                />
              }
            />
            <CardTable className="min-h-0 flex-1 overflow-auto">
              {query.isError ? (
                <ErrorState
                  title={intl.formatMessage({
                    id: 'materialModels.errors.loadTitle',
                  })}
                  description={getApiErrorMessage(query.error)}
                  onRetry={() => void query.refetch()}
                />
              ) : (
                <DataGridTable />
              )}
            </CardTable>
            <CardFooter className="shrink-0 justify-between">
              {!query.isError ? (
                <DataGridPagination sizes={[10, 25, 50]} />
              ) : null}
            </CardFooter>
          </Card>
        </DataGrid>
      </div>
    </MaterialSelectionDialogShell>
  );
}
