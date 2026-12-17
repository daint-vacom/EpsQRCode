import { useCallback, useMemo, useState } from 'react';
import { buildPath, ROUTES } from '@/constants/routes';
import { EpsUnitSelect } from '@/project/custodians/components/custodian-catalog-selects';
import { AccountingAgeBucketsChart } from '@/project/dashboard/charts/accounting-age-buckets.chart.generated';
import { AccountingCapitalSourcesChart } from '@/project/dashboard/charts/accounting-capital-sources.chart.generated';
import { AccountingMonthlyReceiptsChart } from '@/project/dashboard/charts/accounting-monthly-receipts.chart.generated';
import { AccountingOrganizationAssetsChart } from '@/project/dashboard/charts/accounting-organization-assets.chart.generated';
import { useAccountingDashboardSummaryQuery } from '@/project/dashboard/hooks/use-accounting-dashboard';
import {
  formatCompactVnd,
  formatExactVnd,
  type AccountingAssetAgeBucketKey,
  type AccountingDashboardAgeBucketChartPoint,
  type AccountingDashboardCapitalSourceChartPoint,
  type AccountingDashboardMonthlyReceiptPoint,
} from '@/project/dashboard/model/accounting-dashboard';
import {
  DASHBOARD_PERIOD_SEARCH_PARAMS,
  formatDashboardMonthLabel,
  getCurrentVietnamYear,
  readDashboardPeriodUrlState,
} from '@/project/dashboard/model/dashboard-period-url';
import { useMaterialCapitalSourcesQuery } from '@/project/materials/hooks/use-material-capital-sources';
import type { MaterialAssetTypeFilterValue } from '@/project/materials/model/material-asset-type';
import { ReportPeriodSelect } from '@/project/reports/components/report-period-select';
import {
  resolveReportPeriod,
  type ReportPeriodKey,
} from '@/project/reports/model/report-period';
import {
  ArrowUpRight,
  BarChart3,
  Boxes,
  Calculator,
  ChevronRight,
  PackagePlus,
  PieChart,
  QrCode,
  TableProperties,
  TriangleAlert,
  Warehouse,
} from 'lucide-react';
import { useIntl } from 'react-intl';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { formatDate } from '@/lib/date';
import { getApiErrorMessage } from '@/lib/errors';
import { mergeSearchParams } from '@/lib/search-params';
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

const ACCOUNTING_PARAMS = {
  assetType: 'accountingAssetType',
  capitalSourceId: 'accountingCapitalSourceId',
  departmentId: 'accountingDepartmentId',
} as const;

const CAPITAL_SOURCE_PALETTE = [
  'var(--admin-primary, #1677ff)',
  'var(--admin-violet-primary, #7f22fe)',
  'var(--admin-success-text, #388e2f)',
  'var(--admin-amber-primary, #fe9a00)',
  'var(--admin-blue-bright, #4d97ff)',
  'var(--admin-neutral-400, #a3a4b0)',
] as const;

const AGE_BUCKET_COLORS: Record<AccountingAssetAgeBucketKey, string> = {
  lt_1y: 'var(--admin-blue-bright, #4d97ff)',
  '1_3y': 'var(--admin-primary, #1677ff)',
  '3_5y': 'var(--admin-blue-dark, #0e5cd6)',
  gt_5y: 'var(--admin-violet-primary, #7f22fe)',
  missing_date: 'var(--admin-amber-primary, #fe9a00)',
};

function AccountingDashboardLoading({ label }: { label: string }) {
  return (
    <div className="space-y-admin-page-section" aria-label={label}>
      <AdminMetricStripSkeleton label={label} />
      <div className="grid gap-admin-page-section lg:grid-cols-2">
        <Skeleton className="h-72 min-w-0 rounded-[var(--radius-admin-card)]" />
        <Skeleton className="h-72 min-w-0 rounded-[var(--radius-admin-card)]" />
      </div>
      <div className="grid gap-admin-page-section lg:grid-cols-2">
        <Skeleton className="h-72 min-w-0 rounded-[var(--radius-admin-card)]" />
        <Skeleton className="h-72 min-w-0 rounded-[var(--radius-admin-card)]" />
      </div>
      <div className="grid gap-admin-page-section lg:grid-cols-2">
        <Skeleton className="h-64 min-w-0 rounded-[var(--radius-admin-card)]" />
        <Skeleton className="h-64 min-w-0 rounded-[var(--radius-admin-card)]" />
      </div>
    </div>
  );
}

