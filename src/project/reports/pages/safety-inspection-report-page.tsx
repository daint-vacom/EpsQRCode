import { useMemo, useState, type UIEvent } from 'react';
import { ROUTES } from '@/constants/routes';
import { MaterialGroupIdentity } from '@/project/material-groups/components/material-group-identity';
import { MaterialGroupSelect } from '@/project/material-groups/components/material-group-select';
import { useMaterialGroupsQuery } from '@/project/material-groups/hooks/use-material-groups';
import type { MaterialGroup } from '@/project/material-groups/model/material-group';
import { getMaterialGroupDescendantIds } from '@/project/material-groups/model/material-group-tree';
import { useMaterialModelsQuery } from '@/project/material-models/hooks/use-material-models';
import { MATERIAL_PERMISSION_CODES } from '@/project/materials/model/material-permissions';
import { MaterialModelSelectionDialog } from '@/project/receipts/components/material-model-selection-dialog';
import { Folder, X } from 'lucide-react';
import { useIntl } from 'react-intl';
import { useNavigate } from 'react-router-dom';
import { PROJECT_FEATURE_ICONS } from '@/config/project-feature-icons';
import { getApiErrorMessage } from '@/lib/errors';
import { useUser } from '@/providers/user-provider';
import { useWorkspace } from '@/providers/workspace-provider';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardHeading,
  CardTitle,
} from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';
import { DatePickerInput } from '@/components/ui/inputs/date-picker-input';
import { Label } from '@/components/ui/label';
import { PageHeader } from '@/components/ui/page-header';
import { ScrollArea } from '@/components/ui/scroll-area';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
  TableRowHeader,
} from '@/components/ui/table';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { MaterialIdentity } from '@/components/material-identity';
import { SafetyInspectionReportGroupChart } from '../charts/safety-inspection-group.chart.generated';
import { SafetyInspectionReportStatusChart } from '../charts/safety-inspection-status.chart.generated';
import { useSafetyInspectionReportQuery } from '../hooks/use-safety-inspection-report';
import type {
  SafetyInspectionReportChartPoint,
  SafetyInspectionReportChartUnit,
  SafetyInspectionReportFilters,
  SafetyInspectionReportItem,
  SafetyInspectionReportModel,
  SafetyInspectionReportStatusChartPoint,
  SafetyInspectionReportUnit,
} from '../model/safety-inspection-report';

const EMPTY_GROUPS: MaterialGroup[] = [];
const EMPTY_REPORT_ITEMS: SafetyInspectionReportItem[] = [];
const EMPTY_REPORT_MODELS: SafetyInspectionReportModel[] = [];
const EMPTY_REPORT_UNITS: SafetyInspectionReportUnit[] = [];
const EMPTY_SELECTED_MODEL_IDS: string[] = [];
const YEAR_OPTIONS_PAGE_SIZE = 10;
const INSPECTION_STATUS_COLORS = {
  notInspected: 'var(--admin-red-primary)',
  inProgress: 'var(--admin-amber-primary)',
  completed: 'var(--color-success-accent,var(--color-green-600))',
} as const;

function getCurrentVietnameseYear() {
  return Number(
    new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Ho_Chi_Minh',
      year: 'numeric',
    }).format(new Date()),
  );
}

function getYearRange(year: number) {
  return { startDate: `${year}-01-01`, endDate: `${year}-12-31` };
}

