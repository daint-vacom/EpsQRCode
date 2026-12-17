import { useCallback, useMemo, useState } from 'react';
import { buildPath, ROUTES } from '@/constants/routes';
import { EpsUnitSelect } from '@/project/custodians/components/custodian-catalog-selects';
import { HandoverMonthlyTrendChart } from '@/project/dashboard/charts/handover-monthly-trend.chart.generated';
import { HandoverPartyFlowChart } from '@/project/dashboard/charts/handover-party-flow.chart.generated';
import { HandoverStatusBreakdownChart } from '@/project/dashboard/charts/handover-status-breakdown.chart.generated';
import { useHandoverDashboardSummaryQuery } from '@/project/dashboard/hooks/use-handover-dashboard';
import {
  DASHBOARD_PERIOD_SEARCH_PARAMS,
  formatDashboardMonthLabel,
  getCurrentVietnamYear,
  readDashboardPeriodUrlState,
} from '@/project/dashboard/model/dashboard-period-url';
import type {
  HandoverDashboardMonthlyPoint,
  HandoverDashboardStatusPoint,
} from '@/project/dashboard/model/handover-dashboard';
import { ReportPeriodSelect } from '@/project/reports/components/report-period-select';
import {
  resolveReportPeriod,
  type ReportPeriodKey,
} from '@/project/reports/model/report-period';
import {
  ArrowLeftRight,
  ArrowUpRight,
  BarChart3,
  CheckCircle2,
  Clock3,
  PieChart,
  QrCode,
  ShieldAlert,
  TableProperties,
  TriangleAlert,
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
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

const HANDOVER_PARTY_FILTER_PARAM = 'handoverPartyId';

const STATUS_COLORS = {
  completed: 'var(--admin-success-text, #388e2f)',
  pending: 'var(--admin-amber-primary, #fe9a00)',
  draft: 'var(--admin-neutral-400, #a3a4b0)',
  rejected: 'var(--admin-red-primary, #b42318)',
  cancelled: 'var(--admin-neutral-500, #858595)',
} as const;

function HandoverDashboardLoading({ label }: { label: string }) {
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

export function HandoverDashboardPanel({
  enabled = true,
}: {
  enabled?: boolean;
}) {
  const intl = useIntl();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [partyView, setPartyView] = useState<'chart' | 'details'>('chart');
  const currentYear = useMemo(getCurrentVietnamYear, []);
  const periodState = readDashboardPeriodUrlState(searchParams, currentYear);
  const { selectedPeriod, selectedPeriodYear, startDate, endDate } =
    periodState;
  const partyId = searchParams.get(HANDOVER_PARTY_FILTER_PARAM) ?? '';
  const validDateRange = Boolean(startDate && endDate && startDate <= endDate);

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
      partyId: partyId || undefined,
    }),
    [endDate, partyId, startDate],
  );

  const query = useHandoverDashboardSummaryQuery(
    filters,
    enabled && validDateRange,
  );
  const summary = query.data;

  const monthlyData = useMemo<HandoverDashboardMonthlyPoint[]>(
    () =>
      (summary?.monthlyTrend ?? []).map((point) => ({
        ...point,
        label: formatDashboardMonthLabel(point.month),
      })),
    [summary?.monthlyTrend],
  );

  const statusPoints = useMemo<HandoverDashboardStatusPoint[]>(() => {
    if (!summary) return [];
    const sb = summary.statusBreakdown;
    return [
      {
        name: intl.formatMessage({
          id: 'project.dashboard.handover.status.completed',
        }),
        value: sb.completed,
        fill: STATUS_COLORS.completed,
      },
      {
        name: intl.formatMessage({
          id: 'project.dashboard.handover.status.pending',
        }),
        value: sb.pending,
        fill: STATUS_COLORS.pending,
      },
      {
        name: intl.formatMessage({
          id: 'project.dashboard.handover.status.draft',
        }),
        value: sb.draft,
        fill: STATUS_COLORS.draft,
      },
      {
        name: intl.formatMessage({
          id: 'project.dashboard.handover.status.rejected',
        }),
        value: sb.rejected,
        fill: STATUS_COLORS.rejected,
      },
      {
        name: intl.formatMessage({
          id: 'project.dashboard.handover.status.cancelled',
        }),
        value: sb.cancelled,
        fill: STATUS_COLORS.cancelled,
      },
    ];
  }, [intl, summary]);

  const statusTotal = statusPoints.reduce((acc, item) => acc + item.value, 0);
  const modeTotal = summary
    ? summary.modeBreakdown.standard +
      summary.modeBreakdown.warehouseAllocation +
      summary.modeBreakdown.warehouseRequest
    : 0;

  const formatAvgDuration = (hours: number | null) => {
    if (hours === null || !Number.isFinite(hours)) return null;
    if (hours < 24) {
      return intl.formatMessage(
        { id: 'project.dashboard.handover.kpis.avgHours' },
        {
          value: intl.formatNumber(hours, { maximumFractionDigits: 1 }),
        },
      );
    }
    return intl.formatMessage(
      { id: 'project.dashboard.handover.kpis.avgDays' },
      {
        value: intl.formatNumber(hours / 24, { maximumFractionDigits: 1 }),
      },
    );
  };

  const formatPercent = (ratio: number) =>
    intl.formatNumber(ratio, {
      style: 'percent',
      maximumFractionDigits: 1,
    });

  const handoverTypeLabel = (type: 'transfer' | 'loan' | 'return') => {
    if (type === 'loan') {
      return intl.formatMessage({
        id: 'project.dashboard.handover.types.loan',
      });
    }
    if (type === 'return') {
      return intl.formatMessage({
        id: 'project.dashboard.handover.types.return',
      });
    }
    return intl.formatMessage({
      id: 'project.dashboard.handover.types.transfer',
    });
  };

  const quality = summary?.qualityMetrics;
  const totalOutcomeItems =
    (quality?.receivedItemCount ?? 0) + (quality?.notReceivedItemCount ?? 0);
  const receivedRatio =
    totalOutcomeItems > 0
      ? (quality?.receivedItemCount ?? 0) / totalOutcomeItems
      : 0;
  const totalConditionItems =
    (quality?.goodConditionCount ?? 0) + (quality?.damagedConditionCount ?? 0);
  const goodConditionRatio =
    totalConditionItems > 0
      ? (quality?.goodConditionCount ?? 0) / totalConditionItems
      : 0;
  const qrEligible = quality?.eligibleHandoversForQrCount ?? 0;
  const qrRatio =
    qrEligible > 0 ? (quality?.handoversUsingQrCount ?? 0) / qrEligible : 0;
  const senderQrRatio =
    qrEligible > 0
      ? (quality?.senderQrSessionHandoverCount ?? 0) / qrEligible
      : 0;
  const receiverQrRatio =
    qrEligible > 0
      ? (quality?.receiverQrSessionHandoverCount ?? 0) / qrEligible
      : 0;

  return (
    <div className="space-y-admin-page-section pb-1">
      {/* Filter Bar */}
      <Card className="min-w-0">
        <CardContent className="min-w-0">
          <div className="grid min-w-0 gap-x-5 gap-y-3 md:grid-cols-2 xl:grid-cols-4">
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
              <Label htmlFor="handover-dashboard-start-date">
                {intl.formatMessage({
                  id: 'reports.safetyInspection.filters.startDate',
                })}
              </Label>
              <DatePickerInput
                id="handover-dashboard-start-date"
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
              <Label htmlFor="handover-dashboard-end-date">
                {intl.formatMessage({
                  id: 'reports.safetyInspection.filters.endDate',
                })}
              </Label>
              <DatePickerInput
                id="handover-dashboard-end-date"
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
                  id: 'project.materials.fields.epsUnit',
                })}
              </Label>
              <EpsUnitSelect
                aria-label={intl.formatMessage({
                  id: 'project.materials.fields.epsUnit',
                })}
                value={partyId}
                onChange={(value) =>
                  updateSearchParams({
                    [HANDOVER_PARTY_FILTER_PARAM]: value || null,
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
        <HandoverDashboardLoading
          label={intl.formatMessage({ id: 'common.state.loading' })}
        />
      ) : query.isError ? (
        <ErrorState
          title={intl.formatMessage({
            id: 'project.dashboard.handover.errors.loadTitle',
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
              id: 'project.dashboard.views.handover',
            })}
            items={[
              {
                key: 'totalHandovers',
                label: intl.formatMessage({
                  id: 'project.dashboard.handover.kpis.totalInPeriod',
                }),
                value: intl.formatNumber(summary.kpis.totalHandoversInPeriod),
                icon: <ArrowLeftRight className="size-4 text-primary" />,
                detail: intl.formatMessage(
                  { id: 'project.dashboard.handover.kpis.itemsMoved' },
                  {
                    count: intl.formatNumber(
                      summary.kpis.totalItemsMovedInPeriod,
                    ),
                  },
                ),
                onClick: () => navigate(ROUTES.PROJECT.HANDOVERS),
              },
              {
                key: 'pending',
                label: intl.formatMessage({
                  id: 'project.dashboard.handover.kpis.pending',
                }),
                value: (
                  <span className="text-admin-amber-primary">
                    {intl.formatNumber(summary.kpis.pendingCount)}
                  </span>
                ),
                icon: <Clock3 className="size-4 text-admin-amber-primary" />,
                detail: (
                  <span>
                    {intl.formatMessage(
                      { id: 'project.dashboard.handover.kpis.needsMyAction' },
                      {
                        count: intl.formatNumber(
                          summary.kpis.pendingNeedsActionCount,
                        ),
                      },
                    )}
                    {summary.kpis.pendingOverduePlannedCount > 0 ? (
                      <>
                        {' · '}
                        <span className="font-medium text-destructive">
                          {intl.formatMessage(
                            {
                              id: 'project.dashboard.handover.kpis.overduePlanned',
                            },
                            {
                              count: intl.formatNumber(
                                summary.kpis.pendingOverduePlannedCount,
                              ),
                            },
                          )}
                        </span>
                      </>
                    ) : null}
                  </span>
                ),
                onClick: () =>
                  navigate({
                    pathname: ROUTES.PROJECT.HANDOVERS,
                    search: '?status=pending',
                  }),
              },
              {
                key: 'loaned',
                label: intl.formatMessage({
                  id: 'project.dashboard.handover.kpis.loaned',
                }),
                value: (
                  <span className="text-primary">
                    {intl.formatNumber(summary.kpis.loanedMaterialsCount)}
                  </span>
                ),
                icon:
                  summary.kpis.overdueLoanMaterialsCount > 0 ? (
                    <TriangleAlert className="size-4 text-destructive" />
                  ) : (
                    <ArrowLeftRight className="size-4 text-primary" />
                  ),
                detail:
                  summary.kpis.overdueLoanMaterialsCount > 0 ? (
                    <span className="font-medium text-destructive">
                      {intl.formatMessage(
                        { id: 'project.dashboard.handover.kpis.overdueLoans' },
                        {
                          count: intl.formatNumber(
                            summary.kpis.overdueLoanMaterialsCount,
                          ),
                        },
                      )}
                    </span>
                  ) : (
                    intl.formatMessage({
                      id: 'project.dashboard.handover.kpis.noOverdueLoans',
                    })
                  ),
                onClick: () =>
                  navigate({
                    pathname: ROUTES.PROJECT.HANDOVERS,
                    search: '?type=loan&status=completed',
                  }),
              },
              {
                key: 'completion',
                label: intl.formatMessage({
                  id: 'project.dashboard.handover.kpis.completionRate',
                }),
                value: (
                  <span className="text-admin-success-text">
                    {formatPercent(summary.kpis.completionRate)}
                  </span>
                ),
                icon: (
                  <CheckCircle2 className="size-4 text-admin-success-text" />
                ),
                detail:
                  [
                    formatAvgDuration(summary.kpis.avgConfirmationHours),
                    summary.kpis.rejectedInPeriodCount > 0
                      ? intl.formatMessage(
                          {
                            id: 'project.dashboard.handover.kpis.rejectedCount',
                          },
                          {
                            count: intl.formatNumber(
                              summary.kpis.rejectedInPeriodCount,
                            ),
                          },
                        )
                      : null,
                  ]
                    .filter(Boolean)
                    .join(' · ') || '—',
                onClick: () =>
                  navigate({
                    pathname: ROUTES.PROJECT.HANDOVERS,
                    search: '?status=completed',
                  }),
              },
            ]}
          />

          {/* Row 2: Monthly Trend + Status & Mode Breakdown */}
          <section className="grid gap-admin-page-section lg:grid-cols-2">
            <Card className="h-full min-w-0 overflow-hidden">
              <CardHeader className="items-start">
                <div className="flex min-w-0 items-center gap-2.5">
                  <BarChart3
                    className="size-5 shrink-0 text-primary"
                    aria-hidden="true"
                  />
                  <CardTitle>
                    {intl.formatMessage({
                      id: 'project.dashboard.handover.charts.monthlyTrend.title',
                    })}
                  </CardTitle>
                </div>
              </CardHeader>
              <CardContent className="min-w-0 pt-0">
                {monthlyData.every(
                  (point) =>
                    point.transferCount === 0 &&
                    point.loanCount === 0 &&
                    point.returnCount === 0 &&
                    point.totalItems === 0,
                ) ? (
                  <EmptyState
                    icon={BarChart3}
                    title={intl.formatMessage({
                      id: 'project.dashboard.handover.charts.monthlyTrend.empty',
                    })}
                    className="min-h-[220px]"
                  />
                ) : (
                  <HandoverMonthlyTrendChart
                    data={monthlyData}
                    className="h-[248px]"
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
                      id: 'project.dashboard.handover.charts.statusBreakdown.title',
                    })}
                  </CardTitle>
                </div>
              </CardHeader>
              <CardContent className="min-w-0 space-y-4 pt-0">
                {statusTotal === 0 ? (
                  <EmptyState
                    icon={PieChart}
                    title={intl.formatMessage({
                      id: 'project.dashboard.handover.charts.statusBreakdown.empty',
                    })}
                    className="min-h-[220px]"
                  />
                ) : (
                  <>
                    <div className="flex min-w-0 flex-col items-center gap-3 sm:flex-row sm:items-center">
                      <div className="relative h-[168px] w-[168px] shrink-0">
                        <HandoverStatusBreakdownChart
                          data={statusPoints}
                          className="h-[168px] w-full aspect-auto"
                        />
                        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                          <span className="text-xl font-semibold tabular-nums text-foreground">
                            {intl.formatNumber(statusTotal)}
                          </span>
                          <span className="text-xs text-muted-foreground">
                            {intl.formatMessage({
                              id: 'project.dashboard.handover.charts.statusBreakdown.unit',
                            })}
                          </span>
                        </div>
                      </div>
                      <div className="min-w-0 flex-1 space-y-2">
                        {statusPoints.map((point) => (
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
                              {intl.formatNumber(point.value)}{' '}
                              <span className="font-normal text-muted-foreground">
                                ({formatPercent(point.value / statusTotal)})
                              </span>
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Mode breakdown strip */}
                    {modeTotal > 0 ? (
                      <div className="space-y-2 border-t border-border pt-3">
                        <div className="flex h-2 w-full overflow-hidden rounded-full bg-muted">
                          <span
                            className="h-full bg-primary"
                            style={{
                              width: `${(summary.modeBreakdown.standard / modeTotal) * 100}%`,
                            }}
                          />
                          <span
                            className="h-full bg-admin-amber-primary"
                            style={{
                              width: `${(summary.modeBreakdown.warehouseAllocation / modeTotal) * 100}%`,
                            }}
                          />
                          <span
                            className="h-full bg-admin-violet-primary"
                            style={{
                              width: `${(summary.modeBreakdown.warehouseRequest / modeTotal) * 100}%`,
                            }}
                          />
                        </div>
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                          <span className="inline-flex items-center gap-1.5">
                            <span className="size-2 rounded-sm bg-primary" />
                            {intl.formatMessage(
                              {
                                id: 'project.dashboard.handover.modes.standard',
                              },
                              {
                                count: intl.formatNumber(
                                  summary.modeBreakdown.standard,
                                ),
                              },
                            )}
                          </span>
                          <span className="inline-flex items-center gap-1.5">
                            <span className="size-2 rounded-sm bg-admin-amber-primary" />
                            {intl.formatMessage(
                              {
                                id: 'project.dashboard.handover.modes.warehouseAllocation',
                              },
                              {
                                count: intl.formatNumber(
                                  summary.modeBreakdown.warehouseAllocation,
                                ),
                              },
                            )}
                          </span>
                          <span className="inline-flex items-center gap-1.5">
                            <span className="size-2 rounded-sm bg-admin-violet-primary" />
                            {intl.formatMessage(
                              {
                                id: 'project.dashboard.handover.modes.warehouseRequest',
                              },
                              {
                                count: intl.formatNumber(
                                  summary.modeBreakdown.warehouseRequest,
                                ),
                              },
                            )}
                          </span>
                          {summary.modeBreakdown.withOnwardCount > 0 ? (
                            <span className="font-medium text-foreground">
                              {intl.formatMessage(
                                {
                                  id: 'project.dashboard.handover.modes.withOnward',
                                },
                                {
                                  count: intl.formatNumber(
                                    summary.modeBreakdown.withOnwardCount,
                                  ),
                                },
                              )}
                            </span>
                          ) : null}
                        </div>
                      </div>
                    ) : null}
                  </>
                )}
              </CardContent>
            </Card>
          </section>

          {/* Row 3: Party Flow + Reception Quality & QR Adoption */}
          <section className="grid gap-admin-page-section lg:grid-cols-2">
            <Tabs
              value={partyView}
              onValueChange={(value) => {
                if (value === 'chart' || value === 'details') {
                  setPartyView(value);
                }
              }}
              className="min-w-0"
            >
              <Card className="h-full min-w-0 overflow-hidden">
                <CardHeader className="flex flex-row items-center justify-between gap-3">
                  <CardHeading className="min-w-0">
                    <CardTitle>
                      {intl.formatMessage({
                        id: 'project.dashboard.handover.charts.partyFlow.title',
                      })}
                    </CardTitle>
                  </CardHeading>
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
                </CardHeader>
                <CardContent className="min-w-0 pt-0">
                  {summary.partyFlow.length === 0 ? (
                    <EmptyState
                      icon={ArrowLeftRight}
                      title={intl.formatMessage({
                        id: 'project.dashboard.handover.charts.partyFlow.empty',
                      })}
                      className="min-h-[220px]"
                    />
                  ) : (
                    <>
                      <TabsContent value="chart" className="mt-0">
                        <HandoverPartyFlowChart
                          data={summary.partyFlow.slice(0, 8)}
                        />
                      </TabsContent>
                      <TabsContent value="details" className="mt-0">
                        <div className="min-w-0 overflow-x-auto rounded-md border border-border">
                          <table className="w-full min-w-[28rem] text-xs">
                            <thead>
                              <tr className="bg-muted/60 text-muted-foreground">
                                <th className="px-2.5 py-1.5 text-left font-medium">
                                  {intl.formatMessage({
                                    id: 'project.dashboard.handover.partyTable.party',
                                  })}
                                </th>
                                <th className="px-2.5 py-1.5 text-right font-medium">
                                  {intl.formatMessage({
                                    id: 'project.dashboard.handover.partyTable.sentItems',
                                  })}
                                </th>
                                <th className="px-2.5 py-1.5 text-right font-medium">
                                  {intl.formatMessage({
                                    id: 'project.dashboard.handover.partyTable.receivedItems',
                                  })}
                                </th>
                                <th className="px-2.5 py-1.5 text-right font-medium">
                                  {intl.formatMessage({
                                    id: 'project.dashboard.handover.partyTable.pending',
                                  })}
                                </th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-border">
                              {summary.partyFlow.map((row) => (
                                <tr key={row.partyKey}>
                                  <td className="px-2.5 py-1.5 font-medium text-foreground">
                                    <span
                                      className="block truncate"
                                      title={row.partyName}
                                    >
                                      {row.partyShortName}
                                    </span>
                                  </td>
                                  <td className="px-2.5 py-1.5 text-right tabular-nums">
                                    {intl.formatNumber(row.sentItemCount)}
                                  </td>
                                  <td className="px-2.5 py-1.5 text-right tabular-nums">
                                    {intl.formatNumber(row.receivedItemCount)}
                                  </td>
                                  <td className="px-2.5 py-1.5 text-right tabular-nums">
                                    {row.pendingCount > 0 ? (
                                      <span className="font-medium text-admin-amber-primary">
                                        {intl.formatNumber(row.pendingCount)}
                                      </span>
                                    ) : (
                                      '0'
                                    )}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </TabsContent>
                    </>
                  )}
                </CardContent>
              </Card>
            </Tabs>

            <Card className="min-w-0 overflow-hidden">
              <CardHeader className="items-start">
                <div className="flex min-w-0 items-center gap-2.5">
                  <QrCode
                    className="size-5 shrink-0 text-primary"
                    aria-hidden="true"
                  />
                  <CardTitle>
                    {intl.formatMessage({
                      id: 'project.dashboard.handover.quality.title',
                    })}
                  </CardTitle>
                </div>
              </CardHeader>
              <CardContent className="min-w-0 space-y-4 pt-0">
                {/* Reception completeness */}
                <div className="space-y-1.5">
                  <div className="flex items-baseline justify-between gap-2 text-sm">
                    <span className="font-medium text-foreground">
                      {intl.formatMessage({
                        id: 'project.dashboard.handover.quality.receptionRate',
                      })}
                    </span>
                    <span className="font-semibold tabular-nums text-admin-success-text">
                      {totalOutcomeItems > 0
                        ? formatPercent(receivedRatio)
                        : '—'}
                    </span>
                  </div>
                  <Progress
                    value={receivedRatio * 100}
                    variant="success"
                    className="h-2"
                  />
                  <p className="text-xs text-muted-foreground tabular-nums">
                    {intl.formatMessage(
                      {
                        id: 'project.dashboard.handover.quality.receptionDetail',
                      },
                      {
                        received: intl.formatNumber(
                          quality?.receivedItemCount ?? 0,
                        ),
                        notReceived: intl.formatNumber(
                          quality?.notReceivedItemCount ?? 0,
                        ),
                      },
                    )}
                  </p>
                </div>

                {/* Condition on receipt */}
                <div className="space-y-1.5">
                  <div className="flex items-baseline justify-between gap-2 text-sm">
                    <span className="font-medium text-foreground">
                      {intl.formatMessage({
                        id: 'project.dashboard.handover.quality.conditionRate',
                      })}
                    </span>
                    <span className="font-semibold tabular-nums text-foreground">
                      {totalConditionItems > 0
                        ? formatPercent(goodConditionRatio)
                        : '—'}
                    </span>
                  </div>
                  <Progress
                    value={goodConditionRatio * 100}
                    variant={
                      (quality?.damagedConditionCount ?? 0) > 0
                        ? 'primary'
                        : 'success'
                    }
                    className="h-2"
                  />
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground tabular-nums">
                    <span>
                      {intl.formatMessage(
                        {
                          id: 'project.dashboard.handover.quality.conditionDetail',
                        },
                        {
                          good: intl.formatNumber(
                            quality?.goodConditionCount ?? 0,
                          ),
                          damaged: intl.formatNumber(
                            quality?.damagedConditionCount ?? 0,
                          ),
                        },
                      )}
                    </span>
                    {(quality?.degradedOnReceiptCount ?? 0) > 0 ? (
                      <Badge variant="destructive" appearance="light" size="sm">
                        <ShieldAlert aria-hidden="true" />
                        {intl.formatMessage(
                          {
                            id: 'project.dashboard.handover.quality.degradedAlert',
                          },
                          {
                            count: intl.formatNumber(
                              quality?.degradedOnReceiptCount ?? 0,
                            ),
                          },
                        )}
                      </Badge>
                    ) : null}
                  </div>
                </div>

                {/* QR verification adoption */}
                <div className="space-y-1.5 border-t border-border pt-3">
                  <div className="flex items-baseline justify-between gap-2 text-sm">
                    <span className="font-medium text-foreground">
                      {intl.formatMessage({
                        id: 'project.dashboard.handover.quality.qrAdoption',
                      })}
                    </span>
                    <span className="font-semibold tabular-nums text-primary">
                      {qrEligible > 0 ? formatPercent(qrRatio) : '—'}
                    </span>
                  </div>
                  <Progress
                    value={qrRatio * 100}
                    variant="primary"
                    className="h-2"
                  />
                  <p className="text-xs text-muted-foreground tabular-nums">
                    {intl.formatMessage(
                      { id: 'project.dashboard.handover.quality.qrDetail' },
                      {
                        senderPercent: formatPercent(senderQrRatio),
                        receiverPercent: formatPercent(receiverQrRatio),
                        usingCount: intl.formatNumber(
                          quality?.handoversUsingQrCount ?? 0,
                        ),
                        totalCount: intl.formatNumber(qrEligible),
                      },
                    )}
                  </p>
                </div>
              </CardContent>
            </Card>
          </section>

          {/* Row 4: Quick Actions (Urgent Pending + Overdue/Upcoming Loans) */}
          <section className="grid gap-admin-page-section lg:grid-cols-2">
            {/* Urgent pending handovers */}
            <Card className="min-w-0 overflow-hidden">
              <CardHeader className="flex flex-row items-center justify-between gap-2">
                <CardTitle>
                  {intl.formatMessage({
                    id: 'project.dashboard.handover.urgentPending.title',
                  })}
                </CardTitle>
                <Button
                  type="button"
                  variant="ghost"
                  mode="link"
                  size="sm"
                  onClick={() =>
                    navigate({
                      pathname: ROUTES.PROJECT.HANDOVERS,
                      search: '?status=pending',
                    })
                  }
                >
                  {intl.formatMessage(
                    { id: 'project.dashboard.common.viewAllCount' },
                    { count: intl.formatNumber(summary.kpis.pendingCount) },
                  )}
                  <ArrowUpRight aria-hidden="true" />
                </Button>
              </CardHeader>
              <CardContent className="min-w-0 pt-0">
                {summary.urgentPendingHandovers.length === 0 ? (
                  <EmptyState
                    icon={CheckCircle2}
                    title={intl.formatMessage({
                      id: 'project.dashboard.handover.urgentPending.empty',
                    })}
                    className="min-h-[160px]"
                  />
                ) : (
                  <div className="min-w-0 overflow-x-auto rounded-md border border-border">
                    <table className="w-full min-w-[28rem] text-sm">
                      <thead>
                        <tr className="bg-muted/60 text-muted-foreground">
                          <th className="px-2.5 py-2 text-left font-medium">
                            {intl.formatMessage({
                              id: 'project.dashboard.handover.urgentPending.code',
                            })}
                          </th>
                          <th className="px-2.5 py-2 text-left font-medium">
                            {intl.formatMessage({
                              id: 'project.dashboard.handover.urgentPending.parties',
                            })}
                          </th>
                          <th className="px-2.5 py-2 text-right font-medium">
                            {intl.formatMessage({
                              id: 'project.dashboard.handover.urgentPending.items',
                            })}
                          </th>
                          <th className="px-2.5 py-2 text-right font-medium">
                            {intl.formatMessage({
                              id: 'project.dashboard.handover.urgentPending.waiting',
                            })}
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {summary.urgentPendingHandovers.map((item) => (
                          <tr
                            key={item.id}
                            className="transition-colors hover:bg-muted/30"
                          >
                            <td className="px-2.5 py-2">
                              <Link
                                to={buildPath(ROUTES.PROJECT.HANDOVER_DETAIL, {
                                  id: item.id,
                                })}
                                className="font-medium text-primary hover:underline"
                              >
                                {item.code}
                              </Link>
                              <div className="text-xs text-muted-foreground">
                                {handoverTypeLabel(item.type)}
                              </div>
                            </td>
                            <td className="max-w-[14rem] px-2.5 py-2">
                              <span
                                className="block truncate text-foreground"
                                title={`${item.senderName} → ${item.recipientName}`}
                              >
                                {item.senderName} → {item.recipientName}
                              </span>
                            </td>
                            <td className="px-2.5 py-2 text-right tabular-nums">
                              {intl.formatNumber(item.itemCount)}
                            </td>
                            <td className="px-2.5 py-2 text-right">
                              <Badge
                                variant={
                                  item.isOverduePlanned || item.waitingDays > 3
                                    ? 'destructive'
                                    : item.needsMyAction
                                      ? 'warning'
                                      : 'secondary'
                                }
                                appearance="light"
                                size="sm"
                              >
                                {item.isOverduePlanned
                                  ? intl.formatMessage({
                                      id: 'project.dashboard.handover.urgentPending.overduePlannedBadge',
                                    })
                                  : intl.formatMessage(
                                      {
                                        id: 'project.dashboard.handover.urgentPending.waitingDays',
                                      },
                                      {
                                        days: intl.formatNumber(
                                          item.waitingDays,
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

            {/* Overdue & upcoming loans */}
            <Card className="min-w-0 overflow-hidden">
              <CardHeader className="flex flex-row items-center justify-between gap-2">
                <CardTitle>
                  {intl.formatMessage({
                    id: 'project.dashboard.handover.loanAlerts.title',
                  })}
                </CardTitle>
                <Button
                  type="button"
                  variant="ghost"
                  mode="link"
                  size="sm"
                  onClick={() =>
                    navigate({
                      pathname: ROUTES.PROJECT.HANDOVERS,
                      search: '?type=loan&status=completed',
                    })
                  }
                >
                  {intl.formatMessage(
                    { id: 'project.dashboard.common.viewAllCount' },
                    {
                      count: intl.formatNumber(
                        summary.kpis.overdueLoanHandoversCount ||
                          summary.overdueAndUpcomingLoans.length,
                      ),
                    },
                  )}
                  <ArrowUpRight aria-hidden="true" />
                </Button>
              </CardHeader>
              <CardContent className="min-w-0 pt-0">
                {summary.overdueAndUpcomingLoans.length === 0 ? (
                  <EmptyState
                    icon={CheckCircle2}
                    title={intl.formatMessage({
                      id: 'project.dashboard.handover.loanAlerts.empty',
                    })}
                    className="min-h-[160px]"
                  />
                ) : (
                  <div className="min-w-0 overflow-x-auto rounded-md border border-border">
                    <table className="w-full min-w-[28rem] text-sm">
                      <thead>
                        <tr className="bg-muted/60 text-muted-foreground">
                          <th className="px-2.5 py-2 text-left font-medium">
                            {intl.formatMessage({
                              id: 'project.dashboard.handover.loanAlerts.code',
                            })}
                          </th>
                          <th className="px-2.5 py-2 text-left font-medium">
                            {intl.formatMessage({
                              id: 'project.dashboard.handover.loanAlerts.borrower',
                            })}
                          </th>
                          <th className="px-2.5 py-2 text-right font-medium">
                            {intl.formatMessage({
                              id: 'project.dashboard.handover.loanAlerts.items',
                            })}
                          </th>
                          <th className="px-2.5 py-2 text-right font-medium">
                            {intl.formatMessage({
                              id: 'project.dashboard.handover.loanAlerts.dueDate',
                            })}
                          </th>
                          <th className="px-2.5 py-2 text-right font-medium">
                            {intl.formatMessage({
                              id: 'project.dashboard.handover.loanAlerts.status',
                            })}
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {summary.overdueAndUpcomingLoans.map((loan) => (
                          <tr
                            key={loan.handoverId}
                            className="transition-colors hover:bg-muted/30"
                          >
                            <td className="px-2.5 py-2">
                              <Link
                                to={buildPath(ROUTES.PROJECT.HANDOVER_DETAIL, {
                                  id: loan.handoverId,
                                })}
                                className="font-medium text-primary hover:underline"
                              >
                                {loan.handoverCode}
                              </Link>
                            </td>
                            <td className="max-w-[11rem] px-2.5 py-2">
                              <span
                                className="block truncate text-foreground"
                                title={loan.borrowerName}
                              >
                                {loan.borrowerName}
                              </span>
                            </td>
                            <td className="px-2.5 py-2 text-right tabular-nums">
                              {intl.formatNumber(loan.activeLoanedItemCount)}
                            </td>
                            <td className="px-2.5 py-2 text-right tabular-nums text-muted-foreground">
                              {loan.dueDate
                                ? formatDate(
                                    new Date(loan.dueDate + 'T00:00:00'),
                                  )
                                : '—'}
                            </td>
                            <td className="px-2.5 py-2 text-right">
                              <Badge
                                variant={
                                  loan.daysDelta < 0
                                    ? 'destructive'
                                    : loan.daysDelta <= 7
                                      ? 'warning'
                                      : 'secondary'
                                }
                                appearance="light"
                                size="sm"
                              >
                                {loan.daysDelta < 0
                                  ? intl.formatMessage(
                                      {
                                        id: 'project.dashboard.handover.loanAlerts.overdueDays',
                                      },
                                      {
                                        days: intl.formatNumber(
                                          Math.abs(loan.daysDelta),
                                        ),
                                      },
                                    )
                                  : loan.daysDelta === 0
                                    ? intl.formatMessage({
                                        id: 'project.dashboard.handover.loanAlerts.dueToday',
                                      })
                                    : intl.formatMessage(
                                        {
                                          id: 'project.dashboard.handover.loanAlerts.remainingDays',
                                        },
                                        {
                                          days: intl.formatNumber(
                                            loan.daysDelta,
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
          </section>
        </>
      ) : null}
    </div>
  );
}
