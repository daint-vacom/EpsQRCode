import { useMemo, useState } from 'react';
import {
  SavedViewFormDialog,
  useSavedViewForm,
} from '@/project/saved-views/components/saved-view-form-dialog';
import { SavedViewsToolbar } from '@/project/saved-views/components/saved-views-toolbar';
import { useSavedViews } from '@/project/saved-views/hooks/use-saved-views';
import type { SavedView } from '@/project/saved-views/model/saved-view';
import {
  ArrowUpDown,
  Filter,
  PanelRightClose,
  PanelRightOpen,
  RefreshCw,
} from 'lucide-react';
import { useIntl } from 'react-intl';
import { toast } from 'sonner';
import { PROJECT_FEATURE_ICONS } from '@/config/project-feature-icons';
import { getApiErrorMessage } from '@/lib/errors';
import { useUser } from '@/providers/user-provider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ErrorState } from '@/components/ui/error-state';
import { PageHeader } from '@/components/ui/page-header';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import { Skeleton } from '@/components/ui/skeleton';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { NotionFilterBuilder } from '../components/notion-filter-builder';
import { PivotConfigPanel } from '../components/pivot-config-panel';
import { PivotDetailTable } from '../components/pivot-detail-table';
import { PivotResultTable } from '../components/pivot-result-table';
import { PivotSortBuilder } from '../components/pivot-sort-builder';
import {
  useReportCatalogQuery,
  useReportQuery,
} from '../hooks/use-pivot-report';
import {
  countFilterLeafRules,
  createDefaultReportQuery,
  fromSavedFilters,
  PIVOT_REPORT_SAVED_VIEW_RESOURCE,
  toSavedFilters,
  type PivotReportSavedFilters,
  type ReportMode,
  type ReportQueryInput,
} from '../model/pivot-report';