export function SafetyInspectionReportPage() {
  const intl = useIntl();
  const navigate = useNavigate();
  const { hasPermission } = useUser();
  const { isPermissionsPending } = useWorkspace();
  const canView = hasPermission(MATERIAL_PERMISSION_CODES.view);
  const [groupId, setGroupId] = useState('');
  const [modelId, setModelId] = useState('');
  const [isModelSelectionOpen, setIsModelSelectionOpen] = useState(false);
  const currentYear = getCurrentVietnameseYear();
  const [selectedYear, setSelectedYear] = useState(String(currentYear));
  const [firstYear, setFirstYear] = useState(
    currentYear - YEAR_OPTIONS_PAGE_SIZE,
  );
  const [lastYear, setLastYear] = useState(
    currentYear + YEAR_OPTIONS_PAGE_SIZE,
  );
  const [startDate, setStartDate] = useState(
    getYearRange(currentYear).startDate,
  );
  const [endDate, setEndDate] = useState(getYearRange(currentYear).endDate);
  const canLoadFilters = !isPermissionsPending && canView;
  const groupsQuery = useMaterialGroupsQuery(canLoadFilters);
  const groups = groupsQuery.data ?? EMPTY_GROUPS;
  const activeGroups = useMemo(
    () => groups.filter((group) => group.isActive),
    [groups],
  );
  const groupIds = useMemo(
    () => (groupId ? [...getMaterialGroupDescendantIds(groups, groupId)] : []),
    [groupId, groups],
  );
  const selectedModelIds = useMemo(
    () => (modelId ? [modelId] : EMPTY_SELECTED_MODEL_IDS),
    [modelId],
  );
  const modelsQuery = useMaterialModelsQuery(
    canLoadFilters && Boolean(groupId),
  );
  const validDateRange = Boolean(startDate && endDate && startDate <= endDate);
  const reportFilters = useMemo<SafetyInspectionReportFilters>(
    () => ({
      startDate,
      endDate,
      groupId: groupId || undefined,
      modelId: modelId || undefined,
    }),
    [endDate, groupId, modelId, startDate],
  );
  const reportQuery = useSafetyInspectionReportQuery(
    reportFilters,
    canLoadFilters &&
      Boolean(groupId) &&
      validDateRange &&
      !groupsQuery.isError,
  );
  const items = reportQuery.data?.items ?? EMPTY_REPORT_ITEMS;
  const units = reportQuery.data?.units ?? EMPTY_REPORT_UNITS;
  const models = reportQuery.data?.models ?? EMPTY_REPORT_MODELS;
  const hasData = models.length > 0;
  const visibleUnits = useMemo(() => {
    const totals = new Map<string, number>();
    for (const item of items) {
      totals.set(
        item.unitId,
        (totals.get(item.unitId) ?? 0) + item.materialCount,
      );
    }

    return units.filter((unit) => (totals.get(unit.unitId) ?? 0) > 0);
  }, [items, units]);
  const modelCatalogById = useMemo(
    () => new Map((modelsQuery.data ?? []).map((model) => [model.id, model])),
    [modelsQuery.data],
  );
  const selectedModel = modelCatalogById.get(modelId);
  const countsByModel = useMemo(() => {
    const counts = new Map<string, Map<string, number>>();
    for (const item of items) {
      const modelCounts = counts.get(item.modelId) ?? new Map<string, number>();
      modelCounts.set(
        item.unitId,
        (modelCounts.get(item.unitId) ?? 0) + item.materialCount,
      );
      counts.set(item.modelId, modelCounts);
    }
    return counts;
  }, [items]);
  const statusCountsByModel = useMemo(() => {
    const counts = new Map<string, { completed: number; due: number }>();
    for (const item of items) {
      const modelCounts = counts.get(item.modelId) ?? { completed: 0, due: 0 };
      modelCounts.completed += item.completedMaterialCount;
      modelCounts.due += item.dueMaterialCount;
      counts.set(item.modelId, modelCounts);
    }
    return counts;
  }, [items]);
  const statusChartData = useMemo<
    SafetyInspectionReportStatusChartPoint[]
  >(() => {
    const report = reportQuery.data;
    const isEmpty = !report || report.totalMaterials === 0;

    return [
      {
        name: intl.formatMessage({
          id: 'project.materials.safetyInspection.queue.chart.notInspected',
        }),
        value: report?.notInspectedMaterials ?? 0,
        fill: isEmpty
          ? 'var(--admin-chart-empty)'
          : INSPECTION_STATUS_COLORS.notInspected,
      },
      {
        name: intl.formatMessage({
          id: 'project.materials.safetyInspection.queue.chart.inProgress',
        }),
        value: report?.inProgressMaterials ?? 0,
        fill: isEmpty
          ? 'var(--admin-chart-empty)'
          : INSPECTION_STATUS_COLORS.inProgress,
      },
      {
        name: intl.formatMessage({
          id: 'project.materials.safetyInspection.queue.chart.completed',
        }),
        value: report?.completedMaterials ?? 0,
        fill: isEmpty
          ? 'var(--admin-chart-empty)'
          : INSPECTION_STATUS_COLORS.completed,
      },
    ];
  }, [intl, reportQuery.data]);
  const modelColorIndexById = useMemo(() => {
    const sortedModels = [...models].sort((left, right) =>
      left.modelCode.localeCompare(right.modelCode, 'vi'),
    );

    return new Map(sortedModels.map((model, index) => [model.modelId, index]));
  }, [models]);
  const chartGroups = useMemo(() => {
    const modelCounts = new Map<string, number>();
    for (const [modelId, unitCounts] of countsByModel) {
      modelCounts.set(
        modelId,
        [...unitCounts.values()].reduce((sum, count) => sum + count, 0),
      );
    }
    const grouped = new Map<
      string,
      { code: string; name: string; points: SafetyInspectionReportChartPoint[] }
    >();
    for (const item of models) {
      const group = grouped.get(item.groupId) ?? {
        code: item.groupCode,
        name: item.groupName,
        points: [],
      };
      group.points.push({
        modelId: item.modelId,
        modelCode: item.modelCode,
        modelName: `${item.modelCode} · ${item.modelName}`,
        materialCount: modelCounts.get(item.modelId) ?? 0,
        colorIndex: modelColorIndexById.get(item.modelId) ?? 0,
        unitCounts: {},
      });
      grouped.set(item.groupId, group);
    }
    return [...grouped.entries()].map(([id, group]) => {
      const chartUnits: SafetyInspectionReportChartUnit[] = units
        .filter((unit) =>
          group.points.some(
            (point) =>
              (countsByModel.get(point.modelId)?.get(unit.unitId) ?? 0) > 0,
          ),
        )
        .map((unit, index) => ({
          unitId: unit.unitId,
          unitName: unit.unitName,
          unitShortName: unit.unitShortName,
          seriesKey: `unit_${index}`,
        }));

      return {
        id,
        code: group.code,
        name: group.name,
        units: chartUnits,
        points: group.points.map((point) => ({
          ...point,
          unitCounts: Object.fromEntries(
            chartUnits.map((unit) => [
              unit.seriesKey,
              countsByModel.get(point.modelId)?.get(unit.unitId) ?? 0,
            ]),
          ),
        })),
      };
    });
  }, [countsByModel, modelColorIndexById, models, units]);
  const years = useMemo(
    () =>
      Array.from(
        { length: lastYear - firstYear + 1 },
        (_, index) => firstYear + index,
      ),
    [firstYear, lastYear],
  );
  const yearOptions = years.map(String);
  const isAuthorized = !isPermissionsPending && canView;
  const canRequestReport = isAuthorized && Boolean(groupId) && validDateRange;

  const changeDate =
    (setter: (value: string) => void) => (value: Date | string | undefined) => {
      setter(typeof value === 'string' ? value : '');
      setSelectedYear('custom');
    };

  const handleYearChange = (value: string) => {
    setSelectedYear(value);
    if (value === 'custom') return;
    const range = getYearRange(Number(value));
    setStartDate(range.startDate);
    setEndDate(range.endDate);
  };

  const handleYearOptionsScroll = (event: UIEvent<HTMLDivElement>) => {
    const viewport = event.target;
    if (!(viewport instanceof HTMLDivElement)) return;

    if (viewport.scrollTop <= 0) {
      const previousHeight = viewport.scrollHeight;
      setFirstYear((year) => year - YEAR_OPTIONS_PAGE_SIZE);
      requestAnimationFrame(() => {
        viewport.scrollTop += viewport.scrollHeight - previousHeight;
      });
      return;
    }

    const distanceToBottom =
      viewport.scrollHeight - viewport.clientHeight - viewport.scrollTop;
    if (distanceToBottom <= 24) {
      setLastYear((year) => year + YEAR_OPTIONS_PAGE_SIZE);
    }
  };

  return (
    <div className="flex h-full min-h-0 w-full min-w-0 flex-col">
      <div className="shrink-0 px-4 pt-4 lg:px-5 lg:pt-5">
        <PageHeader
          title={intl.formatMessage({ id: 'reports.safetyInspection.title' })}
          icon={PROJECT_FEATURE_ICONS.reports}
          showBackButton
          backLabel={intl.formatMessage({
            id: 'reports.safetyInspection.back',
          })}
          onBack={() => navigate(ROUTES.PROJECT.REPORTS)}
        />
      </div>
      <ScrollArea
        className="min-h-0 min-w-0 flex-1"
        viewportClassName="h-full w-full min-w-0 max-w-full overflow-x-hidden"
      >
        <div className="w-full min-w-0 max-w-full space-y-4 px-4 pb-4 pt-4 lg:px-5 lg:pb-5 lg:pt-5">
          <Card className="w-full min-w-0 max-w-full">
            <CardContent className="min-w-0 space-y-4">
              {!isAuthorized ? (
                isPermissionsPending ? (
                  <div className="space-y-4">
                    <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
                      {Array.from({ length: 2 }, (_, index) => (
                        <Skeleton key={index} className="h-9 w-full" />
                      ))}
                    </div>
                    <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
                      {Array.from({ length: 3 }, (_, index) => (
                        <Skeleton key={index} className="h-9 w-full" />
                      ))}
                    </div>
                  </div>
                ) : (
                  <ErrorState
                    title={intl.formatMessage({
                      id: 'project.materials.errors.authorizationTitle',
                    })}
                    description={intl.formatMessage({
                      id: 'project.materials.errors.authorization',
                    })}
                  />
                )
              ) : groupsQuery.isError ? (
                <ErrorState
                  title={intl.formatMessage({
                    id: 'reports.safetyInspection.errors.groupsTitle',
                  })}
                  description={getApiErrorMessage(groupsQuery.error)}
                  retryLabel={intl.formatMessage({
                    id: 'common.actions.retry',
                  })}
                  onRetry={() => void groupsQuery.refetch()}
                />
              ) : (
                <>
                  <div className="grid gap-x-5 gap-y-3 md:grid-cols-2 lg:grid-cols-3">
                    <div className="grid min-w-0 grid-cols-[7.5rem_minmax(0,1fr)] items-center gap-3">
                      <Label>
                        {intl.formatMessage({
                          id: 'reports.safetyInspection.filters.group',
                        })}
                      </Label>
                      {groupsQuery.isPending ? (
                        <Skeleton className="h-9 w-full" />
                      ) : (
                        <MaterialGroupSelect
                          ariaLabel={intl.formatMessage({
                            id: 'reports.safetyInspection.filters.group',
                          })}
                          sourceMode="options"
                          groups={activeGroups}
                          value={groupId}
                          onChange={(value) => {
                            setGroupId(value);
                            setModelId('');
                          }}
                          placeholder={intl.formatMessage({
                            id: 'reports.safetyInspection.filters.selectGroup',
                          })}
                          disabled={!isAuthorized}
                          canDeselect
                          size="md"
                        />
                      )}
                    </div>
                    <div className="grid min-w-0 grid-cols-[7.5rem_minmax(0,1fr)] items-center gap-3">
                      <Label>
                        {intl.formatMessage({
                          id: 'reports.safetyInspection.filters.model',
                        })}
                      </Label>
                      <div className="flex min-w-0 items-center gap-2">
                        <Button
                          type="button"
                          variant="ghost"
                          mode="link"
                          size="md"
                          aria-label={intl.formatMessage({
                            id: 'reports.safetyInspection.filters.model',
                          })}
                          onClick={() => setIsModelSelectionOpen(true)}
                          disabled={!groupId}
                        >
                          {intl.formatMessage({
                            id: 'reports.safetyInspection.filters.chooseModel',
                          })}
                        </Button>
                        {selectedModel ? (
                          <>
                            <div className="min-w-0 flex-1">
                              <MaterialIdentity
                                name={selectedModel.name}
                                code={selectedModel.code}
                                imageUrl={selectedModel.imageUrl}
                              />
                            </div>
                            <Button
                              type="button"
                              variant="ghost"
                              mode="icon"
                              size="icon"
                              aria-label={intl.formatMessage({
                                id: 'reports.safetyInspection.filters.clearModel',
                              })}
                              onClick={() => setModelId('')}
                            >
                              <X aria-hidden="true" />
                            </Button>
                          </>
                        ) : null}
                      </div>
                    </div>
                  </div>
                  <div className="grid gap-x-5 gap-y-3 md:grid-cols-2 lg:grid-cols-3">
                    <div className="grid min-w-0 grid-cols-[7.5rem_minmax(0,1fr)] items-center gap-3">
                      <Label htmlFor="safety-report-year">
                        {intl.formatMessage({
                          id: 'reports.safetyInspection.filters.year',
                        })}
                      </Label>
                      <Select
                        value={selectedYear}
                        onValueChange={handleYearChange}
                        onOpenChange={(open) => {
                          if (!open) return;

                          requestAnimationFrame(() => {
                            requestAnimationFrame(() => {
                              const viewport =
                                document.querySelector<HTMLElement>(
                                  '[data-radix-select-viewport]',
                                );
                              const selectedOption =
                                viewport?.querySelector<HTMLElement>(
                                  '[data-state="checked"]',
                                );
                              if (!viewport || !selectedOption) return;

                              const optionTop =
                                selectedOption.getBoundingClientRect().top -
                                viewport.getBoundingClientRect().top +
                                viewport.scrollTop;
                              viewport.scrollTop =
                                optionTop -
                                (viewport.clientHeight -
                                  selectedOption.offsetHeight) /
                                  2;
                            });
                          });
                        }}
                      >
                        <SelectTrigger id="safety-report-year" size="md">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent
                          onViewportScroll={handleYearOptionsScroll}
                        >
                          {yearOptions.map((year) => (
                            <SelectItem key={year} value={year}>
                              {year}
                            </SelectItem>
                          ))}
                          <SelectItem value="custom">
                            {intl.formatMessage({
                              id: 'reports.safetyInspection.filters.customYear',
                            })}
                          </SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="grid min-w-0 grid-cols-[7.5rem_minmax(0,1fr)] items-center gap-3">
                      <Label htmlFor="safety-report-start-date">
                        {intl.formatMessage({
                          id: 'reports.safetyInspection.filters.startDate',
                        })}
                      </Label>
                      <DatePickerInput
                        id="safety-report-start-date"
                        value={startDate}
                        onChange={changeDate(setStartDate)}
                        valueMode="iso-date"
                        variant="md"
                        calendarLabel={intl.formatMessage({
                          id: 'reports.safetyInspection.filters.startDate',
                        })}
                        aria-label={intl.formatMessage({
                          id: 'reports.safetyInspection.filters.startDate',
                        })}
                      />
                    </div>
                    <div className="grid min-w-0 grid-cols-[7.5rem_minmax(0,1fr)] items-center gap-3">
                      <Label htmlFor="safety-report-end-date">
                        {intl.formatMessage({
                          id: 'reports.safetyInspection.filters.endDate',
                        })}
                      </Label>
                      <DatePickerInput
                        id="safety-report-end-date"
                        value={endDate}
                        onChange={changeDate(setEndDate)}
                        valueMode="iso-date"
                        variant="md"
                        calendarLabel={intl.formatMessage({
                          id: 'reports.safetyInspection.filters.endDate',
                        })}
                        aria-label={intl.formatMessage({
                          id: 'reports.safetyInspection.filters.endDate',
                        })}
                      />
                    </div>
                  </div>
                  {modelsQuery.isError ? (
                    <ErrorState
                      className="min-h-28"
                      title={intl.formatMessage({
                        id: 'reports.safetyInspection.errors.modelsTitle',
                      })}
                      description={getApiErrorMessage(modelsQuery.error)}
                      retryLabel={intl.formatMessage({
                        id: 'common.actions.retry',
                      })}
                      onRetry={() => void modelsQuery.refetch()}
                    />
                  ) : null}
                  {!validDateRange ? (
                    <p role="alert" className="text-sm text-destructive">
                      {intl.formatMessage({
                        id: 'reports.safetyInspection.filters.invalidRange',
                      })}
                    </p>
                  ) : null}
                </>
              )}
            </CardContent>
          </Card>

          {isAuthorized && !groupId ? (
            <EmptyState
              icon={PROJECT_FEATURE_ICONS.reports}
              title={intl.formatMessage({
                id: 'reports.safetyInspection.results.selectGroupTitle',
              })}
              description={intl.formatMessage({
                id: 'reports.safetyInspection.results.selectGroupDescription',
              })}
              className="min-h-[22rem]"
            />
          ) : null}

          {isAuthorized && groupId ? (
            <>
              <Card className="min-w-0">
                <CardContent className="min-w-0 p-0">
                  {!validDateRange ? null : groupsQuery.isError ? null : reportQuery.isError ? (
                    <ErrorState
                      title={intl.formatMessage({
                        id: 'reports.safetyInspection.errors.loadTitle',
                      })}
                      description={getApiErrorMessage(reportQuery.error)}
                      retryLabel={intl.formatMessage({
                        id: 'common.actions.retry',
                      })}
                      onRetry={() => void reportQuery.refetch()}
                    />
                  ) : reportQuery.isPending ? (
                    <div className="space-y-5 px-4 pb-5">
                      <div className="mx-auto grid min-h-[15rem] w-full max-w-4xl items-center gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(150px,0.9fr)]">
                        <Skeleton className="mx-auto size-48 rounded-full" />
                        <div className="space-y-4">
                          <Skeleton className="h-5 w-full" />
                          <Skeleton className="h-5 w-full" />
                          <Skeleton className="h-5 w-full" />
                        </div>
                      </div>
                      <Skeleton className="h-64 w-full" />
                    </div>
                  ) : (
                    <>
                      <section className="mx-auto mb-5 w-full max-w-4xl border-b border-border px-4 pb-5">
                        <div className="grid min-h-[15rem] items-center gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(150px,0.9fr)]">
                          <div className="relative mx-auto w-full max-w-56">
                            <SafetyInspectionReportStatusChart
                              data={statusChartData}
                              countLabel={intl.formatMessage({
                                id: 'reports.safetyInspection.chart.statusCountLabel',
                              })}
                              isEmpty={
                                (reportQuery.data?.totalMaterials ?? 0) === 0
                              }
                            />
                            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                              <span className="text-metric font-semibold tabular-nums text-foreground">
                                {intl.formatNumber(
                                  reportQuery.data?.totalMaterials ?? 0,
                                )}
                              </span>
                              <span className="max-w-24 text-xs text-muted-foreground">
                                {intl.formatMessage({
                                  id: 'reports.safetyInspection.chart.statusTotalLabel',
                                })}
                              </span>
                            </div>
                          </div>
                          <div className="divide-y divide-border">
                            {statusChartData.map((point) => (
                              <div
                                key={point.name}
                                className="flex items-center justify-between gap-3 py-3 text-sm first:pt-0 last:pb-0"
                              >
                                <span className="flex min-w-0 items-center gap-2 text-foreground">
                                  <span
                                    className="size-2.5 shrink-0 rounded-full"
                                    style={{ backgroundColor: point.fill }}
                                    aria-hidden="true"
                                  />
                                  <span className="truncate">{point.name}</span>
                                </span>
                                <span className="shrink-0 font-semibold tabular-nums text-foreground">
                                  {intl.formatNumber(point.value)}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      </section>
                      <Table
                        containerClassName="max-h-[34rem] border-y border-border"
                        className="w-max min-w-full border-separate border-spacing-0"
                      >
                        <TableHeader>
                          <TableRow hoverable={false}>
                            <TableHead
                              scope="col"
                              className="sticky top-0 z-20 w-40 min-w-40 max-w-40"
                            >
                              {intl.formatMessage({
                                id: 'reports.safetyInspection.table.group',
                              })}
                            </TableHead>
                            <TableHead
                              scope="col"
                              className="sticky top-0 z-20 min-w-64"
                            >
                              {intl.formatMessage({
                                id: 'reports.safetyInspection.table.model',
                              })}
                            </TableHead>
                            <TableHead
                              scope="col"
                              className="sticky top-0 z-10 min-w-28 text-end"
                            >
                              {intl.formatMessage({
                                id: 'reports.safetyInspection.table.quantity',
                              })}
                            </TableHead>
                            <TableHead
                              scope="col"
                              className="sticky top-0 z-10 min-w-32 text-end"
                            >
                              {intl.formatMessage({
                                id: 'reports.safetyInspection.table.completed',
                              })}
                            </TableHead>
                            <TableHead
                              scope="col"
                              className="sticky top-0 z-10 min-w-32 text-end"
                            >
                              {intl.formatMessage({
                                id: 'reports.safetyInspection.table.due',
                              })}
                            </TableHead>
                            {hasData
                              ? visibleUnits.map((unit) => (
                                  <TableHead
                                    key={unit.unitId}
                                    scope="col"
                                    className="sticky top-0 z-10 min-w-32 text-end"
                                  >
                                    <Tooltip>
                                      <TooltipTrigger asChild>
                                        <span className="block cursor-help truncate">
                                          {unit.unitShortName?.trim() ||
                                            unit.unitName}
                                        </span>
                                      </TooltipTrigger>
                                      <TooltipContent className="max-w-lg whitespace-normal break-words">
                                        {unit.unitName}
                                      </TooltipContent>
                                    </Tooltip>
                                  </TableHead>
                                ))
                              : null}
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {models.length === 0 ? (
                            <TableRow hoverable={false}>
                              <TableCell
                                colSpan={5}
                                className="h-28 text-center"
                              >
                                <span className="text-muted-foreground">
                                  {intl.formatMessage({
                                    id: 'common.state.empty',
                                  })}
                                </span>
                              </TableCell>
                            </TableRow>
                          ) : (
                            models.map((model) => {
                              const counts =
                                countsByModel.get(model.modelId) ??
                                new Map<string, number>();
                              const rowTotal = [...counts.values()].reduce(
                                (sum, count) => sum + count,
                                0,
                              );
                              const statusCounts = statusCountsByModel.get(
                                model.modelId,
                              ) ?? { completed: 0, due: 0 };
                              return (
                                <TableRow key={model.modelId}>
                                  <TableRowHeader
                                    scope="row"
                                    className="w-40 min-w-40 max-w-40 font-medium"
                                  >
                                    <MaterialGroupIdentity
                                      name={model.groupName}
                                    />
                                  </TableRowHeader>
                                  <TableCell className="min-w-64">
                                    <MaterialIdentity
                                      name={model.modelName}
                                      code={model.modelCode}
                                      imageUrl={
                                        modelCatalogById.get(model.modelId)
                                          ?.imageUrl
                                      }
                                    />
                                  </TableCell>
                                  <TableCell className="min-w-28 text-end font-semibold tabular-nums">
                                    {intl.formatNumber(rowTotal)}
                                  </TableCell>
                                  <TableCell className="min-w-32 text-end tabular-nums">
                                    {intl.formatNumber(statusCounts.completed)}
                                  </TableCell>
                                  <TableCell className="min-w-32 text-end tabular-nums">
                                    {intl.formatNumber(statusCounts.due)}
                                  </TableCell>
                                  {visibleUnits.map((unit) => (
                                    <TableCell
                                      key={unit.unitId}
                                      title={unit.unitName}
                                      className="min-w-32 text-end tabular-nums"
                                    >
                                      {intl.formatNumber(
                                        counts.get(unit.unitId) ?? 0,
                                      )}
                                    </TableCell>
                                  ))}
                                </TableRow>
                              );
                            })
                          )}
                        </TableBody>
                        {hasData ? (
                          <TableFooter className="sticky bottom-0 z-10">
                            <TableRow hoverable={false}>
                              <TableRowHeader
                                scope="row"
                                colSpan={2}
                                className="font-semibold"
                              >
                                {intl.formatMessage({
                                  id: 'reports.safetyInspection.table.total',
                                })}
                              </TableRowHeader>
                              <TableCell className="text-end font-semibold tabular-nums">
                                {intl.formatNumber(
                                  reportQuery.data?.totalMaterials ?? 0,
                                )}
                              </TableCell>
                              <TableCell className="text-end font-semibold tabular-nums">
                                {intl.formatNumber(
                                  reportQuery.data?.completedMaterials ?? 0,
                                )}
                              </TableCell>
                              <TableCell className="text-end font-semibold tabular-nums">
                                {intl.formatNumber(
                                  reportQuery.data?.dueMaterials ?? 0,
                                )}
                              </TableCell>
                              {visibleUnits.map((unit) => {
                                const total = items.reduce(
                                  (sum, item) =>
                                    item.unitId === unit.unitId
                                      ? sum + item.materialCount
                                      : sum,
                                  0,
                                );
                                return (
                                  <TableCell
                                    key={unit.unitId}
                                    title={unit.unitName}
                                    className="text-end font-semibold tabular-nums"
                                  >
                                    {intl.formatNumber(total)}
                                  </TableCell>
                                );
                              })}
                            </TableRow>
                          </TableFooter>
                        ) : null}
                      </Table>
                    </>
                  )}
                </CardContent>
              </Card>

              {canRequestReport &&
              !reportQuery.isPending &&
              !reportQuery.isError &&
              models.length > 0 ? (
                <section className="min-w-0">
                  <div className="grid min-w-0 grid-cols-1 gap-4">
                    {chartGroups.map((group) => (
                      <Card key={group.id} className="min-w-0">
                        <CardHeader className="pb-2">
                          <div className="flex w-full min-w-0 items-center gap-3">
                            <span className="flex size-10 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
                              <Folder aria-hidden="true" className="size-5" />
                            </span>
                            <CardHeading className="min-w-0 space-y-1">
                              <CardTitle>{group.name}</CardTitle>
                              <CardDescription>
                                {intl.formatMessage({
                                  id: 'reports.safetyInspection.chart.groupCode',
                                })}
                                : {group.code}
                              </CardDescription>
                            </CardHeading>
                          </div>
                        </CardHeader>
                        <CardContent className="min-w-0">
                          <SafetyInspectionReportGroupChart
                            data={group.points}
                            units={group.units}
                            countLabel={intl.formatMessage({
                              id: 'reports.safetyInspection.chart.countLabel',
                            })}
                          />
                        </CardContent>
                      </Card>
                    ))}
                  </div>
                </section>
              ) : null}
            </>
          ) : null}
        </div>
      </ScrollArea>
      <MaterialModelSelectionDialog
        open={isModelSelectionOpen}
        onOpenChange={setIsModelSelectionOpen}
        onConfirm={(selectedModels) => setModelId(selectedModels[0]?.id ?? '')}
        selectionMode="single"
        groupIds={groupIds}
        selectedModelIds={selectedModelIds}
      />
    </div>
  );
}
