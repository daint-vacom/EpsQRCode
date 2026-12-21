import { useCallback, useEffect, useMemo, useState } from 'react';
import { buildPath, ROUTES } from '@/constants/routes';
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
import { MaterialSafetyInspectionPlanChart } from '@/project/material-safety-inspections/charts/material-safety-inspection-plan.chart.generated';
import { MATERIAL_PERMISSION_CODES } from '@/project/materials/model/material-permissions';
import { MaterialModelSelectionDialog } from '@/project/receipts/components/material-model-selection-dialog';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowLeft,
  ArrowUpRight,
  BadgeCheck,
  BarChart3,
  Boxes,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  CircleAlert,
  Clock3,
  FileSpreadsheet,
  Folder,
  PieChart,
  TableProperties,
  X,
} from 'lucide-react';
import { createPortal } from 'react-dom';
import { useIntl } from 'react-intl';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { PROJECT_FEATURE_ICONS } from '@/config/project-feature-icons';
import { formatDate } from '@/lib/date';
import { getApiErrorMessage } from '@/lib/errors';
import { mergeSearchParams } from '@/lib/search-params';
import { SpreadsheetError } from '@/lib/spreadsheets/xlsx';
import { useUser } from '@/providers/user-provider';
import { useWorkspace } from '@/providers/workspace-provider';
import {
  AdminMetricStrip,
  AdminMetricStripSkeleton,
} from '@/components/ui/admin-metric-strip';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardHeader,
  CardHeading,
  CardTitle,
} from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';
import { DatePickerInput } from '@/components/ui/inputs/date-picker-input';
import { Label } from '@/components/ui/label';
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
import { SafetyInspectionReportStatusChart } from '../charts/safety-inspection-status.chart.generated';
import { ReportPeriodSelect } from '../components/report-period-select';
import {
  useSafetyInspectionDashboardExtrasQuery,
  useSafetyInspectionReportQuery,
} from '../hooks/use-safety-inspection-report';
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
  SafetyInspectionReportStatusChartPoint,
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
  completedMaterials: number;
  completedPercent: number;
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
  onSelectUnit,
}: {
  data: SafetyInspectionReportOrganizationChartPoint[];
  labels: SafetyInspectionOrganizationDetailLabels;
  formatCount: (value: number) => string;
  formatPercent: (value: number) => string;
  onSelectUnit?: (unitId: string) => void;
}) {
  return (
    <div
      className="min-w-0 overflow-x-auto rounded-md border border-border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
      role="region"
      tabIndex={0}
      aria-label={labels.organization}
    >
      <table className="w-full min-w-[35rem] table-fixed text-xs">
        <colgroup>
          <col style={{ width: '28%' }} />
          <col style={{ width: '22%' }} />
          <col style={{ width: '20%' }} />
          <col style={{ width: '30%' }} />
        </colgroup>
        <thead>
          <tr className="bg-muted/60 text-muted-foreground">
            <th scope="col" className="px-2.5 py-1.5 text-left font-medium">
              {labels.organization}
            </th>
            <th scope="col" className="px-2.5 py-1.5 text-right font-medium">
              {labels.materialCount}
            </th>
            <th scope="col" className="px-2.5 py-1.5 text-right font-medium">
              {labels.inspectedPercent}
            </th>
            <th scope="col" className="px-2.5 py-1.5 text-right font-medium">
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
              <tr
                key={entry.fullName}
                className="align-middle transition-colors hover:bg-muted/30"
              >
                <td className="px-2.5 py-1.5">
                  <Tooltip>
                    <TooltipTrigger asChild>
                      {onSelectUnit && entry.unitId ? (
                        <button
                          type="button"
                          onClick={() => onSelectUnit(entry.unitId!)}
                          className="block max-w-full cursor-pointer truncate text-left font-medium text-primary hover:underline"
                        >
                          {entry.name}
                        </button>
                      ) : (
                        <span
                          tabIndex={0}
                          className="block min-w-0 truncate font-medium text-foreground"
                        >
                          {entry.name}
                        </span>
                      )}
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
                  <div className="relative grid min-h-6 grid-cols-2 items-center overflow-hidden rounded-sm bg-muted/50">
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
                <td className="px-2.5 py-1.5 text-right tabular-nums text-muted-foreground">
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
  embedded = true,
  headerActionsTarget = null,
}: {
  embedded?: boolean;
  headerActionsTarget?: HTMLElement | null;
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
  const [typeOrGroupTab, setTypeOrGroupTab] = useState<'types' | 'groups'>(
    'types',
  );
  const [expandedGroupIds, setExpandedGroupIds] = useState<Set<string>>(
    () => new Set(),
  );
  const toggleGroupExpanded = useCallback((targetGroupId: string) => {
    setExpandedGroupIds((prev) => {
      const next = new Set(prev);
      if (next.has(targetGroupId)) {
        next.delete(targetGroupId);
      } else {
        next.add(targetGroupId);
      }
      return next;
    });
  }, []);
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
  const dashboardExtrasQuery = useSafetyInspectionDashboardExtrasQuery(
    {
      startDate,
      endDate,
      year: selectedPeriodYear,
      groupId: groupId || undefined,
      modelId: modelId || undefined,
      epsDepartmentId: epsDepartmentId || undefined,
      epsTeamId: epsTeamId || undefined,
      epsEmployeeId: epsEmployeeId || undefined,
    },
    embedded &&
      canLoadFilters &&
      validDateRange &&
      !groupsQuery.isPending &&
      !groupsQuery.isError,
  );
  const dashboardExtras = dashboardExtrasQuery.data;
  const monthlyPlanChartData = useMemo(
    () =>
      (dashboardExtras?.monthlyPlan ?? []).map((point) => ({
        ...point,
        monthLabel: `T${point.month}`,
      })),
    [dashboardExtras?.monthlyPlan],
  );
  const resultUrgencyPoints = useMemo<SafetyInspectionReportStatusChartPoint[]>(
    () =>
      dashboardExtras
        ? [
            {
              name: intl.formatMessage({
                id: 'reports.safetyInspection.dashboard.statusPassed',
              }),
              value: dashboardExtras.passedMaterials,
              fill: 'var(--admin-success-text, #388e2f)',
            },
            {
              name: intl.formatMessage({
                id: 'reports.safetyInspection.dashboard.statusFailed',
              }),
              value: dashboardExtras.failedMaterials,
              fill: 'var(--admin-red-primary, #b42318)',
            },
            {
              name: intl.formatMessage({
                id: 'reports.safetyInspection.dashboard.statusInProgress',
              }),
              value: reportQuery.data?.inProgressMaterials ?? 0,
              fill: 'var(--admin-amber-primary, #fe9a00)',
            },
            {
              name: intl.formatMessage({
                id: 'reports.safetyInspection.dashboard.statusOverdue',
              }),
              value: dashboardExtras.overdueMaterials,
              fill: 'var(--admin-red-dark, #8e1c16)',
            },
            {
              name: intl.formatMessage({
                id: 'reports.safetyInspection.dashboard.statusUpcoming',
              }),
              value: dashboardExtras.upcoming30DaysMaterials,
              fill: 'var(--admin-primary, #1677ff)',
            },
          ]
        : [],
    [dashboardExtras, intl, reportQuery.data?.inProgressMaterials],
  );
  const resultUrgencyTotal = resultUrgencyPoints.reduce(
    (sum, item) => sum + item.value,
    0,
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
      valueClassName: 'text-admin-red-dark',
      icon: CircleAlert,
      iconClassName: 'text-admin-red-dark',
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
              unitId: organization.unitId,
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
        completedMaterials: 0,
        completedPercent: 0,
        models: [],
      };
      const completedPercent = counts.materialCount
        ? Math.round(
            (counts.completedMaterialCount / counts.materialCount) * 100,
          )
        : 0;

      group.totalMaterials += counts.materialCount;
      group.completedMaterials += counts.completedMaterialCount;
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

    return [...grouped.values()]
      .map((group) => ({
        ...group,
        completedPercent: group.totalMaterials
          ? Math.round((group.completedMaterials / group.totalMaterials) * 100)
          : 0,
        models: [...group.models].sort(
          (a, b) =>
            a.completedPercent - b.completedPercent ||
            b.materialCount - a.materialCount ||
            a.modelName.localeCompare(b.modelName, 'vi'),
        ),
      }))
      .sort(
        (a, b) =>
          a.completedPercent - b.completedPercent ||
          b.totalMaterials - a.totalMaterials ||
          a.name.localeCompare(b.name, 'vi'),
      );
  }, [groupId, groups, items, models]);
  const overdueByGroupId = useMemo(
    () =>
      new Map(
        (dashboardExtras?.groupBreakdown ?? []).map((item) => [
          item.groupId,
          item.overdueCount,
        ]),
      ),
    [dashboardExtras?.groupBreakdown],
  );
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
      document.body.appendChild(link);
      link.click();
      link.remove();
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
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <CardHeading className="min-w-0">
              <CardTitle>{organizationCountsTitle}</CardTitle>
            </CardHeading>
            {embedded && epsDepartmentId ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() =>
                  updateReportSearchParams({
                    [SAFETY_INSPECTION_REPORT_SEARCH_PARAMS.departmentId]: null,
                    [SAFETY_INSPECTION_REPORT_SEARCH_PARAMS.teamId]: null,
                    [SAFETY_INSPECTION_REPORT_SEARCH_PARAMS.employeeId]: null,
                    [SAFETY_INSPECTION_REPORT_SEARCH_PARAMS.employeeCode]: null,
                  })
                }
              >
                <ArrowLeft aria-hidden="true" />
                {intl.formatMessage({
                  id: 'reports.safetyInspection.dashboard.backToAllUnits',
                })}
              </Button>
            ) : null}
          </div>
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
              onSelectUnit={
                embedded && !isTeamBreakdown
                  ? (unitId) =>
                      updateReportSearchParams({
                        [SAFETY_INSPECTION_REPORT_SEARCH_PARAMS.departmentId]:
                          unitId,
                        [SAFETY_INSPECTION_REPORT_SEARCH_PARAMS.teamId]: null,
                      })
                  : undefined
              }
            />
          </CardContent>
        </TabsContent>
      </Card>
    </Tabs>
  );

  const exportHeaderAction = (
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
      {intl.formatMessage({
        id: 'reports.safetyInspection.export',
      })}
    </Button>
  );

  return (
    <div className="w-full min-w-0">
      {headerActionsTarget
        ? createPortal(exportHeaderAction, headerActionsTarget)
        : null}
      <ScrollArea
        className="min-w-0"
        viewportClassName="h-auto w-full min-w-0 max-w-full overflow-x-hidden"
      >
        <div className="w-full min-w-0 max-w-full space-y-admin-page-section pb-1">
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
                  </div>
                </>
              )}
            </CardContent>
          </Card>

          {isAuthorized &&
          validDateRange &&
          !groupsQuery.isError &&
          !reportQuery.isError ? (
            reportQuery.isPending ? (
              <AdminMetricStripSkeleton
                label={intl.formatMessage({
                  id: 'reports.safetyInspection.summary.total',
                })}
              />
            ) : (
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
                    label: intl.formatMessage({ id: metric.labelId }),
                    value: (
                      <span className={metric.valueClassName}>
                        {intl.formatNumber(metric.count)}
                      </span>
                    ),
                    icon: (
                      <MetricIcon
                        className={`size-4 ${metric.iconClassName}`}
                      />
                    ),
                    detail: (() => {
                      if (embedded && dashboardExtras) {
                        if (metric.key === 'total') {
                          return dashboardExtras.inspectionTypeBreakdown
                            .length > 0
                            ? intl.formatMessage(
                                {
                                  id: 'reports.safetyInspection.dashboard.typesApplied',
                                },
                                {
                                  count: intl.formatNumber(
                                    dashboardExtras.inspectionTypeBreakdown
                                      .length,
                                  ),
                                },
                              )
                            : undefined;
                        }
                        if (metric.key === 'completed' && percentage != null) {
                          return (
                            <span>
                              <span className={metric.valueClassName}>
                                {intl.formatNumber(percentage, {
                                  style: 'percent',
                                  maximumFractionDigits: 1,
                                })}
                              </span>
                              {' · '}
                              <span>
                                {intl.formatMessage(
                                  {
                                    id: 'reports.safetyInspection.dashboard.passedFailed',
                                  },
                                  {
                                    passed: intl.formatNumber(
                                      dashboardExtras.passedMaterials,
                                    ),
                                    failed: intl.formatNumber(
                                      dashboardExtras.failedMaterials,
                                    ),
                                  },
                                )}
                              </span>
                            </span>
                          );
                        }
                        if (
                          metric.key === 'notInspected' &&
                          percentage != null
                        ) {
                          return (
                            <span>
                              <span className={metric.valueClassName}>
                                {intl.formatNumber(percentage, {
                                  style: 'percent',
                                  maximumFractionDigits: 1,
                                })}
                              </span>
                              {' · '}
                              <span>
                                {intl.formatMessage(
                                  {
                                    id: 'reports.safetyInspection.dashboard.overdueUpcoming',
                                  },
                                  {
                                    overdue: intl.formatNumber(
                                      dashboardExtras.overdueMaterials,
                                    ),
                                    upcoming: intl.formatNumber(
                                      dashboardExtras.upcoming30DaysMaterials,
                                    ),
                                  },
                                )}
                              </span>
                            </span>
                          );
                        }
                      }

                      return percentage === undefined ? undefined : (
                        <span className={metric.valueClassName}>
                          {intl.formatNumber(percentage, {
                            style: 'percent',
                            maximumFractionDigits: 1,
                          })}
                        </span>
                      );
                    })(),
                  };
                })}
              />
            )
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
              <div className="space-y-admin-page-section">
                <div className="grid gap-admin-page-section lg:grid-cols-2">
                  <Skeleton className="h-72 min-w-0 rounded-[var(--radius-admin-card)]" />
                  <Skeleton className="h-72 min-w-0 rounded-[var(--radius-admin-card)]" />
                </div>
                <Skeleton className="h-72 w-full rounded-[var(--radius-admin-card)]" />
                <div className="grid gap-admin-page-section lg:grid-cols-2">
                  <Skeleton className="h-64 min-w-0 rounded-[var(--radius-admin-card)]" />
                  <Skeleton className="h-64 min-w-0 rounded-[var(--radius-admin-card)]" />
                </div>
              </div>
            ) : (
              <section className="grid min-w-0 grid-cols-1 gap-admin-page-section">
                {/* Row 2: 12-Month Plan + Results & Urgency Donut */}
                {dashboardExtrasQuery.isError ? (
                  <ErrorState
                    title={intl.formatMessage({
                      id: 'reports.safetyInspection.errors.loadTitle',
                    })}
                    description={getApiErrorMessage(dashboardExtrasQuery.error)}
                    retryLabel={intl.formatMessage({
                      id: 'common.actions.retry',
                    })}
                    onRetry={() => void dashboardExtrasQuery.refetch()}
                  />
                ) : dashboardExtrasQuery.isPending ? (
                  <div className="grid gap-admin-page-section lg:grid-cols-2">
                    <Skeleton className="h-72 min-w-0 rounded-[var(--radius-admin-card)]" />
                    <Skeleton className="h-72 min-w-0 rounded-[var(--radius-admin-card)]" />
                  </div>
                ) : dashboardExtras ? (
                  <div className="grid gap-admin-page-section lg:grid-cols-2">
                    <Card className="h-full min-w-0 overflow-hidden">
                      <CardHeader className="items-start">
                        <div className="flex min-w-0 items-center gap-2.5">
                          <BarChart3
                            className="size-5 shrink-0 text-primary"
                            aria-hidden="true"
                          />
                          <CardTitle>
                            {intl.formatMessage(
                              {
                                id: 'reports.safetyInspection.dashboard.monthlyPlanTitle',
                              },
                              { year: selectedPeriodYear },
                            )}
                          </CardTitle>
                        </div>
                      </CardHeader>
                      <CardContent className="min-w-0 pt-0">
                        {monthlyPlanChartData.every(
                          (point) =>
                            point.completed === 0 &&
                            point.inProgress === 0 &&
                            point.notInspected === 0,
                        ) ? (
                          <EmptyState
                            icon={BarChart3}
                            title={intl.formatMessage({
                              id: 'reports.safetyInspection.dashboard.monthlyPlanEmpty',
                            })}
                            className="min-h-[220px]"
                          />
                        ) : (
                          <MaterialSafetyInspectionPlanChart
                            data={monthlyPlanChartData}
                            labels={{
                              notInspected: intl.formatMessage({
                                id: 'reports.safetyInspection.chart.notInspected',
                              }),
                              inProgress: intl.formatMessage({
                                id: 'reports.safetyInspection.chart.inProgress',
                              }),
                              completed: intl.formatMessage({
                                id: 'reports.safetyInspection.chart.completed',
                              }),
                            }}
                            className="h-[244px]"
                          />
                        )}
                      </CardContent>
                    </Card>

                    <Card className="h-full min-w-0 overflow-hidden">
                      <CardHeader className="items-start">
                        <div className="flex min-w-0 items-center gap-2.5">
                          <PieChart
                            className="size-5 shrink-0 text-primary"
                            aria-hidden="true"
                          />
                          <CardTitle>
                            {intl.formatMessage({
                              id: 'reports.safetyInspection.dashboard.resultUrgencyTitle',
                            })}
                          </CardTitle>
                        </div>
                      </CardHeader>
                      <CardContent className="min-w-0 pt-0">
                        {resultUrgencyTotal === 0 ? (
                          <EmptyState
                            icon={PieChart}
                            title={intl.formatMessage({
                              id: 'reports.safetyInspection.dashboard.resultUrgencyEmpty',
                            })}
                            className="min-h-[220px]"
                          />
                        ) : (
                          <div className="flex min-w-0 flex-col items-center gap-3 sm:flex-row sm:items-center">
                            <div className="relative h-[180px] w-[180px] shrink-0">
                              <SafetyInspectionReportStatusChart
                                data={resultUrgencyPoints}
                                countLabel={intl.formatMessage({
                                  id: 'reports.safetyInspection.chart.statusCountLabel',
                                })}
                                className="h-[180px] w-full aspect-auto"
                              />
                              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                                <span className="text-xl font-semibold tabular-nums text-foreground">
                                  {intl.formatNumber(resultUrgencyTotal)}
                                </span>
                                <span className="max-w-24 text-xs text-muted-foreground">
                                  {intl.formatMessage({
                                    id: 'reports.safetyInspection.chart.statusCountLabel',
                                  })}
                                </span>
                              </div>
                            </div>
                            <div className="min-w-0 flex-1 space-y-2">
                              {resultUrgencyPoints.map((point) => (
                                <div
                                  key={point.name}
                                  className="flex items-center justify-between gap-2 text-sm"
                                >
                                  <span className="flex min-w-0 items-center gap-2 text-muted-foreground">
                                    <span
                                      aria-hidden="true"
                                      className="size-2.5 shrink-0 rounded-sm"
                                      style={{ backgroundColor: point.fill }}
                                    />
                                    <span className="truncate">
                                      {point.name}
                                    </span>
                                  </span>
                                  <span className="shrink-0 font-medium tabular-nums text-foreground">
                                    {intl.formatNumber(point.value)}{' '}
                                    <span className="font-normal text-muted-foreground">
                                      (
                                      {intl.formatNumber(
                                        point.value / resultUrgencyTotal,
                                        {
                                          style: 'percent',
                                          maximumFractionDigits: 1,
                                        },
                                      )}
                                      )
                                    </span>
                                  </span>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </CardContent>
                    </Card>
                  </div>
                ) : null}

                {/* Row 3: Organization / Team Progress Card */}
                {organizationCountsCard}

                {/* Row 4: Types & Groups Progress + Urgent Overdue/Upcoming Alerts */}
                {dashboardExtras ? (
                  <div className="grid gap-admin-page-section lg:grid-cols-2">
                    <Tabs
                      value={typeOrGroupTab}
                      onValueChange={(value) => {
                        if (value === 'types' || value === 'groups') {
                          setTypeOrGroupTab(value);
                        }
                      }}
                      className="min-w-0"
                    >
                      <Card className="h-full min-w-0 overflow-hidden">
                        <CardHeader className="flex flex-row items-center justify-between gap-2">
                          <CardTitle>
                            {intl.formatMessage({
                              id: 'reports.safetyInspection.dashboard.typeAndGroupTitle',
                            })}
                          </CardTitle>
                          <TabsList variant="button" size="sm">
                            <TabsTrigger value="types">
                              {intl.formatMessage({
                                id: 'reports.safetyInspection.dashboard.typesTab',
                              })}
                            </TabsTrigger>
                            <TabsTrigger value="groups">
                              {intl.formatMessage({
                                id: 'reports.safetyInspection.dashboard.groupsTab',
                              })}
                            </TabsTrigger>
                          </TabsList>
                        </CardHeader>
                        <CardContent className="min-w-0 pt-0">
                          <TabsContent value="types" className="mt-0 space-y-3">
                            {dashboardExtras.inspectionTypeBreakdown.length ===
                            0 ? (
                              <EmptyState
                                icon={BadgeCheck}
                                title={intl.formatMessage({
                                  id: 'reports.safetyInspection.dashboard.typesEmpty',
                                })}
                                className="min-h-[160px]"
                              />
                            ) : (
                              dashboardExtras.inspectionTypeBreakdown.map(
                                (item) => {
                                  const pct =
                                    item.totalCount > 0
                                      ? Math.round(
                                          (item.completedCount /
                                            item.totalCount) *
                                            100,
                                        )
                                      : 0;
                                  return (
                                    <div
                                      key={item.typeId}
                                      className="space-y-1"
                                    >
                                      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                                        <span className="truncate font-medium text-foreground">
                                          {item.typeName}
                                        </span>
                                        <span className="flex shrink-0 items-center gap-2 tabular-nums">
                                          <span className="text-xs text-muted-foreground">
                                            {intl.formatNumber(
                                              item.completedCount,
                                            )}
                                            /
                                            {intl.formatNumber(item.totalCount)}{' '}
                                            ({pct}%)
                                          </span>
                                          {item.overdueCount > 0 ? (
                                            <Badge
                                              variant="destructive"
                                              appearance="light"
                                              size="sm"
                                            >
                                              {intl.formatMessage(
                                                {
                                                  id: 'reports.safetyInspection.dashboard.overdueBadge',
                                                },
                                                {
                                                  count: intl.formatNumber(
                                                    item.overdueCount,
                                                  ),
                                                },
                                              )}
                                            </Badge>
                                          ) : null}
                                          {item.failedCount > 0 ? (
                                            <Badge
                                              variant="warning"
                                              appearance="light"
                                              size="sm"
                                            >
                                              {intl.formatMessage(
                                                {
                                                  id: 'reports.safetyInspection.dashboard.failedBadge',
                                                },
                                                {
                                                  count: intl.formatNumber(
                                                    item.failedCount,
                                                  ),
                                                },
                                              )}
                                            </Badge>
                                          ) : null}
                                        </span>
                                      </div>
                                      <Progress
                                        value={pct}
                                        variant={
                                          pct === 100
                                            ? 'success'
                                            : item.overdueCount > 0
                                              ? 'destructive'
                                              : 'primary'
                                        }
                                        className="h-2"
                                      />
                                    </div>
                                  );
                                },
                              )
                            )}
                          </TabsContent>
                          <TabsContent
                            value="groups"
                            className="mt-0 space-y-2.5"
                          >
                            {reportGroups.length === 0 ? (
                              <EmptyState
                                icon={Folder}
                                title={intl.formatMessage({
                                  id: 'reports.safetyInspection.dashboard.groupsEmpty',
                                })}
                                className="min-h-[160px]"
                              />
                            ) : (
                              reportGroups.map((group) => {
                                const isExpanded = expandedGroupIds.has(
                                  group.id,
                                );
                                const overdueCount =
                                  overdueByGroupId.get(group.id) ?? 0;

                                return (
                                  <div
                                    key={group.id}
                                    className="overflow-hidden rounded-md border border-border"
                                  >
                                    <button
                                      type="button"
                                      aria-expanded={isExpanded}
                                      onClick={() =>
                                        toggleGroupExpanded(group.id)
                                      }
                                      className="flex w-full cursor-pointer flex-col gap-1.5 px-3 py-2 text-left transition-colors hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                                    >
                                      <div className="flex w-full flex-wrap items-center justify-between gap-2 text-sm">
                                        <span className="flex min-w-0 items-center gap-1.5 font-medium text-foreground">
                                          {isExpanded ? (
                                            <ChevronDown
                                              aria-hidden="true"
                                              className="size-4 shrink-0 text-muted-foreground"
                                            />
                                          ) : (
                                            <ChevronRight
                                              aria-hidden="true"
                                              className="size-4 shrink-0 text-muted-foreground"
                                            />
                                          )}
                                          <span className="truncate">
                                            {group.name}
                                          </span>
                                          <span className="shrink-0 text-xs font-normal text-muted-foreground">
                                            (
                                            {intl.formatMessage(
                                              {
                                                id: 'reports.safetyInspection.dashboard.modelCount',
                                              },
                                              {
                                                count: intl.formatNumber(
                                                  group.models.length,
                                                ),
                                              },
                                            )}
                                            )
                                          </span>
                                        </span>
                                        <span className="flex shrink-0 items-center gap-2 tabular-nums">
                                          <span className="text-xs text-muted-foreground">
                                            {intl.formatNumber(
                                              group.completedMaterials,
                                            )}
                                            /
                                            {intl.formatNumber(
                                              group.totalMaterials,
                                            )}{' '}
                                            ({group.completedPercent}%)
                                          </span>
                                          {overdueCount > 0 ? (
                                            <Badge
                                              variant="destructive"
                                              appearance="light"
                                              size="sm"
                                            >
                                              {intl.formatMessage(
                                                {
                                                  id: 'reports.safetyInspection.dashboard.overdueBadge',
                                                },
                                                {
                                                  count:
                                                    intl.formatNumber(
                                                      overdueCount,
                                                    ),
                                                },
                                              )}
                                            </Badge>
                                          ) : null}
                                        </span>
                                      </div>
                                      <Progress
                                        value={group.completedPercent}
                                        variant={
                                          group.completedPercent === 100
                                            ? 'success'
                                            : overdueCount > 0
                                              ? 'destructive'
                                              : 'primary'
                                        }
                                        className="h-2"
                                      />
                                    </button>
                                    {isExpanded ? (
                                      <div className="space-y-2 border-t border-border bg-muted/20 px-3 py-2.5 pl-8">
                                        {group.models.map((model) => (
                                          <div
                                            key={model.modelId}
                                            className="space-y-1"
                                          >
                                            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                                              <span className="min-w-0 truncate text-foreground">
                                                <span className="font-medium">
                                                  {model.modelName}
                                                  {model.modelUnit
                                                    ? ` (${model.modelUnit})`
                                                    : ''}
                                                </span>{' '}
                                                <span className="text-muted-foreground">
                                                  · {model.modelCode}
                                                </span>
                                              </span>
                                              <span className="shrink-0 tabular-nums text-muted-foreground">
                                                {intl.formatNumber(
                                                  model.completedMaterialCount,
                                                )}
                                                /
                                                {intl.formatNumber(
                                                  model.materialCount,
                                                )}{' '}
                                                ({model.completedPercent}%)
                                              </span>
                                            </div>
                                            <Progress
                                              value={model.completedPercent}
                                              variant={
                                                model.completedPercent === 100
                                                  ? 'success'
                                                  : model.completedPercent === 0
                                                    ? 'destructive'
                                                    : 'primary'
                                              }
                                              className="h-1.5"
                                            />
                                          </div>
                                        ))}
                                      </div>
                                    ) : null}
                                  </div>
                                );
                              })
                            )}
                          </TabsContent>
                        </CardContent>
                      </Card>
                    </Tabs>

                    <Card className="min-w-0 overflow-hidden">
                      <CardHeader className="flex flex-row items-center justify-between gap-2">
                        <CardTitle>
                          {intl.formatMessage({
                            id: 'reports.safetyInspection.dashboard.urgentTitle',
                          })}
                        </CardTitle>
                        <Button
                          type="button"
                          variant="ghost"
                          mode="link"
                          size="sm"
                          onClick={() =>
                            navigate(
                              ROUTES.PROJECT.MATERIALS_REQUIRING_INSPECTION,
                            )
                          }
                        >
                          {intl.formatMessage({
                            id: 'reports.safetyInspection.dashboard.goToQueue',
                          })}
                          <ArrowUpRight aria-hidden="true" />
                        </Button>
                      </CardHeader>
                      <CardContent className="min-w-0 pt-0">
                        {dashboardExtras.urgentSchedules.length === 0 ? (
                          <EmptyState
                            icon={CheckCircle2}
                            title={intl.formatMessage({
                              id: 'reports.safetyInspection.dashboard.urgentEmpty',
                            })}
                            className="min-h-[160px]"
                          />
                        ) : (
                          <div className="min-w-0 overflow-x-auto rounded-md border border-border">
                            <table className="w-full min-w-[30rem] text-xs">
                              <thead>
                                <tr className="bg-muted/60 text-muted-foreground">
                                  <th className="px-2.5 py-1.5 text-left font-medium">
                                    {intl.formatMessage({
                                      id: 'reports.safetyInspection.dashboard.colMaterial',
                                    })}
                                  </th>
                                  <th className="px-2.5 py-2 text-left font-medium">
                                    {intl.formatMessage({
                                      id: 'reports.safetyInspection.dashboard.colType',
                                    })}
                                  </th>
                                  <th className="px-2.5 py-2 text-left font-medium">
                                    {intl.formatMessage({
                                      id: 'reports.safetyInspection.dashboard.colUnit',
                                    })}
                                  </th>
                                  <th className="px-2.5 py-2 text-right font-medium">
                                    {intl.formatMessage({
                                      id: 'reports.safetyInspection.dashboard.colDueDate',
                                    })}
                                  </th>
                                  <th className="px-2.5 py-2 text-right font-medium">
                                    {intl.formatMessage({
                                      id: 'reports.safetyInspection.dashboard.colStatus',
                                    })}
                                  </th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-border">
                                {dashboardExtras.urgentSchedules.map((row) => (
                                  <tr
                                    key={`${row.materialId}-${row.inspectionTypeId}`}
                                    className="transition-colors hover:bg-muted/30"
                                  >
                                    <td className="max-w-[12rem] px-2.5 py-2">
                                      <Link
                                        to={
                                          row.activeInspectionId
                                            ? buildPath(
                                                ROUTES.PROJECT
                                                  .MATERIAL_SAFETY_INSPECTION_DETAIL,
                                                {
                                                  id: row.materialId,
                                                  inspectionId:
                                                    row.activeInspectionId,
                                                },
                                              )
                                            : buildPath(
                                                ROUTES.PROJECT.MATERIAL_DETAIL,
                                                { id: row.materialId },
                                              )
                                        }
                                        className="block truncate font-medium text-primary hover:underline"
                                        title={`${row.materialCode} — ${row.materialName}`}
                                      >
                                        {row.materialCode}
                                      </Link>
                                      <div className="truncate text-xs text-muted-foreground">
                                        {row.materialName}
                                      </div>
                                    </td>
                                    <td className="max-w-[8rem] px-2.5 py-2">
                                      <span
                                        className="block truncate text-foreground"
                                        title={row.inspectionTypeName}
                                      >
                                        {row.inspectionTypeName}
                                      </span>
                                    </td>
                                    <td className="px-2.5 py-2 text-muted-foreground">
                                      {row.unitShortName}
                                    </td>
                                    <td className="px-2.5 py-2 text-right tabular-nums text-muted-foreground">
                                      {row.dueDate
                                        ? formatDate(
                                            new Date(row.dueDate + 'T00:00:00'),
                                          )
                                        : '—'}
                                    </td>
                                    <td className="px-2.5 py-2 text-right">
                                      <Badge
                                        variant={
                                          row.daysDelta < 0
                                            ? 'destructive'
                                            : row.daysDelta <= 7
                                              ? 'warning'
                                              : 'secondary'
                                        }
                                        appearance="light"
                                        size="sm"
                                      >
                                        {row.daysDelta < 0
                                          ? intl.formatMessage(
                                              {
                                                id: 'reports.safetyInspection.dashboard.overdueDays',
                                              },
                                              {
                                                days: intl.formatNumber(
                                                  Math.abs(row.daysDelta),
                                                ),
                                              },
                                            )
                                          : row.daysDelta === 0
                                            ? intl.formatMessage({
                                                id: 'reports.safetyInspection.dashboard.dueToday',
                                              })
                                            : intl.formatMessage(
                                                {
                                                  id: 'reports.safetyInspection.dashboard.remainingDays',
                                                },
                                                {
                                                  days: intl.formatNumber(
                                                    row.daysDelta,
                                                  ),
                                                },
                                              )}
                                      </Badge>
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        )}
                      </CardContent>
                    </Card>
                  </div>
                ) : null}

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
