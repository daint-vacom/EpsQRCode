import { useEffect, useMemo, type ReactNode } from 'react';
import { MaterialDashboardEpsMaterialsChart } from '@/project/dashboard/charts/eps-materials.chart.generated';
import { MaterialDashboardHandoverTrendChart } from '@/project/dashboard/charts/handover-trend.chart.generated';
import { MaterialDashboardInspectionStatusChart } from '@/project/dashboard/charts/inspection-status.chart.generated';
import { MaterialDashboardReceiptTrendChart } from '@/project/dashboard/charts/receipt-trend.chart.generated';
import { useMaterialDashboardSummaryQuery } from '@/project/dashboard/hooks/use-material-dashboard';
import type {
  MaterialDashboardInspectionPoint,
  MaterialDashboardTrendPoint,
} from '@/project/dashboard/model/material-dashboard';
import { HANDOVER_PERMISSION_CODES } from '@/project/handover/model/handover-permissions';
import { MATERIAL_PERMISSION_CODES } from '@/project/materials/model/material-permissions';
import { MATERIAL_RECEIPT_PERMISSION_CODES } from '@/project/receipts/model/material-receipt';
import { SafetyInspectionReportPage } from '@/project/reports/pages/safety-inspection-report-page';
import {
  ArrowLeftRight,
  BarChart3,
  Boxes,
  Calculator,
  ClipboardCheck,
  House,
  ShieldCheck,
  TriangleAlert,
} from 'lucide-react';
import { useIntl } from 'react-intl';
import { useSearchParams } from 'react-router-dom';
import { PROJECT_FEATURE_ICONS } from '@/config/project-feature-icons';
import { getApiErrorMessage } from '@/lib/errors';
import { mergeSearchParams } from '@/lib/search-params';
import { useUser } from '@/providers/user-provider';
import { useWorkspace } from '@/providers/workspace-provider';
import { AdminMetricStrip } from '@/components/ui/admin-metric-strip';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';
import { PageHeader } from '@/components/ui/page-header';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

const INSPECTION_COLORS = {
  passed: 'var(--color-success-accent,var(--color-green-600))',
  failed: 'var(--color-destructive-accent,var(--color-red-600))',
  inProgress: 'var(--color-warning-accent,var(--color-yellow-600))',
} as const;

type DashboardView = 'default' | 'handover' | 'accounting' | 'inspection';
const DASHBOARD_VIEW_SEARCH_PARAM = 'dashboardView';

function getCurrentVietnamMonth(): {
  key: string;
  year: number;
  month: number;
} {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
  }).formatToParts(new Date());
  const year = Number(parts.find((part) => part.type === 'year')?.value);
  const month = Number(parts.find((part) => part.type === 'month')?.value);

  return {
    key: `${year}-${String(month).padStart(2, '0')}`,
    year,
    month,
  };
}

function formatMonthLabel(month: string) {
  const [year, numericMonth] = month.split('-');
  return `${numericMonth}/${year}`;
}

function ChartCard({
  title,
  icon: Icon,
  children,
}: {
  title: string;
  icon: typeof BarChart3;
  children: ReactNode;
}) {
  return (
    <Card className="min-w-0 overflow-hidden">
      <CardHeader className="items-start">
        <div className="flex min-w-0 items-start gap-2.5">
          <Icon
            className="mt-0.5 size-5 shrink-0 text-primary"
            aria-hidden="true"
          />
          <div className="min-w-0">
            <h2 className="font-semibold text-foreground">{title}</h2>
          </div>
        </div>
      </CardHeader>
      <CardContent className="min-w-0 pt-0">{children}</CardContent>
    </Card>
  );
}

function DashboardLoading({ label }: { label: string }) {
  const metricItems = ['total', 'available', 'loaned', 'needsInspection'].map(
    (key) => ({
      key,
      label: <Skeleton className="h-4 w-24" />,
      value: <Skeleton className="h-6 w-14" />,
    }),
  );

  return (
    <div className="space-y-admin-page-section" aria-label={label}>
      <AdminMetricStrip label={label} items={metricItems} />
      <div className="grid gap-admin-page-section lg:grid-cols-2">
        <Skeleton className="h-64 min-w-0" />
        <Skeleton className="h-64 min-w-0" />
      </div>
      <div className="grid items-start gap-admin-page-section lg:grid-cols-2">
        <Skeleton className="h-72 min-w-0" />
        <Skeleton className="h-72 min-w-0" />
      </div>
    </div>
  );
}

