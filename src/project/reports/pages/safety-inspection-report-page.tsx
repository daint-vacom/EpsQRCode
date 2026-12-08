import { useMemo, useState, type UIEvent } from 'react';
import { ROUTES } from '@/constants/routes';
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
import { FileSpreadsheet, Folder, X } from 'lucide-react';
import { useIntl } from 'react-intl';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { PROJECT_FEATURE_ICONS } from '@/config/project-feature-icons';
import { getApiErrorMessage } from '@/lib/errors';
import { SpreadsheetError } from '@/lib/spreadsheets/xlsx';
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
import { Progress } from '@/components/ui/progress';
import { ScrollArea } from '@/components/ui/scroll-area';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { MaterialIdentity } from '@/components/material-identity';
import { useSafetyInspectionReportQuery } from '../hooks/use-safety-inspection-report';
import type {
  SafetyInspectionReportFilters,
  SafetyInspectionReportItem,
  SafetyInspectionReportModel,
  SafetyInspectionReportOrganizationCount,
} from '../model/safety-inspection-report';
import { createSafetyInspectionReportExport } from '../spreadsheet/safety-inspection-report-export';

const EMPTY_GROUPS: MaterialGroup[] = [];
const EMPTY_REPORT_ITEMS: SafetyInspectionReportItem[] = [];
const EMPTY_REPORT_MODELS: SafetyInspectionReportModel[] = [];
const EMPTY_ORGANIZATION_COUNTS: SafetyInspectionReportOrganizationCount[] = [];
const EMPTY_SELECTED_MODEL_IDS: string[] = [];
const YEAR_OPTIONS_PAGE_SIZE = 10;

