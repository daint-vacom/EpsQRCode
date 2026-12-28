import { useCallback, useMemo, useState } from 'react';
import { buildPath, ROUTES } from '@/constants/routes';
import { MATERIAL_PERMISSION_CODES } from '@/project/materials/model/material-permissions';
import { FilterCountChips } from '@/project/shared/filter-count-chips';
import { useColumnFilterAst } from '@/project/shared/filters/use-column-filter-ast';
import { ProjectFilterModeSwitcher } from '@/project/shared/project-filter-mode.generated';
import {
  getCoreRowModel,
  getPaginationRowModel,
  useReactTable,
} from '@tanstack/react-table';
import type { PaginationState } from '@tanstack/react-table';
import { Download, Upload } from 'lucide-react';
import { useIntl } from 'react-intl';
import { useNavigate } from 'react-router-dom';
import { PROJECT_FEATURE_ICONS } from '@/config/project-feature-icons';
import { getApiErrorMessage } from '@/lib/errors';
import { useUser } from '@/providers/user-provider';
import { useWorkspace } from '@/providers/workspace-provider';
import { Button } from '@/components/ui/button';
import { Card, CardFooter, CardTable } from '@/components/ui/card';
import { DataGrid } from '@/components/ui/data-grid';
import { DataGridHeader } from '@/components/ui/data-grid-header';
import { DataGridPagination } from '@/components/ui/data-grid-pagination';
import { DataGridTable } from '@/components/ui/data-grid-table';
import { ErrorState } from '@/components/ui/error-state';
import type { DateRangeValue } from '@/components/ui/filters/range-filter';
import { SearchInput } from '@/components/ui/inputs/search-input';
import { OptionSelect } from '@/components/ui/option-select';
import { PageHeader } from '@/components/ui/page-header';
import { ScrollArea, ScrollBar } from '@/components/ui/scroll-area';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { SafetyInspectionSpreadsheetExportDialog } from '../components/safety-inspection-spreadsheet-export-dialog';
import { SafetyInspectionSpreadsheetImportDialog } from '../components/safety-inspection-spreadsheet-import-dialog';
import {
  useSafetyInspectionFilterSummaryQuery,
  useSafetyInspectionListQuery,
} from '../hooks/use-safety-inspections';
import type { SafetyInspectionListFilters } from '../model/safety-inspection';
import {
  SAFETY_INSPECTION_COLUMN_FILTER_BINDINGS,
  toSafetyInspectionTypeFilterOptions,
  type SafetyInspectionTableColumnFiltersParams,
} from '../table/safety-inspection-column-filters';
import {
  SAFETY_INSPECTION_LIST_ROW_COLUMN_PINNING,
  useSafetyInspectionListColumns,
} from '../table/safety-inspection-list.columns.generated';

const DEFAULT_PAGE_SIZE = 25;