export function ProjectDashboardPage() {
  const intl = useIntl();
  const { hasPermission } = useUser();
  const { isPermissionsPending } = useWorkspace();
  const [searchParams, setSearchParams] = useSearchParams();
  const currentMonth = useMemo(getCurrentVietnamMonth, []);
  const canViewMaterials = hasPermission(MATERIAL_PERMISSION_CODES.view);
  const canViewReceipts = hasPermission(MATERIAL_RECEIPT_PERMISSION_CODES.view);
  const canViewHandovers = hasPermission(HANDOVER_PERMISSION_CODES.view);
  const canViewAccounting = canViewReceipts;
  const canViewInspections = canViewMaterials;
  const viewOptions: { value: DashboardView; label: string }[] = [];

  if (canViewMaterials) {
    viewOptions.push({
      value: 'default',
      label: intl.formatMessage({ id: 'project.dashboard.views.default' }),
    });
  }
  if (canViewHandovers) {
    viewOptions.push({
      value: 'handover',
      label: intl.formatMessage({ id: 'project.dashboard.views.handover' }),
    });
  }
  if (canViewAccounting) {
    viewOptions.push({
      value: 'accounting',
      label: intl.formatMessage({ id: 'project.dashboard.views.accounting' }),
    });
  }
  if (canViewInspections) {
    viewOptions.push({
      value: 'inspection',
      label: intl.formatMessage({ id: 'project.dashboard.views.inspection' }),
    });
  }

  const requestedView = searchParams.get(DASHBOARD_VIEW_SEARCH_PARAM);
  const activeViewOption =
    viewOptions.find((option) => option.value === requestedView) ??
    viewOptions[0];
  const activeView = activeViewOption?.value;
  useEffect(() => {
    if (isPermissionsPending || !activeView) return;
    if (requestedView === activeView) return;

    setSearchParams(
      (current) =>
        mergeSearchParams(current, {
          [DASHBOARD_VIEW_SEARCH_PARAM]: activeView,
        }),
      { replace: true },
    );
  }, [activeView, isPermissionsPending, requestedView, setSearchParams]);
  const query = useMaterialDashboardSummaryQuery(
    `${currentMonth.key}-01`,
    !isPermissionsPending && canViewMaterials && activeView === 'default',
  );
  const summary = query.data;
  const receiptTrend = useMemo<MaterialDashboardTrendPoint[]>(
    () =>
      (summary?.monthlyReceipts ?? []).map((point) => ({
        ...point,
        label: formatMonthLabel(point.month),
      })),
    [summary?.monthlyReceipts],
  );
  const handoverTrend = useMemo<MaterialDashboardTrendPoint[]>(
    () =>
      (summary?.monthlyHandovers ?? []).map((point) => ({
        ...point,
        label: formatMonthLabel(point.month),
      })),
    [summary?.monthlyHandovers],
  );
  const inspectionResults = summary?.inspectionResults;
  const inspectionPoints = useMemo<MaterialDashboardInspectionPoint[]>(
    () =>
      inspectionResults
        ? [
            {
              name: intl.formatMessage({
                id: 'project.dashboard.charts.inspection.passed',
              }),
              value: inspectionResults.passed,
              fill: INSPECTION_COLORS.passed,
            },
            {
              name: intl.formatMessage({
                id: 'project.dashboard.charts.inspection.failed',
              }),
              value: inspectionResults.failed,
              fill: INSPECTION_COLORS.failed,
            },
            {
              name: intl.formatMessage({
                id: 'project.dashboard.charts.inspection.inProgress',
              }),
              value: inspectionResults.inProgress,
              fill: INSPECTION_COLORS.inProgress,
            },
          ]
        : [],
    [inspectionResults, intl],
  );
  const inspectionTotal = inspectionPoints.reduce(
    (sum, point) => sum + point.value,
    0,
  );
  const epsMaterials = summary?.materialsByEpsUnit ?? [];
  const epsChartHeight = Math.max(180, epsMaterials.length * 30 + 8);

  return (
    <div className="flex min-h-full flex-col gap-admin-page-section px-admin-page-x py-admin-page-y">
      <Tabs
        value={activeView ?? '__no_authorized_view__'}
        onValueChange={(value) => {
          if (viewOptions.some((option) => option.value === value)) {
            setSearchParams(
              (current) =>
                mergeSearchParams(current, {
                  [DASHBOARD_VIEW_SEARCH_PARAM]: value,
                }),
              { replace: true },
            );
          }
        }}
        className="flex min-w-0 flex-col gap-admin-page-section"
      >
        <PageHeader
          title={intl.formatMessage({ id: 'project.dashboard.title' })}
          icon={PROJECT_FEATURE_ICONS.overview}
          titleAside={
            !isPermissionsPending && viewOptions.length > 0 ? (
              <div className="ml-6 min-w-0">
                <TabsList
                  variant="line"
                  size="md"
                  className="max-w-full gap-5 overflow-x-auto"
                >
                  {viewOptions.map((option) => {
                    const Icon =
                      option.value === 'default'
                        ? House
                        : option.value === 'handover'
                          ? ArrowLeftRight
                          : option.value === 'accounting'
                            ? Calculator
                            : ClipboardCheck;

                    return (
                      <TabsTrigger key={option.value} value={option.value}>
                        <Icon aria-hidden="true" />
                        {option.label}
                      </TabsTrigger>
                    );
                  })}
                </TabsList>
              </div>
            ) : null
          }
        />

        {isPermissionsPending ? (
          <DashboardLoading
            label={intl.formatMessage({ id: 'common.state.loading' })}
          />
        ) : !activeViewOption ? (
          <ErrorState
            title={intl.formatMessage({
              id: 'project.dashboard.errors.noViewAccessTitle',
            })}
            description={intl.formatMessage({
              id: 'project.dashboard.errors.noViewAccess',
            })}
          />
        ) : (
          viewOptions.map((option) => (
            <TabsContent
              key={option.value}
              value={option.value}
              className="mt-0"
            >
              {option.value === 'default' ? (
                query.isPending ? (
                  <DashboardLoading
                    label={intl.formatMessage({ id: 'common.state.loading' })}
                  />
                ) : query.isError ? (
                  <ErrorState
                    title={intl.formatMessage({
                      id: 'project.dashboard.errors.loadTitle',
                    })}
                    description={getApiErrorMessage(query.error)}
                    onRetry={() => void query.refetch()}
                  />
                ) : summary ? (
                  <div className="space-y-admin-page-section pb-1">
                    <AdminMetricStrip
                      label={intl.formatMessage({
                        id: 'project.dashboard.title',
                      })}
                      items={[
                        {
                          key: 'total',
                          label: intl.formatMessage({
                            id: 'project.dashboard.metrics.total',
                          }),
                          value: intl.formatNumber(summary.totalMaterials),
                          icon: <Boxes className="size-4 text-primary" />,
                        },
                        {
                          key: 'available',
                          label: intl.formatMessage({
                            id: 'project.dashboard.metrics.available',
                          }),
                          value: intl.formatNumber(summary.availableMaterials),
                          icon: (
                            <ShieldCheck className="size-4 text-admin-success-text" />
                          ),
                        },
                        {
                          key: 'loaned',
                          label: intl.formatMessage({
                            id: 'project.dashboard.metrics.loaned',
                          }),
                          value: intl.formatNumber(summary.loanedMaterials),
                          icon: (
                            <ArrowLeftRight className="size-4 text-primary" />
                          ),
                        },
                        {
                          key: 'needsInspection',
                          label: intl.formatMessage({
                            id: 'project.dashboard.metrics.needsInspection',
                          }),
                          value: intl.formatNumber(summary.materialsToInspect),
                          icon: (
                            <TriangleAlert className="size-4 text-[var(--color-warning-accent,var(--color-yellow-700))]" />
                          ),
                        },
                      ]}
                    />

                    {canViewReceipts || canViewHandovers ? (
                      <section
                        aria-label={intl.formatMessage({
                          id: 'project.dashboard.charts.monthly.sectionLabel',
                        })}
                        className={
                          canViewReceipts && canViewHandovers
                            ? 'grid gap-admin-page-section lg:grid-cols-2'
                            : 'grid gap-admin-page-section'
                        }
                      >
                        {canViewReceipts ? (
                          <ChartCard
                            title={intl.formatMessage({
                              id: 'project.dashboard.charts.receipts.title',
                            })}
                            icon={BarChart3}
                          >
                            <MaterialDashboardReceiptTrendChart
                              data={receiptTrend}
                              className="h-[176px]"
                            />
                          </ChartCard>
                        ) : null}
                        {canViewHandovers ? (
                          <ChartCard
                            title={intl.formatMessage({
                              id: 'project.dashboard.charts.handovers.title',
                            })}
                            icon={BarChart3}
                          >
                            <MaterialDashboardHandoverTrendChart
                              data={handoverTrend}
                              className="h-[176px]"
                            />
                          </ChartCard>
                        ) : null}
                      </section>
                    ) : null}

                    <section className="grid gap-admin-page-section lg:grid-cols-2">
                      <ChartCard
                        title={intl.formatMessage({
                          id: 'project.dashboard.charts.eps.title',
                        })}
                        icon={BarChart3}
                      >
                        {epsMaterials.length === 0 ? (
                          <EmptyState
                            icon={Boxes}
                            title={intl.formatMessage({
                              id: 'project.dashboard.charts.eps.empty',
                            })}
                            className="min-h-[180px]"
                          />
                        ) : (
                          <div
                            role="region"
                            aria-label={intl.formatMessage({
                              id: 'project.dashboard.charts.eps.title',
                            })}
                            className="min-w-0 rounded-sm"
                          >
                            <MaterialDashboardEpsMaterialsChart
                              data={epsMaterials}
                              height={epsChartHeight}
                              className="w-full"
                            />
                          </div>
                        )}
                      </ChartCard>

                      <ChartCard
                        title={intl.formatMessage(
                          {
                            id: 'project.dashboard.charts.inspection.title',
                          },
                          {
                            month: currentMonth.month,
                            year: currentMonth.year,
                          },
                        )}
                        icon={ClipboardCheck}
                      >
                        {inspectionTotal === 0 ? (
                          <EmptyState
                            icon={ShieldCheck}
                            title={intl.formatMessage({
                              id: 'project.dashboard.charts.inspection.empty',
                            })}
                            className="min-h-[180px]"
                          />
                        ) : (
                          <div className="flex min-w-0 flex-col items-center gap-3 sm:flex-row sm:items-center">
                            <div className="relative h-[180px] w-[180px] shrink-0">
                              <MaterialDashboardInspectionStatusChart
                                data={inspectionPoints}
                                className="h-[180px] w-full aspect-auto"
                              />
                              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                                <span className="text-2xl font-semibold tabular-nums text-foreground">
                                  {intl.formatNumber(inspectionTotal)}
                                </span>
                                <span className="max-w-24 text-xs text-muted-foreground">
                                  {intl.formatMessage({
                                    id: 'project.dashboard.charts.inspection.totalLabel',
                                  })}
                                </span>
                              </div>
                            </div>
                            <div className="min-w-0 flex-1 space-y-3">
                              {inspectionPoints.map((point) => (
                                <div
                                  key={point.name}
                                  className="flex items-start justify-between gap-2 text-sm"
                                >
                                  <span className="flex min-w-0 items-start gap-2 text-muted-foreground">
                                    <span
                                      aria-hidden="true"
                                      className="mt-1 size-2.5 shrink-0 rounded-sm"
                                      style={{ backgroundColor: point.fill }}
                                    />
                                    <span className="min-w-0">
                                      {point.name}
                                    </span>
                                  </span>
                                  <span className="shrink-0 font-medium tabular-nums text-foreground">
                                    {intl.formatNumber(point.value)}{' '}
                                    <span className="font-normal text-muted-foreground">
                                      (
                                      {intl.formatNumber(
                                        point.value / inspectionTotal,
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
                      </ChartCard>
                    </section>
                  </div>
                ) : (
                  <EmptyState
                    icon={BarChart3}
                    title={intl.formatMessage({ id: 'common.state.empty' })}
                  />
                )
              ) : option.value === 'inspection' ? (
                <SafetyInspectionReportPage embedded />
              ) : (
                <EmptyState
                  icon={
                    option.value === 'handover'
                      ? ArrowLeftRight
                      : option.value === 'accounting'
                        ? Calculator
                        : ClipboardCheck
                  }
                  title={intl.formatMessage({
                    id: 'project.dashboard.views.placeholderTitle',
                  })}
                  description={intl.formatMessage(
                    { id: 'project.dashboard.views.placeholderDescription' },
                    { view: option.label },
                  )}
                  className="min-h-[260px]"
                />
              )}
            </TabsContent>
          ))
        )}
      </Tabs>
    </div>
  );
}