interface SafetyInspectionReportModelProgress {
  modelId: string;
  modelCode: string;
  modelName: string;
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

function toEmployeeOption(employee: EpsEmployeeCatalogEntry) {
  return {
    value: employee.id,
    label: `${employee.name} · ${employee.code}`,
    searchableText: `${employee.name} ${employee.code}`,
    data: employee,
  };
}

function getSafetyInspectionProgress(
  materialCount: number,
  completedMaterialCount: number,
): {
  completedPercent: number;
  progressVariant: 'success' | 'destructive' | 'primary';
} {
  const completedPercent = materialCount
    ? Math.round((completedMaterialCount / materialCount) * 100)
    : 0;

  return {
    completedPercent,
    progressVariant:
      completedPercent === 100
        ? 'success'
        : completedPercent === 0
          ? 'destructive'
          : 'primary',
  };
}

export function SafetyInspectionReportPage() {
  const intl = useIntl();
  const navigate = useNavigate();
  const { hasPermission } = useUser();
  const { isPermissionsPending } = useWorkspace();
  const canView = hasPermission(MATERIAL_PERMISSION_CODES.view);
  const [groupId, setGroupId] = useState('');
  const [modelId, setModelId] = useState('');
  const [epsDepartmentId, setEpsDepartmentId] = useState('');
  const [epsTeamId, setEpsTeamId] = useState('');
  const [epsEmployeeId, setEpsEmployeeId] = useState('');
  const [selectedEpsEmployee, setSelectedEpsEmployee] =
    useState<EpsEmployeeCatalogEntry | null>(null);
  const [isModelSelectionOpen, setIsModelSelectionOpen] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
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
      Boolean(groupId) &&
      validDateRange &&
      !groupsQuery.isError,
  );
  const items = reportQuery.data?.items ?? EMPTY_REPORT_ITEMS;
  const models = reportQuery.data?.models ?? EMPTY_REPORT_MODELS;
  const organizationCounts =
    reportQuery.data?.organizationCounts ?? EMPTY_ORGANIZATION_COUNTS;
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
  const externalProgress = getSafetyInspectionProgress(
    externalOrganizationCount?.materialCount ?? 0,
    externalOrganizationCount?.completedMaterialCount ?? 0,
  );
  const externalCompletedLabel = intl.formatMessage(
    { id: 'reports.safetyInspection.cards.inspectedPercent' },
    { percent: intl.formatNumber(externalProgress.completedPercent) },
  );
  const modelCatalogById = useMemo(
    () => new Map((modelsQuery.data ?? []).map((model) => [model.id, model])),
    [modelsQuery.data],
  );
  const selectedModel = modelCatalogById.get(modelId);
  const reportGroups = useMemo<SafetyInspectionReportGroupCards[]>(() => {
    const countsByModel = new Map<
      string,
      { materialCount: number; completedMaterialCount: number }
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

    const grouped = new Map<string, SafetyInspectionReportGroupCards>();
    for (const model of models) {
      const counts = countsByModel.get(model.modelId) ?? {
        materialCount: 0,
        completedMaterialCount: 0,
      };
      const group = grouped.get(model.groupId) ?? {
        id: model.groupId,
        code: model.groupCode,
        name: model.groupName,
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
        materialCount: counts.materialCount,
        completedMaterialCount: counts.completedMaterialCount,
        completedPercent,
      });
      grouped.set(model.groupId, group);
    }

    return [...grouped.values()];
  }, [items, models]);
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

  const organizationCountsCard = (
    <Card className="min-w-0">
      <CardHeader className="pb-2">
        <CardHeading>
          <CardTitle>
            {intl.formatMessage({
              id: 'reports.safetyInspection.cards.organizationCountsTitle',
            })}
          </CardTitle>
          <CardDescription>
            {intl.formatMessage({
              id: 'reports.safetyInspection.cards.organizationCountsDescription',
            })}
          </CardDescription>
        </CardHeading>
      </CardHeader>
      <CardContent className="min-w-0 space-y-3">
        <div className="grid min-w-0 grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {epsOrganizationCounts.map((organization) => {
            const secondaryName =
              organization.unitShortName || organization.unitCode;
            const { completedPercent, progressVariant } =
              getSafetyInspectionProgress(
                organization.materialCount,
                organization.completedMaterialCount,
              );
            const completedLabel = intl.formatMessage(
              { id: 'reports.safetyInspection.cards.inspectedPercent' },
              { percent: intl.formatNumber(completedPercent) },
            );

            return (
              <div
                key={organization.unitId}
                className="flex min-h-40 min-w-0 flex-col justify-between gap-4 rounded-md border border-border p-4"
              >
                <div className="min-w-0">
                  <p
                    title={organization.unitName}
                    className="line-clamp-2 text-sm font-medium text-foreground"
                  >
                    {organization.unitName}
                  </p>
                  {secondaryName ? (
                    <p className="truncate text-xs text-muted-foreground">
                      {secondaryName}
                    </p>
                  ) : null}
                </div>
                <div className="space-y-3">
                  <div className="flex items-end justify-between gap-3">
                    <span className="text-2xl font-semibold tabular-nums text-foreground">
                      {intl.formatNumber(organization.materialCount)}
                    </span>
                    <span className="text-right text-sm text-muted-foreground">
                      {completedLabel}
                    </span>
                  </div>
                  <Progress
                    value={completedPercent}
                    variant={progressVariant}
                    aria-label={completedLabel}
                  />
                </div>
              </div>
            );
          })}
        </div>
        {externalOrganizationCount ? (
          <div className="grid min-w-0 grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            <div className="flex min-h-40 min-w-0 flex-col justify-between gap-4 rounded-md border border-border p-4">
              <p className="text-sm font-medium text-foreground">
                {intl.formatMessage({
                  id: 'reports.safetyInspection.cards.externalOrganizations',
                })}
              </p>
              <div className="space-y-3">
                <div className="flex items-end justify-between gap-3">
                  <span className="text-2xl font-semibold tabular-nums text-foreground">
                    {intl.formatNumber(externalOrganizationCount.materialCount)}
                  </span>
                  <span className="text-right text-sm text-muted-foreground">
                    {externalCompletedLabel}
                  </span>
                </div>
                <Progress
                  value={externalProgress.completedPercent}
                  variant={externalProgress.progressVariant}
                  aria-label={externalCompletedLabel}
                />
              </div>
            </div>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );

  return (
    <div className="flex h-full min-h-0 w-full min-w-0 flex-col">
      <div className="shrink-0 px-4 pt-4 pb-4 lg:px-5 lg:pt-5 lg:pb-5">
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
                !groupId ||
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
      <ScrollArea
        className="min-h-0 min-w-0 flex-1"
        viewportClassName="h-full w-full min-w-0 max-w-full overflow-x-hidden"
      >
        <div className="w-full min-w-0 max-w-full space-y-4 px-4 pb-4 lg:px-5 lg:pb-5">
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
                          setEpsDepartmentId(value);
                          setEpsTeamId('');
                          setEpsEmployeeId('');
                          setSelectedEpsEmployee(null);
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
                          setEpsTeamId(value);
                          setEpsEmployeeId('');
                          setSelectedEpsEmployee(null);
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
                        selectedOption={
                          selectedEpsEmployee
                            ? toEmployeeOption(selectedEpsEmployee)
                            : undefined
                        }
                        onSelect={(option) => {
                          const employee = option?.data ?? null;
                          setSelectedEpsEmployee(employee);
                          setEpsEmployeeId(employee?.id ?? '');
                        }}
                        canDeselect
                        enabled={isAuthorized && Boolean(epsDepartmentId)}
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

          {isAuthorized && groupId && validDateRange && !groupsQuery.isError ? (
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
              <section className="min-w-0 space-y-4">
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
              <section className="min-w-0 space-y-4">
                {organizationCountsCard}
                <div className="grid min-w-0 grid-cols-1 gap-4">
                  {reportGroups.map((group) => (
                    <Card key={group.id} className="min-w-0">
                      <CardHeader className="pb-2">
                        <div className="flex w-full min-w-0 items-center justify-between gap-4">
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
        onConfirm={(selectedModels) => setModelId(selectedModels[0]?.id ?? '')}
        selectionMode="single"
        groupIds={groupIds}
        selectedModelIds={selectedModelIds}
      />
    </div>
  );
}