export function PivotReportPage() {
  const intl = useIntl();
  const { userId } = useUser();
  const [query, setQuery] = useState<ReportQueryInput>(() =>
    createDefaultReportQuery('materials'),
  );
  const [configOpen, setConfigOpen] = useState(true);
  const [filterOpen, setFilterOpen] = useState(false);
  const [sortOpen, setSortOpen] = useState(false);
  const [viewDialogOpen, setViewDialogOpen] = useState(false);
  const [editingView, setEditingView] =
    useState<SavedView<PivotReportSavedFilters> | null>(null);
  const viewForm = useSavedViewForm();

  const catalogQuery = useReportCatalogQuery();
  const activeDataset = useMemo(() => {
    const datasets = catalogQuery.data?.datasets ?? [];
    return datasets.find((d) => d.id === query.dataset) ?? datasets[0] ?? null;
  }, [catalogQuery.data?.datasets, query.dataset]);

  const reportQuery = useReportQuery(
    query,
    Boolean(activeDataset) && !catalogQuery.isError,
  );

  const {
    savedViewsQuery,
    savedViews,
    activeViewId,
    setActiveViewId,
    activeView,
    saveMutation,
    deleteMutation,
  } = useSavedViews<PivotReportSavedFilters>({
    userId,
    resource: PIVOT_REPORT_SAVED_VIEW_RESOURCE,
  });

  const activeFilterCount = countFilterLeafRules(query.filter);

  const isDirty = useMemo(() => {
    if (!activeView) return false;
    return (
      JSON.stringify(activeView.config.filters) !==
      JSON.stringify(toSavedFilters(query))
    );
  }, [activeView, query]);

  const updateQuery = (
    updater: (prev: ReportQueryInput) => ReportQueryInput,
  ) => {
    setQuery((prev) => {
      const next = updater(prev);
      if (
        next.mode === 'detail' &&
        next.pagination.page !== 1 &&
        prev.filter !== next.filter
      ) {
        return { ...next, pagination: { ...next.pagination, page: 1 } };
      }
      return next;
    });
  };

  const handleModeChange = (nextMode: string) => {
    if (!nextMode) return;
    const mode = nextMode as ReportMode;
    setQuery((prev) => {
      if (mode === 'pivot' && !prev.columnDimension && activeDataset) {
        const fallbackCol = activeDataset.fields.find(
          (f) =>
            f.capabilities.columnPivot &&
            !prev.rowDimensions.some((r) => r.field === f.id),
        );
        return {
          ...prev,
          mode,
          columnDimension: fallbackCol ? { field: fallbackCol.id } : null,
          pagination: { ...prev.pagination, page: 1 },
        };
      }
      return {
        ...prev,
        mode,
        pagination: { ...prev.pagination, page: 1 },
      };
    });
  };

  const handleSelectSavedView = (viewId: string | null) => {
    setActiveViewId(viewId);
    if (!viewId) {
      setQuery(createDefaultReportQuery(activeDataset?.id ?? 'materials'));
      return;
    }
    const view = savedViews.find((v) => v.id === viewId);
    if (view) {
      setQuery(fromSavedFilters(view.config.filters));
    }
  };

  const handleOpenCreateView = () => {
    setEditingView(null);
    viewForm.reset({ name: '' });
    setViewDialogOpen(true);
  };

  const handleOpenEditView = (view: SavedView<PivotReportSavedFilters>) => {
    setEditingView(view);
    viewForm.reset({ name: view.name });
    setViewDialogOpen(true);
  };

  const handleSubmitView = async (values: { name: string }) => {
    try {
      await saveMutation.mutateAsync({
        name: values.name,
        view: editingView,
        config: {
          version: 1,
          keyword: '',
          filters: toSavedFilters(query),
          columnVisibility: {},
          columnOrder: query.columns,
        },
      });
      setViewDialogOpen(false);
      toast.success(
        intl.formatMessage({
          id: editingView
            ? 'reports.pivot.views.updated'
            : 'reports.pivot.views.created',
        }),
      );
    } catch (error) {
      toast.error(getApiErrorMessage(error));
    }
  };

  const handleSaveCurrentView = async () => {
    if (!activeView) return;
    try {
      await saveMutation.mutateAsync({
        name: activeView.name,
        view: activeView,
        config: {
          ...activeView.config,
          filters: toSavedFilters(query),
          columnOrder: query.columns,
        },
      });
      toast.success(intl.formatMessage({ id: 'reports.pivot.views.updated' }));
    } catch (error) {
      toast.error(getApiErrorMessage(error));
    }
  };

  const handleDeleteView = async () => {
    if (!editingView) return;
    try {
      await deleteMutation.mutateAsync(editingView);
      setViewDialogOpen(false);
      toast.success(intl.formatMessage({ id: 'reports.pivot.views.deleted' }));
    } catch (error) {
      toast.error(getApiErrorMessage(error));
    }
  };

  const renderMainContent = () => {
    if (catalogQuery.isPending) {
      return (
        <div className="flex min-h-0 flex-1 flex-col gap-3 p-4">
          <Skeleton className="h-9 w-80" />
          <Skeleton className="min-h-[320px] flex-1 w-full rounded-md" />
        </div>
      );
    }

    if (catalogQuery.isError) {
      return (
        <div className="flex min-h-0 flex-1 items-center justify-center p-6">
          <ErrorState
            title={intl.formatMessage({
              id: 'reports.pivot.errors.catalogTitle',
            })}
            description={getApiErrorMessage(catalogQuery.error)}
            onRetry={() => void catalogQuery.refetch()}
          />
        </div>
      );
    }

    if (!activeDataset) {
      return (
        <div className="flex min-h-0 flex-1 items-center justify-center p-6">
          <ErrorState
            title={intl.formatMessage({ id: 'reports.pivot.errors.noDataset' })}
            description={intl.formatMessage({
              id: 'reports.pivot.errors.noDatasetDescription',
            })}
          />
        </div>
      );
    }

    return (
      <div className="flex min-h-0 flex-1 overflow-hidden">
        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          {/* Notion-style toolbar */}
          <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-border bg-background px-4 py-2 lg:px-5">
            <ToggleGroup
              type="single"
              variant="outline"
              size="sm"
              value={query.mode}
              onValueChange={handleModeChange}
              aria-label={intl.formatMessage({
                id: 'reports.pivot.mode.label',
              })}
            >
              <ToggleGroupItem value="pivot">
                {intl.formatMessage({ id: 'reports.pivot.mode.pivot' })}
              </ToggleGroupItem>
              <ToggleGroupItem value="group">
                {intl.formatMessage({ id: 'reports.pivot.mode.group' })}
              </ToggleGroupItem>
              <ToggleGroupItem value="detail">
                {intl.formatMessage({ id: 'reports.pivot.mode.detail' })}
              </ToggleGroupItem>
            </ToggleGroup>

            <Popover open={filterOpen} onOpenChange={setFilterOpen}>
              <PopoverTrigger asChild>
                <Button type="button" variant="outline" size="sm">
                  <Filter aria-hidden="true" className="size-3.5" />
                  <span>
                    {intl.formatMessage({ id: 'reports.pivot.filter.button' })}
                  </span>
                  {activeFilterCount > 0 ? (
                    <Badge variant="primary" appearance="light" size="sm">
                      {activeFilterCount}
                    </Badge>
                  ) : null}
                </Button>
              </PopoverTrigger>
              <PopoverContent align="start" className="w-[min(780px,92vw)] p-3">
                <NotionFilterBuilder
                  dataset={activeDataset}
                  value={query.filter}
                  onChange={(nextFilter) =>
                    updateQuery((prev) => ({
                      ...prev,
                      filter: nextFilter,
                      pagination: { ...prev.pagination, page: 1 },
                    }))
                  }
                />
              </PopoverContent>
            </Popover>

            <Popover open={sortOpen} onOpenChange={setSortOpen}>
              <PopoverTrigger asChild>
                <Button type="button" variant="outline" size="sm">
                  <ArrowUpDown aria-hidden="true" className="size-3.5" />
                  <span>
                    {intl.formatMessage({ id: 'reports.pivot.sort.button' })}
                  </span>
                  {query.sort.length > 0 ? (
                    <Badge variant="secondary" appearance="light" size="sm">
                      {query.sort.length}
                    </Badge>
                  ) : null}
                </Button>
              </PopoverTrigger>
              <PopoverContent align="start" className="w-[min(540px,92vw)] p-3">
                <PivotSortBuilder
                  dataset={activeDataset}
                  mode={query.mode}
                  rowDimensionFields={query.rowDimensions.map((d) => d.field)}
                  measureIds={query.measures}
                  value={query.sort}
                  onChange={(nextSort) =>
                    updateQuery((prev) => ({ ...prev, sort: nextSort }))
                  }
                />
              </PopoverContent>
            </Popover>

            <div className="ms-auto min-w-0">
              <SavedViewsToolbar
                views={savedViews}
                activeViewId={activeViewId}
                canManage={Boolean(userId)}
                isLoading={savedViewsQuery.isPending}
                isDirty={isDirty}
                isSaving={saveMutation.isPending}
                onSelect={handleSelectSavedView}
                onCreate={handleOpenCreateView}
                onEdit={handleOpenEditView}
                onSaveCurrent={() => void handleSaveCurrentView()}
              />
            </div>
          </div>

          {/* Main result area */}
          <div className="flex min-h-0 flex-1 flex-col p-4 lg:p-5">
            {reportQuery.isError ? (
              <ErrorState
                title={intl.formatMessage({
                  id: 'reports.pivot.errors.queryTitle',
                })}
                description={getApiErrorMessage(reportQuery.error)}
                onRetry={() => void reportQuery.refetch()}
              />
            ) : reportQuery.isPending ? (
              <div className="flex min-h-0 flex-1 flex-col gap-2">
                <Skeleton className="h-10 w-full rounded-md" />
                <Skeleton className="h-10 w-full rounded-md" />
                <Skeleton className="h-10 w-full rounded-md" />
                <Skeleton className="h-10 w-full rounded-md" />
                <Skeleton className="h-10 w-full rounded-md" />
              </div>
            ) : !reportQuery.data ? (
              <Skeleton className="min-h-[260px] flex-1 w-full rounded-md" />
            ) : reportQuery.data.mode === 'detail' ? (
              <PivotDetailTable
                dataset={activeDataset}
                result={reportQuery.data}
                isFetching={reportQuery.isFetching}
                onPaginationChange={(page, pageSize) =>
                  setQuery((prev) => ({
                    ...prev,
                    pagination: { page, pageSize },
                  }))
                }
              />
            ) : (
              <PivotResultTable
                dataset={activeDataset}
                result={reportQuery.data}
                showTotals={query.options.includeTotals}
              />
            )}
          </div>
        </div>

        {configOpen ? (
          <PivotConfigPanel
            dataset={activeDataset}
            query={query}
            onChange={updateQuery}
            disabled={reportQuery.isPending && !reportQuery.data}
          />
        ) : null}
      </div>
    );
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="shrink-0 px-4 pt-4 pb-3 border-b border-border lg:px-5 lg:pt-5">
        <PageHeader
          title={intl.formatMessage({ id: 'reports.pivot.title' })}
          icon={PROJECT_FEATURE_ICONS.pivotReports}
          actions={
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="md"
                onClick={() => {
                  void catalogQuery.refetch();
                  void reportQuery.refetch();
                }}
                loading={reportQuery.isFetching && !reportQuery.isPending}
                loadingText={intl.formatMessage({
                  id: 'reports.pivot.actions.refreshing',
                })}
              >
                <RefreshCw aria-hidden="true" />
                {intl.formatMessage({ id: 'reports.pivot.actions.refresh' })}
              </Button>
              <Button
                type="button"
                variant="outline"
                size="md"
                onClick={() => setConfigOpen((prev) => !prev)}
              >
                {configOpen ? (
                  <PanelRightClose aria-hidden="true" />
                ) : (
                  <PanelRightOpen aria-hidden="true" />
                )}
                {intl.formatMessage({ id: 'reports.pivot.config.title' })}
              </Button>
            </div>
          }
        />
      </div>

      {renderMainContent()}

      <SavedViewFormDialog
        open={viewDialogOpen}
        onOpenChange={setViewDialogOpen}
        mode={editingView ? 'edit' : 'create'}
        title={intl.formatMessage({
          id: editingView
            ? 'reports.pivot.views.editTitle'
            : 'reports.pivot.views.createTitle',
        })}
        form={viewForm}
        onSubmit={(values) => void handleSubmitView(values)}
        isSaving={saveMutation.isPending || deleteMutation.isPending}
        onDelete={editingView ? () => void handleDeleteView() : undefined}
      />
    </div>
  );
}
