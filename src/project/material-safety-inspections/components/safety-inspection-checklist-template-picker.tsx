import { useEffect, useMemo, useState } from 'react';
import {
  getCoreRowModel,
  getPaginationRowModel,
  useReactTable,
} from '@tanstack/react-table';
import type { PaginationState, RowSelectionState } from '@tanstack/react-table';
import { useIntl } from 'react-intl';
import { getApiErrorMessage } from '@/lib/errors';
import { Button } from '@/components/ui/button';
import { Card, CardFooter, CardTable } from '@/components/ui/card';
import { DataGrid } from '@/components/ui/data-grid';
import { DataGridHeader } from '@/components/ui/data-grid-header';
import { DataGridPagination } from '@/components/ui/data-grid-pagination';
import { DataGridTable } from '@/components/ui/data-grid-table';
import { ErrorState } from '@/components/ui/error-state';
import { SearchInput } from '@/components/ui/inputs/search-input';
import { OptionSelect, type SelectOption } from '@/components/ui/option-select';
import { useSafetyInspectionChecklistTemplatesQuery } from '../hooks/use-safety-inspection-checklist-templates';
import type {
  SafetyInspectionChecklistTemplate,
  SafetyInspectionChecklistTemplateSelectionRow,
} from '../model/safety-inspection-checklist-template';
import {
  SAFETY_INSPECTION_CHECKLIST_TEMPLATE_SELECTION_ROW_COLUMN_PINNING,
  useSafetyInspectionChecklistTemplateSelectionRowColumns,
} from '../table/safety-inspection-checklist-template-selection.columns.generated';
import { SafetyInspectionChecklistTemplatePickerDialogShell } from './safety-inspection-checklist-template-picker-dialog.generated';
import { formatSafetyInspectionInterval } from './safety-inspection-schedule-cells';

const PAGE_SIZE = 10;

export interface SafetyInspectionChecklistTemplatePickerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSelect: (template: SafetyInspectionChecklistTemplate) => void;
  inspectionTypeId: string;
  inspectionTypeOptions: SelectOption[];
  onInspectionTypeChange: (value: string) => void;
  inspectionTypeLoading?: boolean;
}

