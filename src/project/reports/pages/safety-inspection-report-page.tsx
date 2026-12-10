import { useCallback, useEffect, useMemo, useState } from 'react';
import { ROUTES } from '@/constants/routes';
import { loadEpsOwnerEmployees } from '@/project/custodians/api/custodians.api';
import {
  EpsTeamSelect,
  EpsUnitSelect,
} from '@/project/custodians/components/custodian-catalog-selects';
import { EpsEmployeeSelect } from '@/project/custodians/components/eps-employee-select';
import type { EpsEmployeeCatalogEntry } from '@/project/custodians/model/custodian';
import { MaterialGroupSelect } from '@/project/material-groups/components/material-group-select';
import { useMaterialGroupsQuery } from '@/project/material-groups/hooks/use-material-groups';
import type { MaterialGroup } from '@/project/material-groups/model/material-group';
import { getMaterialGroupDescendantIds } from '@/project/material-groups/model/material-group-tree';
import { useMaterialModelsQuery } from '@/project/material-models/hooks/use-material-models';
import { MATERIAL_PERMISSION_CODES } from '@/project/materials/model/material-permissions';
import { MaterialModelSelectionDialog } from '@/project/receipts/components/material-model-selection-dialog';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowUpRight,
  BadgeCheck,
  BarChart3,
  Boxes,
  ChevronDown,
  ChevronUp,
  CircleAlert,
  Clock3,
  FileSpreadsheet,
  Folder,
  TableProperties,
  X,
} from 'lucide-react';
import { useIntl } from 'react-intl';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { PROJECT_FEATURE_ICONS } from '@/config/project-feature-icons';
import { formatDate } from '@/lib/date';
import { getApiErrorMessage } from '@/lib/errors';
import { mergeSearchParams } from '@/lib/search-params';
import { SpreadsheetError } from '@/lib/spreadsheets/xlsx';
import { useUser } from '@/providers/user-provider';
import { useWorkspace } from '@/providers/workspace-provider';
import { AdminMetricStrip } from '@/components/ui/admin-metric-strip';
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
import { Progress } from '@/components/ui/progress';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { MaterialIdentity } from '@/components/material-identity';
import { SafetyInspectionReportOrganizationChart } from '../charts/safety-inspection-organization.chart.generated';
import { ReportPeriodSelect } from '../components/report-period-select';
import { useSafetyInspectionReportQuery } from '../hooks/use-safety-inspection-report';
import {
  resolveReportPeriod,
  type ReportPeriodKey,
} from '../model/report-period';
import type {
  SafetyInspectionReportFilters,
  SafetyInspectionReportItem,
  SafetyInspectionReportModel,
  SafetyInspectionReportOrganizationChartPoint,
  SafetyInspectionReportOrganizationCount,
  SafetyInspectionReportTeamCount,
} from '../model/safety-inspection-report';
import {
  readSafetyInspectionReportUrlState,
  SAFETY_INSPECTION_REPORT_SEARCH_PARAMS,
} from '../model/safety-inspection-report-url';
import { createSafetyInspectionReportExport } from '../spreadsheet/safety-inspection-report-export';

const EMPTY_GROUPS: MaterialGroup[] = [];
const EMPTY_REPORT_ITEMS: SafetyInspectionReportItem[] = [];
const EMPTY_REPORT_MODELS: SafetyInspectionReportModel[] = [];
const EMPTY_ORGANIZATION_COUNTS: SafetyInspectionReportOrganizationCount[] = [];
const EMPTY_TEAM_COUNTS: SafetyInspectionReportTeamCount[] = [];
const EMPTY_SELECTED_MODEL_IDS: string[] = [];
interface SafetyInspectionReportModelProgress {
  modelId: string;
  modelCode: string;
  modelName: string;
  modelUnit: string | null;
  materialCount: number;
  completedMaterialCount: number;
  completedPercent: number;
}

interface SafetyInspectionReportGroupCards {
  id: string;
  code: string;
  name: string;
  totalMaterials: number;
  models: SafetyInspectionReportModelProgress[];
}

interface SafetyInspectionOrganizationDetailLabels {
  organization: string;
  materialCount: string;
  inspectedPercent: string;
  nearestDueDate: string;
}