export function SafetyInspectionsPage() {
  const intl = useIntl();
  const navigate = useNavigate();
  const { hasPermission } = useUser();
  const { isPermissionsPending } = useWorkspace();
  const canView = hasPermission(MATERIAL_PERMISSION_CODES.view);
  const canManage = hasPermission(MATERIAL_PERMISSION_CODES.manage);
  const [isExportDialogOpen, setIsExportDialogOpen] = useState(false);
  const [isImportDialogOpen, setIsImportDialogOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [inspectionTypeId, setInspectionTypeId] = useState('');
  const [status, setStatus] = useState('');
  const [overallResult, setOverallResult] = useState('');
  const [relationship, setRelationship] = useState('');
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
      value: 'result',
      label: intl.formatMessage({
        id: 'project.management.filters.result',
      }),
    },
  ] satisfies { value: string; label: string }[];
  const [selectedFilterMode, setFilterMode] =
    useState<(typeof filterModes)[number]['value']>();
  const filterMode = selectedFilterMode ?? filterModes[0].value;
  const [pagination, setPagination] = useState<PaginationState>({
    pageIndex: 0,
    pageSize: DEFAULT_PAGE_SIZE,
  });
  const handleResetPageIndex = useCallback(() => {
    setPagination((current) =>
      current.pageIndex === 0 ? current : { ...current, pageIndex: 0 },
    );
  }, []);
  const columnFilters = useColumnFilterAst(
    SAFETY_INSPECTION_COLUMN_FILTER_BINDINGS,
    { onFilterChange: handleResetPageIndex },
  );
  const hasColumnFilter = columnFilters.sanitizedAst.rules.length > 0;
  const filters = useMemo<SafetyInspectionListFilters>(
    () => ({
      search: search.trim() || undefined,
      inspectionTypeId: inspectionTypeId || undefined,
      relationship:
        relationship === 'relatedToMe' || relationship === 'needsAction'
          ? relationship
          : undefined,
      status: status
        ? (status as SafetyInspectionListFilters['status'])
        : undefined,
      overallResult: overallResult
        ? (overallResult as SafetyInspectionListFilters['overallResult'])
        : undefined,
      ...(hasColumnFilter ? { filter: columnFilters.sanitizedAst } : {}),
      page: pagination.pageIndex + 1,
      pageSize: pagination.pageSize,
    }),
    [
      columnFilters.sanitizedAst,
      hasColumnFilter,
      inspectionTypeId,
      relationship,
      pagination.pageIndex,
      pagination.pageSize,
      search,
      status,
      overallResult,
    ],
  );
  const query = useSafetyInspectionListQuery(
    filters,
    !isPermissionsPending && canView,
  );
  const summaryQuery = useSafetyInspectionFilterSummaryQuery(
    search.trim(),
    inspectionTypeId,
    !isPermissionsPending && canView,
    hasColumnFilter ? columnFilters.sanitizedAst : undefined,
  );
  const summary = summaryQuery.data;
  const items = query.data?.items ?? [];
  const total = query.data?.total ?? 0;
  const inspectionTypeFilterOptions = useMemo(
    () => toSafetyInspectionTypeFilterOptions(summary?.inspectionTypes ?? []),
    [summary?.inspectionTypes],
  );
  const tableColumnFilters = useMemo<SafetyInspectionTableColumnFiltersParams>(
    () => ({
      disabled: isPermissionsPending || !canView,
      code:
        typeof columnFilters.values.code === 'string'
          ? columnFilters.values.code
          : '',
      onCodeChange: (value) => columnFilters.setValue('code', value),
      inspectedAt: (columnFilters.values.inspectedAt ?? {}) as DateRangeValue,
      onInspectedAtChange: (value) =>
        columnFilters.setValue('inspectedAt', value),
      material:
        typeof columnFilters.values.material === 'string'
          ? columnFilters.values.material
          : '',
      onMaterialChange: (value) => columnFilters.setValue('material', value),
      inspectionTypeIds: Array.isArray(columnFilters.values.inspectionType)
        ? (columnFilters.values.inspectionType as string[])
        : [],
      inspectionTypeOptions: inspectionTypeFilterOptions,
      inspectionTypesLoading: summaryQuery.isPending,
      onInspectionTypeIdsChange: (value) =>
        columnFilters.setValue('inspectionType', value),
      inspectorName:
        typeof columnFilters.values.inspectorName === 'string'
          ? columnFilters.values.inspectorName
          : '',
      onInspectorNameChange: (value) =>
        columnFilters.setValue('inspectorName', value),
      results: Array.isArray(columnFilters.values.result)
        ? (columnFilters.values.result as string[])
        : [],
      onResultsChange: (value) => columnFilters.setValue('result', value),
    }),
    [
      canView,
      columnFilters,
      inspectionTypeFilterOptions,
      isPermissionsPending,
      summaryQuery.isPending,
    ],
  );
  const onView = useCallback(
    (row: (typeof items)[number]) =>
      navigate(
        buildPath(ROUTES.PROJECT.MATERIAL_SAFETY_INSPECTION_DETAIL, {
          id: row.materialId,
          inspectionId: row.id,
        }),
        { state: { returnTo: ROUTES.PROJECT.SAFETY_INSPECTIONS } },
      ),
    [navigate],
  );
  const columns = useSafetyInspectionListColumns({
    onView,
    columnFilters: tableColumnFilters,
  });
  const table = useReactTable({
    data: items,
    columns,
    getRowId: (row) => row.id,
    getCoreRowModel: getCoreRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    manualPagination: true,
    pageCount: Math.ceil(total / pagination.pageSize),
    state: {
      columnPinning: SAFETY_INSPECTION_LIST_ROW_COLUMN_PINNING,
      pagination,
    },
    onPaginationChange: setPagination,
  });
  const setFilter = (setter: (value: string) => void) => (value: string) => {
    setter(value);
    setPagination((current) => ({ ...current, pageIndex: 0 }));
  };
  const spreadsheetFilters = useMemo<
    Omit<SafetyInspectionListFilters, 'page' | 'pageSize'>
  >(
    () => ({
      search: filters.search,
      inspectionTypeId: filters.inspectionTypeId,
      relationship: filters.relationship,
      status: filters.status,
      overallResult: filters.overallResult,
      ...(filters.filter ? { filter: filters.filter } : {}),
    }),
    [filters],
  );
  const exportExcelLabel = intl.formatMessage({
    id: 'project.materials.safetyInspection.spreadsheet.exportAction',
  });
  const importExcelLabel = intl.formatMessage({
    id: 'project.materials.safetyInspection.spreadsheet.importAction',
  });

  return (
    <div className="flex h-full min-h-0 flex-col gap-admin-page-section p-4 lg:p-5">
      <PageHeader
        title={intl.formatMessage({
          id: 'project.materials.safetyInspection.list.title',
        })}
        icon={PROJECT_FEATURE_ICONS.safetyInspections}
        actions={
          <div className="flex flex-wrap items-center justify-end gap-2">
            {canView ? (
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    type="button"
                    variant="ghost"
                    mode="icon"
                    size="md"
                    aria-label={exportExcelLabel}
                    onClick={() => setIsExportDialogOpen(true)}
                  >
                    <Download aria-hidden="true" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>{exportExcelLabel}</TooltipContent>
              </Tooltip>
            ) : null}
            {canManage ? (
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    type="button"
                    variant="ghost"
                    mode="icon"
                    size="md"
                    aria-label={importExcelLabel}
                    onClick={() => setIsImportDialogOpen(true)}
                  >
                    <Upload aria-hidden="true" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>{importExcelLabel}</TooltipContent>
              </Tooltip>
            ) : null}
          </div>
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
            setOverallResult('');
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
            value={filterMode === 'status' ? status : overallResult}
            onValueChange={(value) => {
              if (filterMode === 'status') setFilter(setStatus)(value);
              else setFilter(setOverallResult)(value);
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
                    {
                      value: 'in_progress',
                      label: intl.formatMessage({
                        id: 'project.materials.safetyInspection.status.inProgress',
                      }),
                      count: summary?.inProgress,
                    },
                    {
                      value: 'completed',
                      label: intl.formatMessage({
                        id: 'project.materials.safetyInspection.status.completed',
                      }),
                      count: summary?.completed,
                    },
                  ]
                : [
                    {
                      value: '',
                      label: intl.formatMessage({
                        id: 'project.management.filters.all',
                      }),
                      count: summary?.total,
                    },
                    ...(['passed', 'failed', 'none'] as const).map((value) => ({
                      value,
                      label: intl.formatMessage({
                        id:
                          value === 'none'
                            ? 'project.materials.safetyInspection.results.unassessed'
                            : `project.materials.safetyInspection.results.${value}`,
                      }),
                      count:
                        value === 'passed'
                          ? summary?.passed
                          : value === 'failed'
                            ? summary?.failed
                            : summary?.noResult,
                    })),
                  ]
            }
          />
        )}
      </div>
      <DataGrid
        table={table}
        recordCount={total}
        isLoading={isPermissionsPending || (canView && query.isPending)}
        isFetching={query.isFetching}
        emptyMessage={intl.formatMessage({
          id: 'project.materials.safetyInspection.list.empty',
        })}
        tableLayout={{ dense: true }}
      >
        <Card className="min-h-[32rem] min-w-0 flex-1 overflow-hidden">
          <DataGridHeader
            variant="stats"
            recordCountLabel={intl.formatMessage({
              id: 'project.materials.safetyInspection.list.recordCountLabel',
            })}
            stats={
              <div className="flex min-w-0 flex-wrap items-center gap-2">
                <SearchInput
                  aria-label={intl.formatMessage({
                    id: 'project.materials.safetyInspection.list.search',
                  })}
                  placeholder={intl.formatMessage({
                    id: 'project.materials.safetyInspection.list.search',
                  })}
                  value={search}
                  className="w-72 shrink-0"
                  onSearch={setFilter(setSearch)}
                />
                <OptionSelect
                  ariaLabel={intl.formatMessage({
                    id: 'project.materials.safetyInspection.type',
                  })}
                  value={inspectionTypeId}
                  onChange={setFilter(setInspectionTypeId)}
                  placeholder={intl.formatMessage({
                    id: 'project.materials.safetyInspection.allTypes',
                  })}
                  className="w-64 shrink-0"
                  options={(summary?.inspectionTypes ?? []).map((type) => ({
                    value: type.id,
                    label: type.name,
                  }))}
                  canDeselect
                  disabled={
                    !canView || isPermissionsPending || summaryQuery.isPending
                  }
                />
              </div>
            }
          />
          <CardTable className="min-h-0 flex-1">
            {!isPermissionsPending && !canView ? (
              <ErrorState
                title={intl.formatMessage({
                  id: 'project.materials.errors.authorizationTitle',
                })}
                description={intl.formatMessage({
                  id: 'project.materials.errors.authorization',
                })}
              />
            ) : query.isError ? (
              <ErrorState
                title={intl.formatMessage({
                  id: 'project.materials.safetyInspection.list.loadTitle',
                })}
                description={getApiErrorMessage(query.error)}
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
            {canView && !isPermissionsPending && !query.isError ? (
              <DataGridPagination />
            ) : null}
          </CardFooter>
        </Card>
      </DataGrid>
      <SafetyInspectionSpreadsheetExportDialog
        open={isExportDialogOpen}
        onOpenChange={setIsExportDialogOpen}
        filters={spreadsheetFilters}
      />
      <SafetyInspectionSpreadsheetImportDialog
        open={isImportDialogOpen}
        onOpenChange={setIsImportDialogOpen}
      />
    </div>
  );
}