export function SafetyInspectionChecklistTemplatePicker({
  open,
  onOpenChange,
  onSelect,
  inspectionTypeId,
  inspectionTypeOptions,
  onInspectionTypeChange,
  inspectionTypeLoading = false,
}: SafetyInspectionChecklistTemplatePickerProps) {
  const intl = useIntl();
  const query = useSafetyInspectionChecklistTemplatesQuery(open);
  const [search, setSearch] = useState('');
  const [pagination, setPagination] = useState<PaginationState>({
    pageIndex: 0,
    pageSize: PAGE_SIZE,
  });
  const [rowSelection, setRowSelection] = useState<RowSelectionState>({});
  const items = useMemo<SafetyInspectionChecklistTemplateSelectionRow[]>(() => {
    const keyword = search.trim().toLocaleLowerCase();
    return (query.data ?? [])
      .filter(
        (template) =>
          template.inspectionTypeId !== null &&
          template.inspectionTypeName !== null &&
          template.inspectionTypeArchivedAt === null &&
          template.intervalValue !== null &&
          template.intervalUnit !== null,
      )
      .filter(
        (template) =>
          !inspectionTypeId || template.inspectionTypeId === inspectionTypeId,
      )
      .filter((template) =>
        `${template.name} ${template.inspectionTypeName} ${formatSafetyInspectionInterval(
          intl,
          template.intervalValue,
          template.intervalUnit,
        )}`
          .toLocaleLowerCase()
          .includes(keyword),
      )
      .map((template) => ({
        id: template.id,
        name: template.name,
        inspectionTypeId: template.inspectionTypeId,
        inspectionTypeName: template.inspectionTypeName,
        inspectionTypeArchivedAt: template.inspectionTypeArchivedAt,
        intervalValue: template.intervalValue,
        intervalUnit: template.intervalUnit,
        updatedAt: template.updatedAt,
        groupCount: template.checklist.length,
        criterionCount: template.checklist.reduce(
          (count, group) => count + group.criteria.length,
          0,
        ),
      }));
  }, [inspectionTypeId, intl, query.data, search]);
  const columns = useSafetyInspectionChecklistTemplateSelectionRowColumns();
  const table = useReactTable({
    data: items,
    columns,
    getRowId: (row) => row.id,
    getCoreRowModel: getCoreRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    rowCount: items.length,
    enableRowSelection: true,
    state: {
      columnPinning:
        SAFETY_INSPECTION_CHECKLIST_TEMPLATE_SELECTION_ROW_COLUMN_PINNING,
      pagination,
      rowSelection,
    },
    onPaginationChange: setPagination,
    onRowSelectionChange: (updater) => {
      const next =
        typeof updater === 'function' ? updater(rowSelection) : updater;
      const newlySelectedId = Object.keys(next).find(
        (id) => next[id] && !rowSelection[id],
      );
      setRowSelection(
        newlySelectedId
          ? { [newlySelectedId]: true }
          : Object.fromEntries(
              Object.entries(next).filter(([, selected]) => selected),
            ),
      );
    },
  });
  const selectedId = Object.keys(rowSelection).find((id) => rowSelection[id]);

  useEffect(() => {
    if (!open) return;
    setSearch('');
    setPagination({ pageIndex: 0, pageSize: PAGE_SIZE });
    setRowSelection({});
  }, [open]);

  useEffect(() => {
    if (!open) return;
    setPagination((current) => ({ ...current, pageIndex: 0 }));
    setRowSelection({});
  }, [inspectionTypeId, open]);

  const confirmSelection = () => {
    const selectedTemplate = query.data?.find(
      (template) => template.id === selectedId,
    );
    if (!selectedTemplate) return;
    onSelect(selectedTemplate);
    onOpenChange(false);
  };

  return (
    <SafetyInspectionChecklistTemplatePickerDialogShell
      open={open}
      onOpenChange={onOpenChange}
      footer={
        <div className="flex w-full items-center justify-between gap-3">
          <span className="text-sm text-muted-foreground">
            {intl.formatMessage(
              {
                id: 'project.materials.safetyChecklistTemplates.picker.selectedCount',
              },
              { count: selectedId ? 1 : 0 },
            )}
          </span>
          <Button
            type="button"
            variant="primary"
            disabled={!selectedId}
            onClick={confirmSelection}
          >
            {intl.formatMessage({
              id: 'project.materials.safetyChecklistTemplates.picker.confirm',
            })}
          </Button>
        </div>
      }
    >
      <DataGrid
        table={table}
        recordCount={items.length}
        isLoading={query.isPending}
        isFetching={query.isFetching}
        emptyMessage={intl.formatMessage({
          id: search.trim()
            ? 'project.materials.safetyChecklistTemplates.picker.emptySearch'
            : 'project.materials.safetyChecklistTemplates.select.empty',
        })}
        tableLayout={{ dense: true }}
      >
        <Card className="flex h-full min-h-0 min-w-0 flex-1 flex-col overflow-hidden border-0 shadow-none">
          <DataGridHeader
            className="shrink-0"
            variant="stats"
            recordCountLabel={intl.formatMessage({
              id: 'project.materials.safetyChecklistTemplates.count',
            })}
            stats={
              <div className="flex min-w-0 flex-1 flex-wrap items-center justify-end gap-2">
                <SearchInput
                  aria-label={intl.formatMessage({
                    id: 'project.materials.safetyChecklistTemplates.picker.search',
                  })}
                  value={search}
                  className="w-72 shrink-0"
                  onSearch={(value) => {
                    setSearch(value);
                    setPagination((current) => ({ ...current, pageIndex: 0 }));
                  }}
                />
                <div className="flex min-w-0 items-center gap-2">
                  <OptionSelect
                    aria-label={intl.formatMessage({
                      id: 'project.materials.safetyChecklistTemplates.picker.typeFilter',
                    })}
                    placeholder={intl.formatMessage({
                      id: 'project.materials.safetyChecklistTemplates.picker.allTypes',
                    })}
                    options={inspectionTypeOptions}
                    value={inspectionTypeId}
                    onChange={onInspectionTypeChange}
                    loading={inspectionTypeLoading}
                    canDeselect
                    className="w-60 shrink-0"
                  />
                </div>
              </div>
            }
          />
          <CardTable className="min-h-0 flex-1 overflow-auto">
            {query.isError ? (
              <ErrorState
                title={intl.formatMessage({
                  id: 'project.materials.safetyChecklistTemplates.select.error',
                })}
                description={getApiErrorMessage(query.error)}
                retryLabel={intl.formatMessage({ id: 'common.actions.retry' })}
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
    </SafetyInspectionChecklistTemplatePickerDialogShell>
  );
}