function SafetyInspectionOrganizationDetails({
  data,
  labels,
  formatCount,
  formatPercent,
}: {
  data: SafetyInspectionReportOrganizationChartPoint[];
  labels: SafetyInspectionOrganizationDetailLabels;
  formatCount: (value: number) => string;
  formatPercent: (value: number) => string;
}) {
  return (
    <div
      className="min-w-0 overflow-x-auto rounded-md border border-border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
      role="region"
      tabIndex={0}
      aria-label={labels.organization}
    >
      <table className="w-full min-w-[35rem] table-fixed text-sm">
        <colgroup>
          <col style={{ width: '28%' }} />
          <col style={{ width: '22%' }} />
          <col style={{ width: '20%' }} />
          <col style={{ width: '30%' }} />
        </colgroup>
        <thead>
          <tr className="bg-primary/10 text-primary">
            <th scope="col" className="px-2 py-2 text-left font-semibold">
              {labels.organization}
            </th>
            <th scope="col" className="px-2 py-2 text-right font-semibold">
              {labels.materialCount}
            </th>
            <th scope="col" className="px-2 py-2 text-right font-semibold">
              {labels.inspectedPercent}
            </th>
            <th scope="col" className="px-2 py-2 text-right font-semibold">
              {labels.nearestDueDate}
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {data.map((entry) => {
            const inspectedPercent = entry.materialCount
              ? Math.min(1, entry.completedMaterialCount / entry.materialCount)
              : 0;

            return (
              <tr key={entry.fullName} className="align-middle">
                <td className="px-2 py-1.5">
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <span
                        tabIndex={0}
                        className="block min-w-0 truncate font-medium text-foreground"
                      >
                        {entry.name}
                      </span>
                    </TooltipTrigger>
                    <TooltipContent
                      variant="light"
                      className="max-w-sm whitespace-normal break-words"
                    >
                      {entry.fullName}
                    </TooltipContent>
                  </Tooltip>
                </td>
                <td colSpan={2} className="px-1.5 py-1">
                  <div className="relative grid min-h-7 grid-cols-2 items-center overflow-hidden rounded-sm bg-muted/50">
                    <span
                      aria-hidden="true"
                      className="absolute inset-y-0 left-0 bg-admin-success-dot/20"
                      style={{ width: `${inspectedPercent * 100}%` }}
                    />
                    <span className="relative z-10 px-2 text-right tabular-nums text-foreground">
                      {formatCount(entry.materialCount)}
                    </span>
                    <span className="relative z-10 px-2 text-right tabular-nums text-foreground">
                      {formatPercent(inspectedPercent)}
                    </span>
                  </div>
                </td>
                <td className="px-2 py-1.5 text-right tabular-nums text-foreground">
                  {entry.nearestDueDate
                    ? formatDate(new Date(entry.nearestDueDate + 'T00:00:00'))
                    : '—'}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function toEmployeeOption(employee: EpsEmployeeCatalogEntry) {
  return {
    value: employee.id,
    label: `${employee.name} · ${employee.code}`,
    searchableText: `${employee.name} ${employee.code}`,
    data: employee,
  };
}

export function SafetyInspectionReportPage({
  embedded = false,
}: {
  embedded?: boolean;
} = {}) {
  const intl = useIntl();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { hasPermission, userId } = useUser();
  const { isPermissionsPending } = useWorkspace();
  const canView = hasPermission(MATERIAL_PERMISSION_CODES.view);
  const currentYearRange = resolveReportPeriod('current-year');
  const currentYear = Number(currentYearRange.from.slice(0, 4));
  const urlState = readSafetyInspectionReportUrlState(
    searchParams,
    currentYear,
  );
  const {
    selectedPeriod,
    selectedPeriodYear,
    startDate,
    endDate,
    groupId,
    modelId,
    epsDepartmentId,
    epsTeamId,
    epsEmployeeId,
    epsEmployeeCode,
    organizationView,
  } = urlState;
  const updateReportSearchParams = useCallback(
    (updates: Record<string, string | number | null | undefined>) => {
      setSearchParams((current) => mergeSearchParams(current, updates), {
        replace: true,
      });
    },
    [setSearchParams],
  );
  useEffect(() => {
    const queryKeys = SAFETY_INSPECTION_REPORT_SEARCH_PARAMS;
    const updates: Record<string, string | number | null> =
      selectedPeriod !== undefined
        ? {
            [queryKeys.period]: selectedPeriod,
            [queryKeys.year]: selectedPeriodYear,
            [queryKeys.startDate]: null,
            [queryKeys.endDate]: null,
          }
        : {
            [queryKeys.period]: null,
            [queryKeys.year]: selectedPeriodYear,
            [queryKeys.startDate]: startDate,
            [queryKeys.endDate]: endDate,
          };
    updates[queryKeys.organizationView] = organizationView;

    const hasChanges = Object.entries(updates).some(([key, value]) =>
      value === null || value === undefined || value === ''
        ? searchParams.has(key)
        : searchParams.get(key) !== String(value),
    );
    if (hasChanges) updateReportSearchParams(updates);
  }, [
    endDate,
    organizationView,
    searchParams,
    selectedPeriod,
    selectedPeriodYear,
    startDate,
    updateReportSearchParams,
  ]);
  const [selectedEpsEmployee, setSelectedEpsEmployee] =
    useState<EpsEmployeeCatalogEntry | null>(null);
  const [isFiltersExpanded, setIsFiltersExpanded] = useState(false);
  const [isModelSelectionOpen, setIsModelSelectionOpen] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const canLoadFilters = !isPermissionsPending && canView;
  const selectedEmployeeLookupQuery = useQuery({
    queryKey: [
      'project',
      'reports',
      'safety-inspection-selected-employee',
      userId,
      epsEmployeeId,
      epsEmployeeCode,
      epsDepartmentId,
      epsTeamId,
    ],
    queryFn: async ({ signal }) => {
      const result = await loadEpsOwnerEmployees(
        {
          search: epsEmployeeCode,
          departmentId: epsDepartmentId || undefined,
          teamId: epsTeamId || undefined,
          page: 1,
          pageSize: 100,
          accessMode: 'view',
        },
        signal,
      );
      return (
        result.items.find((employee) => employee.id === epsEmployeeId) ?? null
      );
    },
    enabled:
      canLoadFilters &&
      Boolean(epsEmployeeId && epsEmployeeCode) &&
      selectedEpsEmployee?.id !== epsEmployeeId,
    retry: 0,
  });
  const resolvedSelectedEpsEmployee =
    selectedEpsEmployee?.id === epsEmployeeId
      ? selectedEpsEmployee
      : selectedEmployeeLookupQuery.data?.id === epsEmployeeId
        ? selectedEmployeeLookupQuery.data
        : null;
  const selectedEpsEmployeeOption = resolvedSelectedEpsEmployee
    ? toEmployeeOption(resolvedSelectedEpsEmployee)
    : epsEmployeeId
      ? {
          value: epsEmployeeId,
          label: epsEmployeeCode || epsEmployeeId,
          searchableText: epsEmployeeCode || epsEmployeeId,
        }
      : undefined;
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
      epsDepartmentId: epsDepartmentId || undefined,
      epsTeamId: epsTeamId || undefined,
      epsEmployeeId: epsEmployeeId || undefined,
    }),
    [
      endDate,
      epsDepartmentId,
      epsEmployeeId,
      epsTeamId,
      groupId,
      modelId,
      startDate,
    ],
  );
  const reportQuery = useSafetyInspectionReportQuery(
    reportFilters,
    canLoadFilters &&
      validDateRange &&
      !groupsQuery.isPending &&
      !groupsQuery.isError,
  );
  const items = reportQuery.data?.items ?? EMPTY_REPORT_ITEMS;
  const models = reportQuery.data?.models ?? EMPTY_REPORT_MODELS;
  const organizationCounts =
    reportQuery.data?.organizationCounts ?? EMPTY_ORGANIZATION_COUNTS;
  const teamCounts = reportQuery.data?.teamCounts ?? EMPTY_TEAM_COUNTS;
  const organizationBreakdown =
    reportQuery.data?.organizationBreakdown ?? 'unit';
  const isTeamBreakdown = organizationBreakdown === 'team';
  const summaryTotalCount = reportQuery.data?.totalMaterials ?? 0;
  const getSummaryPercent = (count: number) =>
    summaryTotalCount > 0 ? count / summaryTotalCount : 0;
  const reportSummaryMetrics = [
    {
      key: 'total',
      labelId: 'reports.safetyInspection.summary.total',
      count: summaryTotalCount,
      valueClassName: 'text-foreground',
      icon: Boxes,
      iconClassName: 'text-primary',
    },
    {
      key: 'completed',
      labelId: 'reports.safetyInspection.summary.completed',
      count: reportQuery.data?.completedMaterials ?? 0,
      valueClassName: 'text-admin-success-text',
      icon: BadgeCheck,
      iconClassName: 'text-admin-success-text',
      percentage: getSummaryPercent(reportQuery.data?.completedMaterials ?? 0),
    },
    {
      key: 'inProgress',
      labelId: 'reports.safetyInspection.summary.inProgress',
      count: reportQuery.data?.inProgressMaterials ?? 0,
      valueClassName: 'text-admin-amber-primary',
      icon: Clock3,
      iconClassName: 'text-admin-amber-primary',
      percentage: getSummaryPercent(reportQuery.data?.inProgressMaterials ?? 0),
    },
    {
      key: 'notInspected',
      labelId: 'reports.safetyInspection.summary.notInspected',
      count: reportQuery.data?.notInspectedMaterials ?? 0,
      valueClassName: 'text-admin-red-primary',
      icon: CircleAlert,
      iconClassName: 'text-admin-red-primary',
      percentage: getSummaryPercent(
        reportQuery.data?.notInspectedMaterials ?? 0,
      ),
    },
  ];
  const epsOrganizationCounts = organizationCounts.filter(
    (
      organization,
    ): organization is Extract<
      SafetyInspectionReportOrganizationCount,
      { unitSourceType: 'eps_department' }
    > => organization.unitSourceType === 'eps_department',
  );
  const externalOrganizationCount = organizationCounts.find(
    (
      organization,
    ): organization is Extract<
      SafetyInspectionReportOrganizationCount,
      { unitSourceType: 'external' }
    > => organization.unitSourceType === 'external',
  );
  const organizationChartData = useMemo<
    SafetyInspectionReportOrganizationChartPoint[]
  >(
    () =>
      isTeamBreakdown
        ? teamCounts.map((team) => {
            const teamName =
              team.teamShortName ||
              team.teamCode ||
              team.teamName ||
              intl.formatMessage({
                id: 'reports.safetyInspection.cards.unassignedTeam',
              });
            const fullTeamName = team.teamName || teamName;

            return {
              name: teamName,
              fullName: `${fullTeamName} — ${team.unitName}`,
              materialCount: team.materialCount,
              completedMaterialCount: team.completedMaterialCount,
              nearestDueDate: team.nearestDueDate,
              inProgressMaterialCount: team.inProgressMaterialCount,
              notInspectedMaterialCount: team.notInspectedMaterialCount,
            };
          })
        : [
            ...epsOrganizationCounts.map((organization) => ({
              name:
                organization.unitShortName ||
                organization.unitCode ||
                organization.unitName,
              fullName: organization.unitName,
              materialCount: organization.materialCount,
              completedMaterialCount: organization.completedMaterialCount,
              nearestDueDate: organization.nearestDueDate,
              inProgressMaterialCount: organization.inProgressMaterialCount,
              notInspectedMaterialCount: organization.notInspectedMaterialCount,
            })),
            ...(externalOrganizationCount
              ? [
                  {
                    name: intl.formatMessage({
                      id: 'reports.safetyInspection.cards.externalOrganizations',
                    }),
                    fullName: intl.formatMessage({
                      id: 'reports.safetyInspection.cards.externalOrganizations',
                    }),
                    materialCount: externalOrganizationCount.materialCount,
                    completedMaterialCount:
                      externalOrganizationCount.completedMaterialCount,
                    nearestDueDate: externalOrganizationCount.nearestDueDate,
                    inProgressMaterialCount:
                      externalOrganizationCount.inProgressMaterialCount,
                    notInspectedMaterialCount:
                      externalOrganizationCount.notInspectedMaterialCount,
                  },
                ]
              : []),
          ],
    [
      epsOrganizationCounts,
      externalOrganizationCount,
      intl,
      isTeamBreakdown,
      teamCounts,
    ],
  );
  const organizationCountsTitle = intl.formatMessage({
    id: isTeamBreakdown
      ? 'reports.safetyInspection.cards.teamCountsTitle'
      : 'reports.safetyInspection.cards.organizationCountsTitle',
  });
  const modelCatalogById = useMemo(
    () => new Map((modelsQuery.data ?? []).map((model) => [model.id, model])),
    [modelsQuery.data],
  );
  const selectedModel = modelCatalogById.get(modelId);
  const reportGroups = useMemo<SafetyInspectionReportGroupCards[]>(() => {
    const countsByModel = new Map<
      string,
      {
        materialCount: number;
        completedMaterialCount: number;
      }
    >();
    for (const item of items) {
      const modelCounts = countsByModel.get(item.modelId) ?? {
        materialCount: 0,
        completedMaterialCount: 0,
      };
      modelCounts.materialCount += item.materialCount;
      modelCounts.completedMaterialCount += item.completedMaterialCount;
      countsByModel.set(item.modelId, modelCounts);
    }

    const groupsById = new Map(groups.map((group) => [group.id, group]));
    const getDisplayGroup = (sourceGroupId: string) => {
      if (groupId) return groupsById.get(groupId);

      let displayGroup = groupsById.get(sourceGroupId);
      const visited = new Set<string>();
      while (displayGroup?.parentId && !visited.has(displayGroup.id)) {
        visited.add(displayGroup.id);
        const parentGroup = groupsById.get(displayGroup.parentId);
        if (!parentGroup) break;
        displayGroup = parentGroup;
      }
      return displayGroup;
    };

    const grouped = new Map<string, SafetyInspectionReportGroupCards>();
    for (const model of models) {
      const displayGroup = getDisplayGroup(model.groupId);
      if (!displayGroup) continue;

      const counts = countsByModel.get(model.modelId) ?? {
        materialCount: 0,
        completedMaterialCount: 0,
      };
      const group = grouped.get(displayGroup.id) ?? {
        id: displayGroup.id,
        code: displayGroup.code,
        name: displayGroup.name,
        totalMaterials: 0,
        models: [],
      };
      const completedPercent = counts.materialCount
        ? Math.round(
            (counts.completedMaterialCount / counts.materialCount) * 100,
          )
        : 0;

      group.totalMaterials += counts.materialCount;
      group.models.push({
        modelId: model.modelId,
        modelCode: model.modelCode,
        modelName: model.modelName,
        modelUnit: model.modelUnit,
        materialCount: counts.materialCount,
        completedMaterialCount: counts.completedMaterialCount,
        completedPercent,
      });
      grouped.set(displayGroup.id, group);
    }

    return [...grouped.values()];
  }, [groupId, groups, items, models]);
  const isAuthorized = !isPermissionsPending && canView;

  const handleExport = async () => {
    const summary = reportQuery.data;
    if (!summary) return;

    setIsExporting(true);
    try {
      const { fileName, blob } = await createSafetyInspectionReportExport(
        reportFilters,
        summary,
      );
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = fileName;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      toast.success(
        intl.formatMessage({ id: 'reports.safetyInspection.exportSuccess' }),
      );
    } catch (error) {
      toast.error(
        error instanceof SpreadsheetError
          ? intl.formatMessage({ id: error.message })
          : getApiErrorMessage(error),
      );
    } finally {
      setIsExporting(false);
    }
  };

  const changeDate =
    (field: 'startDate' | 'endDate') => (value: Date | string | undefined) => {
      const nextDate = typeof value === 'string' ? value : '';
      const nextYear = /^\d{4}-\d{2}-\d{2}$/.test(nextDate)
        ? Number(nextDate.slice(0, 4))
        : selectedPeriodYear;
      const queryKeys = SAFETY_INSPECTION_REPORT_SEARCH_PARAMS;
      updateReportSearchParams({
        [queryKeys.startDate]: field === 'startDate' ? nextDate : startDate,
        [queryKeys.endDate]: field === 'endDate' ? nextDate : endDate,
        [queryKeys.period]: null,
        [queryKeys.year]: nextYear,
      });
    };

  const handlePeriodChange = (period: ReportPeriodKey, year: number) => {
    const range = resolveReportPeriod(period, year);
    const queryKeys = SAFETY_INSPECTION_REPORT_SEARCH_PARAMS;
    updateReportSearchParams({
      [queryKeys.period]: period,
      [queryKeys.year]: year,
      [queryKeys.startDate]: range.from,
      [queryKeys.endDate]: range.to,
    });
  };

  const organizationCountsCard = (
    <Tabs
      className="min-w-0 max-w-full"
      value={organizationView}
      onValueChange={(value) => {
        if (value === 'chart' || value === 'details') {
          updateReportSearchParams({
            [SAFETY_INSPECTION_REPORT_SEARCH_PARAMS.organizationView]: value,
          });
        }
      }}
    >
      <Card className="min-w-0">
        <CardHeader className="flex flex-col gap-3 pb-2 sm:flex-row sm:items-start sm:justify-between">
          <CardHeading className="min-w-0">
            <CardTitle>{organizationCountsTitle}</CardTitle>
          </CardHeading>
          <TabsList
            variant="button"
            size="sm"
            aria-label={intl.formatMessage({
              id: 'reports.safetyInspection.cards.viewSelector',
            })}
          >
            <TabsTrigger value="chart">
              <BarChart3 aria-hidden="true" />
              {intl.formatMessage({
                id: 'reports.safetyInspection.chart.view',
              })}
            </TabsTrigger>
            <TabsTrigger value="details">
              <TableProperties aria-hidden="true" />
              {intl.formatMessage({
                id: 'reports.safetyInspection.cards.detailView',
              })}
            </TabsTrigger>
          </TabsList>
        </CardHeader>
        <TabsContent value="chart" className="mt-0">
          <CardContent className="min-w-0">
            <div
              className="min-w-0"
              role="region"
              aria-label={organizationCountsTitle}
            >
              <SafetyInspectionReportOrganizationChart
                data={organizationChartData}
                labels={{
                  total: intl.formatMessage({
                    id: 'reports.safetyInspection.cards.totalMaterialsInPeriod',
                  }),
                  completed: intl.formatMessage({
                    id: 'reports.safetyInspection.chart.completed',
                  }),
                  inProgress: intl.formatMessage({
                    id: 'reports.safetyInspection.chart.inProgress',
                  }),
                  notInspected: intl.formatMessage({
                    id: 'reports.safetyInspection.chart.notInspected',
                  }),
                }}
                formatCount={(value) => intl.formatNumber(value)}
                formatPercent={(value) =>
                  intl.formatNumber(value, {
                    style: 'percent',
                    maximumFractionDigits: 0,
                  })
                }
              />
            </div>
          </CardContent>
        </TabsContent>
        <TabsContent value="details" className="mt-0">
          <CardContent className="min-w-0">
            <SafetyInspectionOrganizationDetails
              data={organizationChartData}
              labels={{
                organization: intl.formatMessage({
                  id: isTeamBreakdown
                    ? 'reports.safetyInspection.details.team'
                    : 'reports.safetyInspection.details.unit',
                }),
                materialCount: intl.formatMessage({
                  id: 'reports.safetyInspection.details.materialCount',
                }),
                inspectedPercent: intl.formatMessage({
                  id: 'reports.safetyInspection.details.inspectedPercent',
                }),
                nearestDueDate: intl.formatMessage({
                  id: 'reports.safetyInspection.details.nearestDueDate',
                }),
              }}
              formatCount={(value) => intl.formatNumber(value)}
              formatPercent={(value) =>
                intl.formatNumber(value, {
                  style: 'percent',
                  maximumFractionDigits: 1,
                })
              }
            />
          </CardContent>
        </TabsContent>
      </Card>
    </Tabs>
  );

  return (
    <div
      className={
        embedded
          ? 'w-full min-w-0'
          : 'flex h-full min-h-0 w-full min-w-0 flex-col'
      }
    >
      {!embedded ? (
        <div className="shrink-0 px-admin-page-x py-admin-page-header-y">
          <PageHeader
            title={intl.formatMessage({ id: 'reports.safetyInspection.title' })}
            icon={PROJECT_FEATURE_ICONS.reports}
            showBackButton
            backLabel={intl.formatMessage({
              id: 'reports.safetyInspection.back',
            })}
            onBack={() => navigate(ROUTES.PROJECT.REPORTS)}
            actions={
              <Button
                type="button"
                variant="primary"
                size="md"
                loading={isExporting}
                loadingText={intl.formatMessage({
                  id: 'reports.safetyInspection.exporting',
                })}
                disabled={
                  !isAuthorized ||
                  !validDateRange ||
                  reportQuery.isPending ||
                  reportQuery.isFetching ||
                  reportQuery.isError ||
                  isExporting ||
                  !reportQuery.data ||
                  reportQuery.data.totalMaterials === 0
                }
                onClick={() => void handleExport()}
              >
                <FileSpreadsheet aria-hidden="true" />
                {intl.formatMessage({ id: 'reports.safetyInspection.export' })}
              </Button>
            }
          />
        </div>
      ) : null}
      <ScrollArea
        className={embedded ? 'min-w-0' : 'min-h-0 min-w-0 flex-1'}
        viewportClassName={
          embedded
            ? 'h-auto w-full min-w-0 max-w-full overflow-x-hidden'
            : 'h-full w-full min-w-0 max-w-full overflow-x-hidden'
        }
      >
        <div
          className={`w-full min-w-0 max-w-full space-y-admin-page-section ${
            embedded ? 'pb-1' : 'px-admin-page-x pb-admin-page-y'
          }`}
        >
          <Card className="w-full min-w-0 max-w-full">
            <CardContent className="min-w-0 space-y-4">
              {!isAuthorized ? (
                isPermissionsPending ? (
                  <div className="space-y-4">
                    <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
                      {Array.from({ length: 3 }, (_, index) => (
                        <Skeleton key={index} className="h-9 w-full" />
                      ))}
                    </div>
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
                  <div className="grid min-w-0 gap-x-5 gap-y-3 md:grid-cols-[minmax(0,1fr)_auto]">
                    <div className="min-w-0">
                      <div className="grid min-w-0 gap-x-5 gap-y-3 md:grid-cols-2 lg:grid-cols-3">
                        <div className="grid min-w-0 grid-cols-[7.5rem_minmax(0,1fr)] items-center gap-3">
                          <Label>
                            {intl.formatMessage({
                              id: 'reports.safetyInspection.filters.period',
                            })}
                          </Label>
                          <ReportPeriodSelect
                            key={selectedPeriodYear}
                            value={selectedPeriod}
                            valueYear={selectedPeriodYear}
                            initialYear={selectedPeriodYear}
                            onChange={handlePeriodChange}
                          />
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
                            onChange={changeDate('startDate')}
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
                            onChange={changeDate('endDate')}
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
                      <div
                        aria-hidden={!isFiltersExpanded}
                        inert={!isFiltersExpanded}
                        className={`grid min-w-0 overflow-hidden motion-safe:transition-[grid-template-rows] motion-safe:duration-300 motion-safe:ease-in-out ${
                          isFiltersExpanded
                            ? 'grid-rows-[1fr]'
                            : 'grid-rows-[0fr]'
                        }`}
                      >
                        <div className="min-h-0 min-w-0 overflow-hidden">
                          <div className="space-y-4 pt-4">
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
                                      updateReportSearchParams({
                                        [SAFETY_INSPECTION_REPORT_SEARCH_PARAMS.groupId]:
                                          value,
                                        [SAFETY_INSPECTION_REPORT_SEARCH_PARAMS.modelId]:
                                          null,
                                      });
                                    }}
                                    placeholder={intl.formatMessage({
                                      id: 'reports.safetyInspection.filters.allGroups',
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
                                    onClick={() =>
                                      setIsModelSelectionOpen(true)
                                    }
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
                                        onClick={() =>
                                          updateReportSearchParams({
                                            [SAFETY_INSPECTION_REPORT_SEARCH_PARAMS.modelId]:
                                              null,
                                          })
                                        }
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
                                <Label>
                                  {intl.formatMessage({
                                    id: 'project.materials.fields.epsUnit',
                                  })}
                                </Label>
                                <EpsUnitSelect
                                  aria-label={intl.formatMessage({
                                    id: 'project.materials.fields.epsUnit',
                                  })}
                                  value={epsDepartmentId}
                                  onChange={(value) => {
                                    setSelectedEpsEmployee(null);
                                    updateReportSearchParams({
                                      [SAFETY_INSPECTION_REPORT_SEARCH_PARAMS.departmentId]:
                                        value,
                                      [SAFETY_INSPECTION_REPORT_SEARCH_PARAMS.teamId]:
                                        null,
                                      [SAFETY_INSPECTION_REPORT_SEARCH_PARAMS.employeeId]:
                                        null,
                                      [SAFETY_INSPECTION_REPORT_SEARCH_PARAMS.employeeCode]:
                                        null,
                                    });
                                  }}
                                  canDeselect
                                  size="md"
                                  className="w-full min-w-0"
                                  disabled={!isAuthorized}
                                />
                              </div>
                              <div className="grid min-w-0 grid-cols-[7.5rem_minmax(0,1fr)] items-center gap-3">
                                <Label>
                                  {intl.formatMessage({
                                    id: 'project.handover.partyDialog.epsTeam',
                                  })}
                                </Label>
                                <EpsTeamSelect
                                  aria-label={intl.formatMessage({
                                    id: 'project.handover.partyDialog.epsTeam',
                                  })}
                                  departmentId={epsDepartmentId || undefined}
                                  value={epsTeamId}
                                  onChange={(value) => {
                                    setSelectedEpsEmployee(null);
                                    updateReportSearchParams({
                                      [SAFETY_INSPECTION_REPORT_SEARCH_PARAMS.teamId]:
                                        value,
                                      [SAFETY_INSPECTION_REPORT_SEARCH_PARAMS.employeeId]:
                                        null,
                                      [SAFETY_INSPECTION_REPORT_SEARCH_PARAMS.employeeCode]:
                                        null,
                                    });
                                  }}
                                  canDeselect
                                  size="md"
                                  className="w-full min-w-0"
                                  disabled={!isAuthorized || !epsDepartmentId}
                                />
                              </div>
                              <div className="grid min-w-0 grid-cols-[7.5rem_minmax(0,1fr)] items-center gap-3">
                                <Label>
                                  {intl.formatMessage({
                                    id: 'project.handover.partyDialog.epsEmployee',
                                  })}
                                </Label>
                                <EpsEmployeeSelect
                                  aria-label={intl.formatMessage({
                                    id: 'project.handover.partyDialog.epsEmployee',
                                  })}
                                  accessMode="view"
                                  departmentId={epsDepartmentId || undefined}
                                  teamId={epsTeamId || undefined}
                                  value={epsEmployeeId}
                                  selectedOption={selectedEpsEmployeeOption}
                                  onSelect={(option) => {
                                    const employee = option?.data ?? null;
                                    setSelectedEpsEmployee(employee);
                                    updateReportSearchParams({
                                      [SAFETY_INSPECTION_REPORT_SEARCH_PARAMS.employeeId]:
                                        employee?.id,
                                      [SAFETY_INSPECTION_REPORT_SEARCH_PARAMS.employeeCode]:
                                        employee?.code,
                                    });
                                  }}
                                  canDeselect
                                  enabled={
                                    isAuthorized && Boolean(epsDepartmentId)
                                  }
                                  className="w-full min-w-0"
                                  disabled={!isAuthorized || !epsDepartmentId}
                                />
                              </div>
                            </div>
                            {modelsQuery.isError ? (
                              <ErrorState
                                className="min-h-28"
                                title={intl.formatMessage({
                                  id: 'reports.safetyInspection.errors.modelsTitle',
                                })}
                                description={getApiErrorMessage(
                                  modelsQuery.error,
                                )}
                                retryLabel={intl.formatMessage({
                                  id: 'common.actions.retry',
                                })}
                                onRetry={() => void modelsQuery.refetch()}
                              />
                            ) : null}
                          </div>
                        </div>
                      </div>
                      {!validDateRange ? (
                        <p
                          role="alert"
                          className="mt-4 text-sm text-destructive"
                        >
                          {intl.formatMessage({
                            id: 'reports.safetyInspection.filters.invalidRange',
                          })}
                        </p>
                      ) : null}
                    </div>
                    {embedded ? (
                      <Button
                        type="button"
                        variant="outline"
                        size="md"
                        className="justify-self-end md:col-start-2 md:row-start-1"
                        onClick={() => {
                          const search = searchParams.toString();
                          navigate({
                            pathname: ROUTES.PROJECT.SAFETY_INSPECTION_REPORT,
                            search: search ? `?${search}` : '',
                          });
                        }}
                      >
                        <ArrowUpRight aria-hidden="true" />
                        {intl.formatMessage({
                          id: 'reports.safetyInspection.viewDetails',
                        })}
                      </Button>
                    ) : (
                      <Button
                        type="button"
                        variant="ghost"
                        size="md"
                        className="justify-self-end md:col-start-2 md:row-start-1"
                        aria-label={intl.formatMessage({
                          id: isFiltersExpanded
                            ? 'reports.safetyInspection.filters.collapse'
                            : 'reports.safetyInspection.filters.expand',
                        })}
                        aria-expanded={isFiltersExpanded}
                        onClick={() =>
                          setIsFiltersExpanded((expanded) => !expanded)
                        }
                      >
                        {intl.formatMessage({
                          id: 'reports.safetyInspection.filters.advanced',
                        })}
                        {isFiltersExpanded ? (
                          <ChevronUp aria-hidden="true" />
                        ) : (
                          <ChevronDown aria-hidden="true" />
                        )}
                      </Button>
                    )}
                  </div>
                </>
              )}
            </CardContent>
          </Card>

          {isAuthorized &&
          validDateRange &&
          !groupsQuery.isError &&
          !reportQuery.isError ? (
            <AdminMetricStrip
              label={intl.formatMessage({
                id: 'reports.safetyInspection.summary.total',
              })}
              items={reportSummaryMetrics.map((metric) => {
                const MetricIcon = metric.icon;
                const percentage =
                  'percentage' in metric ? metric.percentage : undefined;
                return {
                  key: metric.key,
                  label: reportQuery.isPending ? (
                    <Skeleton className="h-4 w-36" />
                  ) : (
                    intl.formatMessage({ id: metric.labelId })
                  ),
                  value: reportQuery.isPending ? (
                    <Skeleton className="h-7 w-24" />
                  ) : (
                    <span className={metric.valueClassName}>
                      {intl.formatNumber(metric.count)}
                    </span>
                  ),
                  icon: (
                    <MetricIcon className={`size-4 ${metric.iconClassName}`} />
                  ),
                  detail:
                    percentage ===
                    undefined ? undefined : reportQuery.isPending ? (
                      <Skeleton className="h-4 w-14" />
                    ) : (
                      <span className={metric.valueClassName}>
                        {intl.formatNumber(percentage, {
                          style: 'percent',
                          maximumFractionDigits: 1,
                        })}
                      </span>
                    ),
                };
              })}
            />
          ) : null}

          {embedded &&
          isAuthorized &&
          validDateRange &&
          !groupsQuery.isError ? (
            reportQuery.isError ? (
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
              <Skeleton className="h-72 w-full" />
            ) : (
              <section className="grid min-w-0 grid-cols-1 gap-admin-page-section">
                {organizationCountsCard}
                {models.length === 0 ? (
                  <EmptyState
                    icon={PROJECT_FEATURE_ICONS.reports}
                    title={intl.formatMessage({
                      id: 'reports.safetyInspection.results.emptyTitle',
                    })}
                    description={intl.formatMessage({
                      id: 'reports.safetyInspection.results.emptyDescription',
                    })}
                    className="min-h-[12rem]"
                  />
                ) : null}
              </section>
            )
          ) : null}

          {!embedded &&
          isAuthorized &&
          validDateRange &&
          !groupsQuery.isError ? (
            reportQuery.isError ? (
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
              <div className="grid min-w-0 gap-4">
                <Skeleton className="h-72 w-full" />
              </div>
            ) : models.length === 0 ? (
              <section className="grid min-w-0 grid-cols-1 gap-admin-page-section">
                {organizationCountsCard}
                {organizationCounts.some(
                  (item) => item.materialCount > 0,
                ) ? null : (
                  <EmptyState
                    icon={PROJECT_FEATURE_ICONS.reports}
                    title={intl.formatMessage({
                      id: 'reports.safetyInspection.results.emptyTitle',
                    })}
                    description={intl.formatMessage({
                      id: 'reports.safetyInspection.results.emptyDescription',
                    })}
                    className="min-h-[22rem]"
                  />
                )}
              </section>
            ) : (
              <section className="grid min-w-0 grid-cols-1 gap-admin-page-section">
                {organizationCountsCard}
                <div className="grid min-w-0 grid-cols-1 gap-admin-page-section">
                  {reportGroups.map((group) => (
                    <Card key={group.id} className="min-w-0">
                      <CardHeader className="pb-2">
                        <div className="flex w-full min-w-0 flex-wrap items-center justify-between gap-4">
                          <div className="flex min-w-0 items-center gap-3">
                            <span className="flex size-10 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
                              <Folder aria-hidden="true" className="size-5" />
                            </span>
                            <CardHeading className="min-w-0 space-y-1">
                              <CardTitle>{group.name}</CardTitle>
                              <CardDescription>
                                {intl.formatMessage({
                                  id: 'reports.safetyInspection.cards.groupCode',
                                })}
                                : {group.code}
                              </CardDescription>
                            </CardHeading>
                          </div>
                          <div className="shrink-0 text-end">
                            <div className="text-metric font-semibold tabular-nums text-foreground">
                              {intl.formatNumber(group.totalMaterials)}
                            </div>
                            <CardDescription>
                              {intl.formatMessage({
                                id: 'reports.safetyInspection.cards.totalMaterialsInPeriod',
                              })}
                            </CardDescription>
                          </div>
                        </div>
                      </CardHeader>
                      <CardContent className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
                        {group.models.map((model) => {
                          const progressVariant =
                            model.completedPercent === 100
                              ? 'success'
                              : model.completedPercent === 0
                                ? 'destructive'
                                : 'primary';
                          const completedLabel = intl.formatMessage(
                            {
                              id: 'reports.safetyInspection.cards.inspectedPercent',
                            },
                            {
                              percent: intl.formatNumber(
                                model.completedPercent,
                              ),
                            },
                          );

                          return (
                            <div
                              key={model.modelId}
                              className="flex min-h-40 min-w-0 flex-col justify-between gap-4 rounded-md border border-border p-4"
                            >
                              <div className="min-w-0">
                                <p className="truncate font-semibold text-foreground">
                                  {model.modelName}
                                  {model.modelUnit
                                    ? ' (' + model.modelUnit + ')'
                                    : ''}
                                </p>
                                <p className="truncate text-sm text-muted-foreground">
                                  {model.modelCode}
                                </p>
                              </div>
                              <div className="space-y-3">
                                <div className="flex items-end justify-between gap-3">
                                  <span className="text-2xl font-semibold tabular-nums text-foreground">
                                    {intl.formatNumber(model.materialCount)}
                                  </span>
                                  <span className="text-right text-sm text-muted-foreground">
                                    {completedLabel}
                                  </span>
                                </div>
                                <Progress
                                  value={model.completedPercent}
                                  variant={progressVariant}
                                  aria-label={completedLabel}
                                />
                              </div>
                            </div>
                          );
                        })}
                      </CardContent>
                    </Card>
                  ))}
                </div>
              </section>
            )
          ) : null}
        </div>
      </ScrollArea>
      <MaterialModelSelectionDialog
        open={isModelSelectionOpen}
        onOpenChange={setIsModelSelectionOpen}
        onConfirm={(selectedModels) =>
          updateReportSearchParams({
            [SAFETY_INSPECTION_REPORT_SEARCH_PARAMS.modelId]:
              selectedModels[0]?.id,
          })
        }
        selectionMode="single"
        groupIds={groupIds}
        selectedModelIds={selectedModelIds}
      />
    </div>
  );
}