export function AccountingDashboardPanel({
  enabled = true,
  canViewMaterials = false,
  canViewReceipts = false,
}: {
  enabled?: boolean;
  canViewMaterials?: boolean;
  canViewReceipts?: boolean;
}) {
  const intl = useIntl();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [capitalMetricMode, setCapitalMetricMode] = useState<'value' | 'count'>(
    'value',
  );
  const [orgMetricMode, setOrgMetricMode] = useState<'value' | 'count'>(
    'value',
  );
  const [orgView, setOrgView] = useState<'chart' | 'details'>('chart');
  const [groupOrAgeTab, setGroupOrAgeTab] = useState<'groups' | 'age'>('age');

  const currentYear = useMemo(getCurrentVietnamYear, []);
  const periodState = readDashboardPeriodUrlState(searchParams, currentYear);
  const { selectedPeriod, selectedPeriodYear, startDate, endDate } =
    periodState;

  const rawAssetType = searchParams.get(ACCOUNTING_PARAMS.assetType) ?? '';
  const assetType: MaterialAssetTypeFilterValue | undefined =
    rawAssetType === 'fixed_asset' ||
    rawAssetType === 'tool_equipment' ||
    rawAssetType === 'unassigned'
      ? rawAssetType
      : undefined;
  const capitalSourceId =
    searchParams.get(ACCOUNTING_PARAMS.capitalSourceId) ?? '';
  const epsDepartmentId =
    searchParams.get(ACCOUNTING_PARAMS.departmentId) ?? '';
  const validDateRange = Boolean(startDate && endDate && startDate <= endDate);

  const capitalSourcesQuery = useMaterialCapitalSourcesQuery(
    enabled && (canViewMaterials || canViewReceipts),
  );
  const activeCapitalSources = useMemo(
    () => (capitalSourcesQuery.data ?? []).filter((item) => item.isActive),
    [capitalSourcesQuery.data],
  );

  const updateSearchParams = useCallback(
    (updates: Record<string, string | number | null | undefined>) => {
      setSearchParams((current) => mergeSearchParams(current, updates), {
        replace: true,
      });
    },
    [setSearchParams],
  );

  const handlePeriodChange = (period: ReportPeriodKey, year: number) => {
    const range = resolveReportPeriod(period, year);
    updateSearchParams({
      [DASHBOARD_PERIOD_SEARCH_PARAMS.period]: period,
      [DASHBOARD_PERIOD_SEARCH_PARAMS.year]: year,
      [DASHBOARD_PERIOD_SEARCH_PARAMS.startDate]: range.from,
      [DASHBOARD_PERIOD_SEARCH_PARAMS.endDate]: range.to,
    });
  };

  const changeDate =
    (field: 'startDate' | 'endDate') => (value: Date | string | undefined) => {
      const nextDate = typeof value === 'string' ? value : '';
      const nextYear = /^\d{4}-\d{2}-\d{2}$/.test(nextDate)
        ? Number(nextDate.slice(0, 4))
        : selectedPeriodYear;
      updateSearchParams({
        [DASHBOARD_PERIOD_SEARCH_PARAMS.startDate]:
          field === 'startDate' ? nextDate : startDate,
        [DASHBOARD_PERIOD_SEARCH_PARAMS.endDate]:
          field === 'endDate' ? nextDate : endDate,
        [DASHBOARD_PERIOD_SEARCH_PARAMS.period]: null,
        [DASHBOARD_PERIOD_SEARCH_PARAMS.year]: nextYear,
      });
    };

  const filters = useMemo(
    () => ({
      startDate,
      endDate,
      assetType,
      capitalSourceId: capitalSourceId || undefined,
      epsDepartmentId: epsDepartmentId || undefined,
    }),
    [assetType, capitalSourceId, endDate, epsDepartmentId, startDate],
  );

  const query = useAccountingDashboardSummaryQuery(
    filters,
    enabled && validDateRange,
  );
  const summary = query.data;

  const monthlyReceiptData = useMemo<AccountingDashboardMonthlyReceiptPoint[]>(
    () =>
      (summary?.monthlyReceipts ?? []).map((point) => ({
        ...point,
        label: formatDashboardMonthLabel(point.month),
      })),
    [summary?.monthlyReceipts],
  );

  const capitalSourcePoints = useMemo<
    AccountingDashboardCapitalSourceChartPoint[]
  >(() => {
    if (!summary) return [];
    return summary.capitalSourceBreakdown.map((item, index) => ({
      name: item.name,
      value:
        capitalMetricMode === 'value' ? item.totalValue : item.materialCount,
      fill:
        item.capitalSourceId === null
          ? 'var(--admin-neutral-400, #a3a4b0)'
          : CAPITAL_SOURCE_PALETTE[index % (CAPITAL_SOURCE_PALETTE.length - 1)],
    }));
  }, [capitalMetricMode, summary]);

  const capitalTotal = capitalSourcePoints.reduce(
    (acc, item) => acc + item.value,
    0,
  );

  const ageBucketLabel = useCallback(
    (bucket: AccountingAssetAgeBucketKey) => {
      switch (bucket) {
        case 'lt_1y':
          return intl.formatMessage({
            id: 'project.dashboard.accounting.age.lt1y',
          });
        case '1_3y':
          return intl.formatMessage({
            id: 'project.dashboard.accounting.age.1to3y',
          });
        case '3_5y':
          return intl.formatMessage({
            id: 'project.dashboard.accounting.age.3to5y',
          });
        case 'gt_5y':
          return intl.formatMessage({
            id: 'project.dashboard.accounting.age.gt5y',
          });
        default:
          return intl.formatMessage({
            id: 'project.dashboard.accounting.age.missingDate',
          });
      }
    },
    [intl],
  );

  const hasAnyAssetValue = (summary?.valuation.totalOriginalValue ?? 0) > 0;
  const effectiveAgeMetricMode: 'value' | 'count' = hasAnyAssetValue
    ? 'value'
    : 'count';

  const ageBucketData = useMemo<AccountingDashboardAgeBucketChartPoint[]>(
    () =>
      (summary?.ageBuckets ?? []).map((item) => ({
        ...item,
        label: ageBucketLabel(item.bucket),
        value:
          effectiveAgeMetricMode === 'value'
            ? item.totalValue
            : item.materialCount,
        fill: AGE_BUCKET_COLORS[item.bucket],
      })),
    [ageBucketLabel, effectiveAgeMetricMode, summary?.ageBuckets],
  );

  const formatPercent = (ratio: number) =>
    intl.formatNumber(ratio, {
      style: 'percent',
      maximumFractionDigits: 1,
    });

  const valuation = summary?.valuation;
  const receipts = summary?.receiptsInPeriod;
  const dataQuality = summary?.dataQuality;

  const fixedAssetValueRatio =
    valuation && valuation.totalOriginalValue > 0
      ? valuation.fixedAssetValue / valuation.totalOriginalValue
      : 0;
  const receiptAllocationRatio =
    receipts && receipts.totalItems > 0
      ? receipts.allocatedItems / receipts.totalItems
      : 0;
  const qrPrintedRatio =
    dataQuality && dataQuality.totalActive > 0
      ? dataQuality.qrPrintedCount / dataQuality.totalActive
      : 0;
  const qrScannedRatio =
    dataQuality && dataQuality.totalActive > 0
      ? dataQuality.qrScannedCount / dataQuality.totalActive
      : 0;

  const maxGroupMetric = useMemo(() => {
    const groups = summary?.groupBreakdown ?? [];
    if (groups.length === 0) return 0;
    return Math.max(
      ...groups.map((group) =>
        hasAnyAssetValue ? group.totalValue : group.materialCount,
      ),
    );
  }, [hasAnyAssetValue, summary?.groupBreakdown]);

  const dataQualityItems = useMemo(() => {
    if (!dataQuality) return [];
    return [
      {
        key: 'missingAssetType',
        label: intl.formatMessage({
          id: 'project.dashboard.accounting.dataQuality.missingAssetType',
        }),
        count: dataQuality.missingAssetTypeCount,
        variant: 'warning' as const,
        to: ROUTES.PROJECT.MATERIALS,
      },
      {
        key: 'missingUnitPrice',
        label: intl.formatMessage({
          id: 'project.dashboard.accounting.dataQuality.missingUnitPrice',
        }),
        count: dataQuality.missingUnitPriceCount,
        variant: 'destructive' as const,
        to: ROUTES.PROJECT.MATERIALS,
      },
      {
        key: 'missingCapitalSource',
        label: intl.formatMessage({
          id: 'project.dashboard.accounting.dataQuality.missingCapitalSource',
        }),
        count: dataQuality.missingCapitalSourceCount,
        variant: 'warning' as const,
        to: ROUTES.PROJECT.MATERIALS,
      },
      {
        key: 'missingPlacedDate',
        label: intl.formatMessage({
          id: 'project.dashboard.accounting.dataQuality.missingPlacedDate',
        }),
        count: dataQuality.missingPlacedIntoServiceDateCount,
        variant: 'warning' as const,
        to: ROUTES.PROJECT.MATERIALS,
      },
      {
        key: 'missingLinkedCode',
        label: intl.formatMessage({
          id: 'project.dashboard.accounting.dataQuality.missingLinkedCode',
        }),
        count: dataQuality.missingLinkedCodeCount,
        variant: 'secondary' as const,
        to: ROUTES.PROJECT.MATERIALS,
      },
    ];
  }, [dataQuality, intl]);

  return (
    <div className="space-y-admin-page-section pb-1">
      {/* Filter Bar */}
      <Card className="min-w-0">
        <CardContent className="min-w-0">
          <div className="grid min-w-0 gap-x-5 gap-y-3 md:grid-cols-2 xl:grid-cols-3">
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
              <Label htmlFor="accounting-dashboard-start-date">
                {intl.formatMessage({
                  id: 'reports.safetyInspection.filters.startDate',
                })}
              </Label>
              <DatePickerInput
                id="accounting-dashboard-start-date"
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
              <Label htmlFor="accounting-dashboard-end-date">
                {intl.formatMessage({
                  id: 'reports.safetyInspection.filters.endDate',
                })}
              </Label>
              <DatePickerInput
                id="accounting-dashboard-end-date"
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
            <div className="grid min-w-0 grid-cols-[7.5rem_minmax(0,1fr)] items-center gap-3">
              <Label>
                {intl.formatMessage({
                  id: 'project.dashboard.accounting.filters.assetType',
                })}
              </Label>
              <Select
                value={assetType ?? '__all__'}
                onValueChange={(value) =>
                  updateSearchParams({
                    [ACCOUNTING_PARAMS.assetType]:
                      value === '__all__' ? null : value,
                  })
                }
              >
                <SelectTrigger size="md" className="w-full min-w-0">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__all__">
                    {intl.formatMessage({
                      id: 'project.dashboard.accounting.filters.allAssetTypes',
                    })}
                  </SelectItem>
                  <SelectItem value="fixed_asset">
                    {intl.formatMessage({
                      id: 'project.materials.assetType.fixedAsset',
                    })}
                  </SelectItem>
                  <SelectItem value="tool_equipment">
                    {intl.formatMessage({
                      id: 'project.materials.assetType.toolEquipment',
                    })}
                  </SelectItem>
                  <SelectItem value="unassigned">
                    {intl.formatMessage({
                      id: 'project.materials.assetType.unassigned',
                    })}
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="grid min-w-0 grid-cols-[7.5rem_minmax(0,1fr)] items-center gap-3">
              <Label>
                {intl.formatMessage({
                  id: 'project.dashboard.accounting.filters.capitalSource',
                })}
              </Label>
              <Select
                value={capitalSourceId || '__all__'}
                onValueChange={(value) =>
                  updateSearchParams({
                    [ACCOUNTING_PARAMS.capitalSourceId]:
                      value === '__all__' ? null : value,
                  })
                }
              >
                <SelectTrigger size="md" className="w-full min-w-0">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__all__">
                    {intl.formatMessage({
                      id: 'project.dashboard.accounting.filters.allCapitalSources',
                    })}
                  </SelectItem>
                  {activeCapitalSources.map((source) => (
                    <SelectItem key={source.id} value={source.id}>
                      {source.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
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
                onChange={(value) =>
                  updateSearchParams({
                    [ACCOUNTING_PARAMS.departmentId]: value || null,
                  })
                }
                canDeselect
                size="md"
                className="w-full min-w-0"
              />
            </div>
          </div>
          {!validDateRange ? (
            <p role="alert" className="mt-3 text-sm text-destructive">
              {intl.formatMessage({
                id: 'reports.safetyInspection.filters.invalidRange',
              })}
            </p>
          ) : null}
        </CardContent>
      </Card>

      {!validDateRange ? null : query.isPending ? (
        <AccountingDashboardLoading
          label={intl.formatMessage({ id: 'common.state.loading' })}
        />
      ) : query.isError ? (
        <ErrorState
          title={intl.formatMessage({
            id: 'project.dashboard.accounting.errors.loadTitle',
          })}
          description={getApiErrorMessage(query.error)}
          retryLabel={intl.formatMessage({ id: 'common.actions.retry' })}
          onRetry={() => void query.refetch()}
        />
      ) : summary ? (
        <>
          {/* Row 1: KPI Strip */}
          <AdminMetricStrip
            label={intl.formatMessage({
              id: 'project.dashboard.views.accounting',
            })}
            items={[
              ...(summary.permissions.canViewMaterials && valuation
                ? [
                    {
                      key: 'totalValue',
                      label: intl.formatMessage({
                        id: 'project.dashboard.accounting.kpis.totalOriginalValue',
                      }),
                      value: (
                        <span
                          title={formatExactVnd(valuation.totalOriginalValue)}
                        >
                          {formatCompactVnd(valuation.totalOriginalValue)}
                        </span>
                      ),
                      icon: <Calculator className="size-4 text-primary" />,
                      detail: (
                        <span>
                          {intl.formatMessage(
                            {
                              id: 'project.dashboard.accounting.kpis.activeCount',
                            },
                            {
                              count: intl.formatNumber(
                                valuation.activeMaterialCount,
                              ),
                            },
                          )}
                          {valuation.missingPriceMaterialCount > 0 ? (
                            <>
                              {' · '}
                              <span className="font-medium text-admin-amber-primary">
                                {intl.formatMessage(
                                  {
                                    id: 'project.dashboard.accounting.kpis.missingPrice',
                                  },
                                  {
                                    count: intl.formatNumber(
                                      valuation.missingPriceMaterialCount,
                                    ),
                                  },
                                )}
                              </span>
                            </>
                          ) : null}
                        </span>
                      ),
                      onClick: () => navigate(ROUTES.PROJECT.MATERIALS),
                    },
                    {
                      key: 'assetStructure',
                      label: intl.formatMessage({
                        id: 'project.dashboard.accounting.kpis.assetStructure',
                      }),
                      value: intl.formatMessage(
                        {
                          id: 'project.dashboard.accounting.kpis.assetStructureValue',
                        },
                        {
                          fixed: intl.formatNumber(valuation.fixedAssetCount),
                          tool: intl.formatNumber(valuation.toolEquipmentCount),
                        },
                      ),
                      icon: <Boxes className="size-4 text-primary" />,
                      detail:
                        [
                          valuation.totalOriginalValue > 0
                            ? intl.formatMessage(
                                {
                                  id: 'project.dashboard.accounting.kpis.fixedAssetShare',
                                },
                                {
                                  percent: formatPercent(fixedAssetValueRatio),
                                },
                              )
                            : null,
                          valuation.unassignedAssetCount > 0
                            ? intl.formatMessage(
                                {
                                  id: 'project.dashboard.accounting.kpis.unassignedCount',
                                },
                                {
                                  count: intl.formatNumber(
                                    valuation.unassignedAssetCount,
                                  ),
                                },
                              )
                            : null,
                        ]
                          .filter(Boolean)
                          .join(' · ') || '—',
                      onClick: () => navigate(ROUTES.PROJECT.MATERIALS),
                    },
                  ]
                : []),
              ...(summary.permissions.canViewReceipts && receipts
                ? [
                    {
                      key: 'receiptsInPeriod',
                      label: intl.formatMessage({
                        id: 'project.dashboard.accounting.kpis.receiptsInPeriod',
                      }),
                      value: (
                        <span
                          className="text-admin-success-text"
                          title={formatExactVnd(receipts.totalValue)}
                        >
                          {formatCompactVnd(receipts.totalValue)}
                        </span>
                      ),
                      icon: (
                        <PackagePlus className="size-4 text-admin-success-text" />
                      ),
                      detail: intl.formatMessage(
                        {
                          id: 'project.dashboard.accounting.kpis.receiptsDetail',
                        },
                        {
                          receipts: intl.formatNumber(receipts.receiptCount),
                          items: intl.formatNumber(receipts.totalItems),
                          allocatedPercent: formatPercent(
                            receiptAllocationRatio,
                          ),
                        },
                      ),
                      onClick: () => navigate(ROUTES.PROJECT.RECEIPTS),
                    },
                  ]
                : []),
              ...(summary.permissions.canViewMaterials && valuation
                ? [
                    {
                      key: 'riskAssets',
                      label: intl.formatMessage({
                        id: 'project.dashboard.accounting.kpis.riskAssets',
                      }),
                      value: (
                        <span
                          className={
                            valuation.damagedMaterialCount +
                              valuation.inactiveMaterialCount >
                            0
                              ? 'text-destructive'
                              : 'text-foreground'
                          }
                          title={formatExactVnd(
                            valuation.damagedOriginalValue +
                              valuation.inactiveOriginalValue,
                          )}
                        >
                          {formatCompactVnd(
                            valuation.damagedOriginalValue +
                              valuation.inactiveOriginalValue,
                          )}
                        </span>
                      ),
                      icon: (
                        <TriangleAlert className="size-4 text-destructive" />
                      ),
                      detail: intl.formatMessage(
                        {
                          id: 'project.dashboard.accounting.kpis.riskDetail',
                        },
                        {
                          damaged: intl.formatNumber(
                            valuation.damagedMaterialCount,
                          ),
                          inactive: intl.formatNumber(
                            valuation.inactiveMaterialCount,
                          ),
                        },
                      ),
                      onClick: () => navigate(ROUTES.PROJECT.MATERIALS),
                    },
                  ]
                : []),
            ]}
          />

          {/* Row 2: Monthly Receipts + Capital Source Breakdown */}
          <section
            className={
              summary.permissions.canViewReceipts &&
              summary.permissions.canViewMaterials
                ? 'grid gap-admin-page-section lg:grid-cols-2'
                : 'grid gap-admin-page-section'
            }
          >
            {summary.permissions.canViewReceipts ? (
              <Card className="h-full min-w-0 overflow-hidden">
                <CardHeader className="items-start">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <BarChart3
                      className="size-5 shrink-0 text-primary"
                      aria-hidden="true"
                    />
                    <CardTitle>
                      {intl.formatMessage({
                        id: 'project.dashboard.accounting.charts.monthlyReceipts.title',
                      })}
                    </CardTitle>
                  </div>
                </CardHeader>
                <CardContent className="min-w-0 pt-0">
                  {monthlyReceiptData.every(
                    (point) =>
                      point.fixedAssetCount === 0 &&
                      point.toolEquipmentCount === 0 &&
                      point.unassignedCount === 0 &&
                      point.totalValue === 0,
                  ) ? (
                    <EmptyState
                      icon={PackagePlus}
                      title={intl.formatMessage({
                        id: 'project.dashboard.accounting.charts.monthlyReceipts.empty',
                      })}
                      className="min-h-[220px]"
                    />
                  ) : (
                    <AccountingMonthlyReceiptsChart
                      data={monthlyReceiptData}
                      className="h-[248px]"
                    />
                  )}
                </CardContent>
              </Card>
            ) : null}

            {summary.permissions.canViewMaterials ? (
              <Card className="h-full min-w-0 overflow-hidden">
                <CardHeader className="flex flex-row items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <PieChart
                      className="size-5 shrink-0 text-primary"
                      aria-hidden="true"
                    />
                    <CardTitle>
                      {intl.formatMessage({
                        id: 'project.dashboard.accounting.charts.capitalSources.title',
                      })}
                    </CardTitle>
                  </div>
                  <Tabs
                    value={capitalMetricMode}
                    onValueChange={(value) => {
                      if (value === 'value' || value === 'count') {
                        setCapitalMetricMode(value);
                      }
                    }}
                  >
                    <TabsList variant="button" size="sm">
                      <TabsTrigger value="value">
                        {intl.formatMessage({
                          id: 'project.dashboard.accounting.metricMode.value',
                        })}
                      </TabsTrigger>
                      <TabsTrigger value="count">
                        {intl.formatMessage({
                          id: 'project.dashboard.accounting.metricMode.count',
                        })}
                      </TabsTrigger>
                    </TabsList>
                  </Tabs>
                </CardHeader>
                <CardContent className="min-w-0 pt-0">
                  {capitalTotal === 0 ? (
                    <EmptyState
                      icon={PieChart}
                      title={intl.formatMessage({
                        id: 'project.dashboard.accounting.charts.capitalSources.empty',
                      })}
                      className="min-h-[220px]"
                    />
                  ) : (
                    <div className="flex min-w-0 flex-col items-center gap-3 sm:flex-row sm:items-center">
                      <div className="relative h-[168px] w-[168px] shrink-0">
                        <AccountingCapitalSourcesChart
                          data={capitalSourcePoints}
                          className="h-[168px] w-full aspect-auto"
                        />
                        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-3 text-center">
                          <span className="text-sm font-semibold tabular-nums text-foreground">
                            {capitalMetricMode === 'value'
                              ? formatCompactVnd(capitalTotal)
                              : intl.formatNumber(capitalTotal)}
                          </span>
                          <span className="text-[11px] text-muted-foreground">
                            {intl.formatMessage({
                              id:
                                capitalMetricMode === 'value'
                                  ? 'project.dashboard.accounting.charts.capitalSources.totalValueLabel'
                                  : 'project.dashboard.accounting.charts.capitalSources.totalCountLabel',
                            })}
                          </span>
                        </div>
                      </div>
                      <div className="min-w-0 flex-1 space-y-2">
                        {capitalSourcePoints.map((point) => (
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
                              <span className="truncate">{point.name}</span>
                            </span>
                            <span className="shrink-0 font-medium tabular-nums text-foreground">
                              {capitalMetricMode === 'value'
                                ? formatCompactVnd(point.value)
                                : intl.formatNumber(point.value)}{' '}
                              <span className="font-normal text-muted-foreground">
                                ({formatPercent(point.value / capitalTotal)})
                              </span>
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>
            ) : null}
          </section>

          {/* Row 3: Organization Distribution + Groups & Asset Age */}
          {summary.permissions.canViewMaterials ? (
            <section className="grid gap-admin-page-section lg:grid-cols-2">
              <Tabs
                value={orgView}
                onValueChange={(value) => {
                  if (value === 'chart' || value === 'details') {
                    setOrgView(value);
                  }
                }}
                className="min-w-0"
              >
                <Card className="h-full min-w-0 overflow-hidden">
                  <CardHeader className="flex flex-wrap items-center justify-between gap-2">
                    <CardHeading className="min-w-0">
                      <CardTitle>
                        {intl.formatMessage({
                          id: 'project.dashboard.accounting.charts.organization.title',
                        })}
                      </CardTitle>
                    </CardHeading>
                    <div className="flex flex-wrap items-center gap-2">
                      <Tabs
                        value={orgMetricMode}
                        onValueChange={(value) => {
                          if (value === 'value' || value === 'count') {
                            setOrgMetricMode(value);
                          }
                        }}
                      >
                        <TabsList variant="button" size="sm">
                          <TabsTrigger value="value">
                            {intl.formatMessage({
                              id: 'project.dashboard.accounting.metricMode.value',
                            })}
                          </TabsTrigger>
                          <TabsTrigger value="count">
                            {intl.formatMessage({
                              id: 'project.dashboard.accounting.metricMode.count',
                            })}
                          </TabsTrigger>
                        </TabsList>
                      </Tabs>
                      <TabsList variant="button" size="sm">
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
                    </div>
                  </CardHeader>
                  <CardContent className="min-w-0 pt-0">
                    {summary.organizationBreakdown.length === 0 ? (
                      <EmptyState
                        icon={Boxes}
                        title={intl.formatMessage({
                          id: 'project.dashboard.accounting.charts.organization.empty',
                        })}
                        className="min-h-[220px]"
                      />
                    ) : (
                      <>
                        <TabsContent value="chart" className="mt-0">
                          <AccountingOrganizationAssetsChart
                            data={summary.organizationBreakdown.slice(0, 8)}
                            metricMode={orgMetricMode}
                          />
                        </TabsContent>
                        <TabsContent value="details" className="mt-0">
                          <div className="min-w-0 overflow-x-auto rounded-md border border-border">
                            <table className="w-full min-w-[32rem] text-xs">
                              <thead>
                                <tr className="bg-muted/60 text-muted-foreground">
                                  <th className="px-2.5 py-1.5 text-left font-medium">
                                    {intl.formatMessage({
                                      id: 'project.dashboard.accounting.orgTable.org',
                                    })}
                                  </th>
                                  <th className="px-2 py-1.5 text-right font-medium">
                                    {intl.formatMessage({
                                      id: 'project.materials.assetType.fixedAssetShort',
                                    })}
                                  </th>
                                  <th className="px-2 py-1.5 text-right font-medium">
                                    {intl.formatMessage({
                                      id: 'project.materials.assetType.toolEquipmentShort',
                                    })}
                                  </th>
                                  <th className="px-2 py-1.5 text-right font-medium">
                                    {intl.formatMessage({
                                      id: 'project.dashboard.accounting.orgTable.damaged',
                                    })}
                                  </th>
                                  <th className="px-2.5 py-1.5 text-right font-medium">
                                    {intl.formatMessage({
                                      id: 'project.dashboard.accounting.orgTable.value',
                                    })}
                                  </th>
                                  <th className="px-2.5 py-1.5 text-right font-medium">
                                    {intl.formatMessage({
                                      id: 'project.dashboard.accounting.orgTable.qrPercent',
                                    })}
                                  </th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-border">
                                {summary.organizationBreakdown.map((org) => {
                                  const totalCount =
                                    org.fixedAssetCount +
                                    org.toolEquipmentCount +
                                    org.unassignedCount;
                                  const qrPercent =
                                    totalCount > 0
                                      ? org.qrScannedCount / totalCount
                                      : 0;
                                  return (
                                    <tr key={org.orgKey}>
                                      <td className="px-2.5 py-1.5 font-medium text-foreground">
                                        <span
                                          className="block truncate"
                                          title={org.name}
                                        >
                                          {org.shortName}
                                        </span>
                                      </td>
                                      <td className="px-2 py-1.5 text-right tabular-nums">
                                        {intl.formatNumber(org.fixedAssetCount)}
                                      </td>
                                      <td className="px-2 py-1.5 text-right tabular-nums">
                                        {intl.formatNumber(
                                          org.toolEquipmentCount,
                                        )}
                                      </td>
                                      <td className="px-2 py-1.5 text-right tabular-nums">
                                        {org.damagedCount > 0 ? (
                                          <span className="font-medium text-destructive">
                                            {intl.formatNumber(
                                              org.damagedCount,
                                            )}
                                          </span>
                                        ) : (
                                          '0'
                                        )}
                                      </td>
                                      <td
                                        className="px-2.5 py-1.5 text-right font-medium tabular-nums"
                                        title={formatExactVnd(org.totalValue)}
                                      >
                                        {formatCompactVnd(org.totalValue)}
                                      </td>
                                      <td className="px-2.5 py-1.5 text-right tabular-nums text-muted-foreground">
                                        {formatPercent(qrPercent)}
                                      </td>
                                    </tr>
                                  );
                                })}
                              </tbody>
                            </table>
                          </div>
                        </TabsContent>
                      </>
                    )}
                  </CardContent>
                </Card>
              </Tabs>

              <Tabs
                value={groupOrAgeTab}
                onValueChange={(value) => {
                  if (value === 'groups' || value === 'age') {
                    setGroupOrAgeTab(value);
                  }
                }}
                className="min-w-0"
              >
                <Card className="h-full min-w-0 overflow-hidden">
                  <CardHeader className="flex flex-row items-center justify-between gap-2">
                    <CardTitle>
                      {intl.formatMessage({
                        id: 'project.dashboard.accounting.charts.groupAndAge.title',
                      })}
                    </CardTitle>
                    <TabsList variant="button" size="sm">
                      <TabsTrigger value="groups">
                        {intl.formatMessage({
                          id: 'project.dashboard.accounting.charts.groupAndAge.groupsTab',
                        })}
                      </TabsTrigger>
                      <TabsTrigger value="age">
                        {intl.formatMessage({
                          id: 'project.dashboard.accounting.charts.groupAndAge.ageTab',
                        })}
                      </TabsTrigger>
                    </TabsList>
                  </CardHeader>
                  <CardContent className="min-w-0 pt-0">
                    <TabsContent value="groups" className="mt-0 space-y-3">
                      {summary.groupBreakdown.length === 0 ? (
                        <EmptyState
                          icon={Boxes}
                          title={intl.formatMessage({
                            id: 'project.dashboard.accounting.charts.groupAndAge.emptyGroups',
                          })}
                          className="min-h-[220px]"
                        />
                      ) : (
                        summary.groupBreakdown.map((group) => {
                          const metricValue = hasAnyAssetValue
                            ? group.totalValue
                            : group.materialCount;
                          const percent =
                            maxGroupMetric > 0
                              ? (metricValue / maxGroupMetric) * 100
                              : 0;
                          return (
                            <div key={group.groupId} className="space-y-1">
                              <div className="flex items-baseline justify-between gap-2 text-sm">
                                <span className="truncate font-medium text-foreground">
                                  {group.groupName}
                                </span>
                                <span
                                  className="shrink-0 tabular-nums text-foreground"
                                  title={formatExactVnd(group.totalValue)}
                                >
                                  <span className="font-semibold">
                                    {formatCompactVnd(group.totalValue)}
                                  </span>{' '}
                                  <span className="text-xs text-muted-foreground">
                                    ({intl.formatNumber(group.materialCount)}{' '}
                                    TB)
                                  </span>
                                </span>
                              </div>
                              <Progress
                                value={percent}
                                variant="primary"
                                className="h-2"
                              />
                            </div>
                          );
                        })
                      )}
                    </TabsContent>
                    <TabsContent value="age" className="mt-0">
                      {ageBucketData.every(
                        (item) => item.materialCount === 0,
                      ) ? (
                        <EmptyState
                          icon={BarChart3}
                          title={intl.formatMessage({
                            id: 'project.dashboard.accounting.charts.groupAndAge.emptyAge',
                          })}
                          className="min-h-[220px]"
                        />
                      ) : (
                        <AccountingAgeBucketsChart
                          data={ageBucketData}
                          metricMode={effectiveAgeMetricMode}
                          className="h-[248px]"
                        />
                      )}
                    </TabsContent>
                  </CardContent>
                </Card>
              </Tabs>
            </section>
          ) : null}

          {/* Row 4: Warehouse Stock & Pending Receipts + QR Inventory & Accounting Data Completeness */}
          <section className="grid gap-admin-page-section lg:grid-cols-2">
            {/* Warehouse stock + pending allocation receipts */}
            <Card className="min-w-0 overflow-hidden">
              <CardHeader className="flex flex-row items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2.5">
                  <Warehouse
                    className="size-5 shrink-0 text-primary"
                    aria-hidden="true"
                  />
                  <CardTitle>
                    {intl.formatMessage({
                      id: 'project.dashboard.accounting.stockAndReceipts.title',
                    })}
                  </CardTitle>
                </div>
                {summary.permissions.canViewReceipts ? (
                  <Button
                    type="button"
                    variant="ghost"
                    mode="link"
                    size="sm"
                    onClick={() => navigate(ROUTES.PROJECT.RECEIPTS)}
                  >
                    {intl.formatMessage({
                      id: 'project.dashboard.accounting.stockAndReceipts.viewReceipts',
                    })}
                    <ArrowUpRight aria-hidden="true" />
                  </Button>
                ) : null}
              </CardHeader>
              <CardContent className="min-w-0 space-y-4 pt-0">
                {summary.warehouseStock.length > 0 ? (
                  <div className="flex flex-wrap gap-2">
                    {summary.warehouseStock.map((wh) => (
                      <Link
                        key={wh.warehouseId}
                        to={ROUTES.PROJECT.WAREHOUSE_STOCK}
                        className="inline-flex items-center gap-2 rounded-md border border-border bg-muted/40 px-2.5 py-1.5 text-xs transition-colors hover:border-primary/40 hover:bg-muted"
                      >
                        <Warehouse
                          className="size-3.5 text-primary"
                          aria-hidden="true"
                        />
                        <span className="font-medium text-foreground">
                          {wh.warehouseName}:
                        </span>
                        <span className="tabular-nums text-foreground">
                          {intl.formatNumber(wh.materialCount)} TB
                        </span>
                        {wh.totalValue > 0 ? (
                          <span className="tabular-nums text-muted-foreground">
                            · {formatCompactVnd(wh.totalValue)}
                          </span>
                        ) : null}
                      </Link>
                    ))}
                  </div>
                ) : null}

                {summary.permissions.canViewReceipts ? (
                  summary.pendingAllocationReceipts.length === 0 ? (
                    <EmptyState
                      icon={PackagePlus}
                      title={intl.formatMessage({
                        id: 'project.dashboard.accounting.stockAndReceipts.emptyReceipts',
                      })}
                      className="min-h-[140px]"
                    />
                  ) : (
                    <div className="min-w-0 overflow-x-auto rounded-md border border-border">
                      <table className="w-full min-w-[26rem] text-sm">
                        <thead>
                          <tr className="bg-muted/60 text-muted-foreground">
                            <th className="px-2.5 py-2 text-left font-medium">
                              {intl.formatMessage({
                                id: 'project.dashboard.accounting.stockAndReceipts.code',
                              })}
                            </th>
                            <th className="px-2.5 py-2 text-left font-medium">
                              {intl.formatMessage({
                                id: 'project.dashboard.accounting.stockAndReceipts.warehouse',
                              })}
                            </th>
                            <th className="px-2.5 py-2 text-right font-medium">
                              {intl.formatMessage({
                                id: 'project.dashboard.accounting.stockAndReceipts.progress',
                              })}
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border">
                          {summary.pendingAllocationReceipts.map((receipt) => {
                            const pct =
                              receipt.totalItems > 0
                                ? Math.round(
                                    (receipt.receivedItems /
                                      receipt.totalItems) *
                                      100,
                                  )
                                : 0;
                            return (
                              <tr
                                key={receipt.id}
                                className="transition-colors hover:bg-muted/30"
                              >
                                <td className="px-2.5 py-2">
                                  <Link
                                    to={buildPath(
                                      ROUTES.PROJECT.RECEIPT_DETAIL,
                                      { id: receipt.id },
                                    )}
                                    className="font-medium text-primary hover:underline"
                                  >
                                    {receipt.code}
                                  </Link>
                                  <div className="text-xs text-muted-foreground tabular-nums">
                                    {receipt.receivedOn
                                      ? formatDate(
                                          new Date(
                                            receipt.receivedOn + 'T00:00:00',
                                          ),
                                        )
                                      : '—'}
                                  </div>
                                </td>
                                <td className="max-w-[10rem] px-2.5 py-2">
                                  <span
                                    className="block truncate text-foreground"
                                    title={receipt.warehouseName}
                                  >
                                    {receipt.warehouseName}
                                  </span>
                                </td>
                                <td className="px-2.5 py-2">
                                  <div className="ml-auto flex max-w-[11rem] flex-col gap-1">
                                    <div className="flex items-center justify-between text-xs tabular-nums">
                                      <span className="text-muted-foreground">
                                        {intl.formatNumber(
                                          receipt.receivedItems,
                                        )}
                                        /{intl.formatNumber(receipt.totalItems)}{' '}
                                        TB
                                      </span>
                                      <span className="font-medium text-foreground">
                                        {pct}%
                                      </span>
                                    </div>
                                    <Progress
                                      value={pct}
                                      variant={
                                        pct >= 80 ? 'success' : 'primary'
                                      }
                                      className="h-1.5"
                                    />
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )
                ) : null}
              </CardContent>
            </Card>

            {/* QR Inventory & Accounting Data Completeness */}
            {summary.permissions.canViewMaterials && dataQuality ? (
              <Card className="min-w-0 overflow-hidden">
                <CardHeader className="flex flex-row items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <QrCode
                      className="size-5 shrink-0 text-primary"
                      aria-hidden="true"
                    />
                    <CardTitle>
                      {intl.formatMessage({
                        id: 'project.dashboard.accounting.dataQuality.title',
                      })}
                    </CardTitle>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    mode="link"
                    size="sm"
                    onClick={() =>
                      navigate(ROUTES.PROJECT.MATERIAL_QR_TRACKING)
                    }
                  >
                    {intl.formatMessage({
                      id: 'project.dashboard.accounting.dataQuality.viewQrTracking',
                    })}
                    <ArrowUpRight aria-hidden="true" />
                  </Button>
                </CardHeader>
                <CardContent className="min-w-0 space-y-4 pt-0">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <div className="flex items-baseline justify-between gap-2 text-xs">
                        <span className="font-medium text-foreground">
                          {intl.formatMessage({
                            id: 'project.dashboard.accounting.dataQuality.qrPrinted',
                          })}
                        </span>
                        <span className="font-semibold tabular-nums text-primary">
                          {formatPercent(qrPrintedRatio)}
                        </span>
                      </div>
                      <Progress
                        value={qrPrintedRatio * 100}
                        variant="primary"
                        className="h-2"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <div className="flex items-baseline justify-between gap-2 text-xs">
                        <span className="font-medium text-foreground">
                          {intl.formatMessage({
                            id: 'project.dashboard.accounting.dataQuality.qrScanned',
                          })}
                        </span>
                        <span className="font-semibold tabular-nums text-admin-success-text">
                          {formatPercent(qrScannedRatio)}
                        </span>
                      </div>
                      <Progress
                        value={qrScannedRatio * 100}
                        variant="success"
                        className="h-2"
                      />
                    </div>
                  </div>

                  <div className="divide-y divide-border rounded-md border border-border">
                    {dataQualityItems.map((item) => (
                      <Link
                        key={item.key}
                        to={item.to}
                        className="flex items-center justify-between gap-3 px-3 py-2 text-sm transition-colors hover:bg-muted/40"
                      >
                        <span className="min-w-0 truncate text-foreground">
                          {item.label}
                        </span>
                        <span className="flex shrink-0 items-center gap-2">
                          <Badge
                            variant={item.count > 0 ? item.variant : 'success'}
                            appearance="light"
                            size="sm"
                          >
                            {intl.formatNumber(item.count)} TB
                          </Badge>
                          <ChevronRight
                            className="size-4 text-muted-foreground"
                            aria-hidden="true"
                          />
                        </span>
                      </Link>
                    ))}
                  </div>
                </CardContent>
              </Card>
            ) : null}
          </section>
        </>
      ) : null}
    </div>
  );
}
