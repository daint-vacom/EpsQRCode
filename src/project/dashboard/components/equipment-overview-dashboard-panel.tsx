import { useMemo, useState } from 'react';
import { buildPath, ROUTES } from '@/constants/routes';
import { EquipmentGrowthChart } from '@/project/dashboard/charts/equipment-growth.chart.generated';
import { EquipmentOrganizationChart } from '@/project/dashboard/charts/equipment-organization.chart.generated';
import { useEquipmentOverviewDashboardQuery } from '@/project/dashboard/hooks/use-equipment-overview-dashboard';
import { getCurrentVietnamYear } from '@/project/dashboard/model/dashboard-period-url';
import {
  MOCK_DAMAGED_EQUIPMENT_ROWS,
  MOCK_DAMAGED_STATUS_PRIORITY,
  type EquipmentOverviewOrganizationItem,
  type EquipmentUrgentInspectionStatus,
  type MockDamagedRepairStatus,
} from '@/project/dashboard/model/equipment-overview-dashboard';
import {
  AlertTriangle,
  ArrowUpRight,
  BarChart3,
  Boxes,
  CheckCircle2,
  ClipboardCheck,
  Info,
  TableProperties,
  Warehouse,
  Wrench,
} from 'lucide-react';
import { useIntl } from 'react-intl';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { formatDate } from '@/lib/date';
import { getApiErrorMessage } from '@/lib/errors';
import { mergeSearchParams } from '@/lib/search-params';
import { cn } from '@/lib/utils';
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
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

const OVERVIEW_YEAR_PARAM = 'overviewYear';

type GrowthMode = 'year' | 'month';
type OrgDisplayMode = 'chart' | 'table';
type DamagedSortKey =
  'status_priority' | 'status_alpha' | 'reported_desc' | 'owner';

const DAMAGED_STATUS_ORDER: MockDamagedRepairStatus[] = [
  'pending_intake',
  'waiting_repair',
  'in_repair',
  'pending_disposal',
  'completed',
];

function parseOverviewYear(raw: string | null, fallback: number): number {
  if (!raw) return fallback;
  const parsed = Number(raw);
  return Number.isInteger(parsed) && parsed >= 2000 && parsed <= fallback + 1
    ? parsed
    : fallback;
}

function getUrgentBadgeVariant(
  status: EquipmentUrgentInspectionStatus,
): 'destructive' | 'warning' | 'info' | 'secondary' {
  switch (status) {
    case 'overdue':
      return 'destructive';
    case 'due_today':
      return 'warning';
    case 'in_progress':
      return 'info';
    default:
      return 'secondary';
  }
}

function getMockRepairBadgeVariant(
  status: MockDamagedRepairStatus,
): 'destructive' | 'warning' | 'info' | 'secondary' | 'success' {
  switch (status) {
    case 'pending_intake':
      return 'destructive';
    case 'waiting_repair':
      return 'warning';
    case 'in_repair':
      return 'info';
    case 'pending_disposal':
      return 'secondary';
    case 'completed':
      return 'success';
  }
}

export function EquipmentOverviewDashboardPanel({
  enabled = true,
}: {
  enabled?: boolean;
}) {
  const intl = useIntl();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const currentYear = useMemo(() => getCurrentVietnamYear(), []);
  const selectedYear = parseOverviewYear(
    searchParams.get(OVERVIEW_YEAR_PARAM),
    currentYear,
  );
  const [growthMode, setGrowthMode] = useState<GrowthMode>('year');
  const [orgMode, setOrgMode] = useState<OrgDisplayMode>('chart');
  const [damagedStatusFilter, setDamagedStatusFilter] = useState<
    MockDamagedRepairStatus | 'all'
  >('all');
  const [damagedSort, setDamagedSort] =
    useState<DamagedSortKey>('status_priority');

  const query = useEquipmentOverviewDashboardQuery(selectedYear, enabled);
  const data = query.data;

  const yearOptions = useMemo(() => {
    const years = new Set<number>(
      data?.availableYears?.length ? data.availableYears : [currentYear],
    );
    years.add(selectedYear);
    return Array.from(years).sort((a, b) => b - a);
  }, [currentYear, data?.availableYears, selectedYear]);

  const handleYearChange = (value: string) => {
    setSearchParams(
      (current) =>
        mergeSearchParams(current, {
          [OVERVIEW_YEAR_PARAM]: value,
        }),
      { replace: true },
    );
  };

  const navigateToOrg = (org: EquipmentOverviewOrganizationItem) => {
    if (org.orgKind === 'warehouse') {
      navigate(ROUTES.PROJECT.WAREHOUSE_STOCK);
      return;
    }
    if (org.orgKind === 'external') {
      navigate(`${ROUTES.PROJECT.MATERIALS}?ownerType=external`);
      return;
    }
    if (org.orgKind === 'eps_department' && org.departmentId) {
      navigate(
        `${ROUTES.PROJECT.MATERIALS}?ownerType=department&ownerDepartmentId=${encodeURIComponent(org.departmentId)}`,
      );
      return;
    }
    navigate(ROUTES.PROJECT.MATERIALS);
  };

  const damagedStatusLabels = useMemo<Record<MockDamagedRepairStatus, string>>(
    () => ({
      pending_intake: intl.formatMessage({
        id: 'project.dashboard.overview.damaged.status.pending_intake',
      }),
      waiting_repair: intl.formatMessage({
        id: 'project.dashboard.overview.damaged.status.waiting_repair',
      }),
      in_repair: intl.formatMessage({
        id: 'project.dashboard.overview.damaged.status.in_repair',
      }),
      pending_disposal: intl.formatMessage({
        id: 'project.dashboard.overview.damaged.status.pending_disposal',
      }),
      completed: intl.formatMessage({
        id: 'project.dashboard.overview.damaged.status.completed',
      }),
    }),
    [intl],
  );

  const mockStatusCounts = useMemo(() => {
    const counts: Record<MockDamagedRepairStatus, number> = {
      pending_intake: 0,
      waiting_repair: 0,
      in_repair: 0,
      pending_disposal: 0,
      completed: 0,
    };
    for (const row of MOCK_DAMAGED_EQUIPMENT_ROWS) {
      counts[row.repairStatus] += 1;
    }
    return counts;
  }, []);

  const filteredAndSortedDamagedRows = useMemo(() => {
    const filtered =
      damagedStatusFilter === 'all'
        ? MOCK_DAMAGED_EQUIPMENT_ROWS
        : MOCK_DAMAGED_EQUIPMENT_ROWS.filter(
            (row) => row.repairStatus === damagedStatusFilter,
          );

    return [...filtered].sort((a, b) => {
      switch (damagedSort) {
        case 'status_priority': {
          const rankDiff =
            MOCK_DAMAGED_STATUS_PRIORITY[a.repairStatus] -
            MOCK_DAMAGED_STATUS_PRIORITY[b.repairStatus];
          if (rankDiff !== 0) return rankDiff;
          return b.reportedDate.localeCompare(a.reportedDate);
        }
        case 'status_alpha': {
          const labelDiff = damagedStatusLabels[a.repairStatus].localeCompare(
            damagedStatusLabels[b.repairStatus],
            'vi',
          );
          if (labelDiff !== 0) return labelDiff;
          return a.materialCode.localeCompare(b.materialCode, 'vi');
        }
        case 'reported_desc': {
          const dateDiff = b.reportedDate.localeCompare(a.reportedDate);
          if (dateDiff !== 0) return dateDiff;
          return a.materialCode.localeCompare(b.materialCode, 'vi');
        }
        case 'owner': {
          const ownerDiff = a.ownerLabel.localeCompare(b.ownerLabel, 'vi');
          if (ownerDiff !== 0) return ownerDiff;
          return (
            MOCK_DAMAGED_STATUS_PRIORITY[a.repairStatus] -
            MOCK_DAMAGED_STATUS_PRIORITY[b.repairStatus]
          );
        }
      }
    });
  }, [damagedSort, damagedStatusFilter, damagedStatusLabels]);

  const growthPoints =
    growthMode === 'year'
      ? (data?.yearlyGrowth ?? [])
      : (data?.monthlyGrowth ?? []);

  return (
    <div className="space-y-admin-page-section">
      {/* Compact filter bar */}
      <Card>
        <CardContent className="flex flex-wrap items-center justify-between gap-3 py-3">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2">
              <Label
                htmlFor="equipment-overview-year"
                className="shrink-0 text-sm text-muted-foreground"
              >
                {intl.formatMessage({
                  id: 'project.dashboard.overview.filters.year',
                })}
              </Label>
              <Select
                value={String(selectedYear)}
                onValueChange={handleYearChange}
              >
                <SelectTrigger id="equipment-overview-year" className="w-28">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {yearOptions.map((year) => (
                    <SelectItem key={year} value={String(year)}>
                      {year}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <Info className="size-3.5 shrink-0" aria-hidden="true" />
            {intl.formatMessage({
              id: 'project.dashboard.overview.filters.hint',
            })}
          </p>
        </CardContent>
      </Card>

      {query.isPending ? (
        <div
          className="space-y-admin-page-section"
          aria-label={intl.formatMessage({ id: 'common.state.loading' })}
        >
          <AdminMetricStripSkeleton
            label={intl.formatMessage({ id: 'common.state.loading' })}
          />
          <div className="grid gap-admin-page-section xl:grid-cols-12">
            <Skeleton className="h-96 min-w-0 rounded-[var(--radius-admin-card)] xl:col-span-6" />
            <Skeleton className="h-96 min-w-0 rounded-[var(--radius-admin-card)] xl:col-span-6" />
          </div>
          <div className="grid gap-admin-page-section xl:grid-cols-12">
            <Skeleton className="h-80 min-w-0 rounded-[var(--radius-admin-card)] xl:col-span-7" />
            <Skeleton className="h-80 min-w-0 rounded-[var(--radius-admin-card)] xl:col-span-5" />
          </div>
          <Skeleton className="h-72 min-w-0 rounded-[var(--radius-admin-card)]" />
        </div>
      ) : query.isError ? (
        <ErrorState
          title={intl.formatMessage({
            id: 'project.dashboard.overview.errors.loadTitle',
          })}
          description={getApiErrorMessage(query.error)}
          onRetry={() => {
            void query.refetch();
          }}
        />
      ) : data ? (
        <>
          {/* KPI Strip */}
          <AdminMetricStrip
            label={intl.formatMessage({
              id: 'project.dashboard.views.overview',
            })}
            items={[
              {
                key: 'total-company',
                label: intl.formatMessage({
                  id: 'project.dashboard.overview.kpis.totalCompany',
                }),
                value: intl.formatNumber(data.totals.totalCount),
                icon: <Boxes className="size-4 text-primary" />,
                detail:
                  data.totals.otherCount > 0
                    ? intl.formatMessage(
                        {
                          id: 'project.dashboard.overview.kpis.totalCompanyMetaWithOther',
                        },
                        {
                          eps: intl.formatNumber(data.totals.epsCount),
                          warehouse: intl.formatNumber(
                            data.totals.warehouseCount,
                          ),
                          external: intl.formatNumber(
                            data.totals.externalCount,
                          ),
                          other: intl.formatNumber(data.totals.otherCount),
                        },
                      )
                    : intl.formatMessage(
                        {
                          id: 'project.dashboard.overview.kpis.totalCompanyMeta',
                        },
                        {
                          eps: intl.formatNumber(data.totals.epsCount),
                          warehouse: intl.formatNumber(
                            data.totals.warehouseCount,
                          ),
                          external: intl.formatNumber(
                            data.totals.externalCount,
                          ),
                        },
                      ),
                onClick: () => navigate(ROUTES.PROJECT.MATERIALS),
              },
              {
                key: 'due-inspection',
                label: (
                  <span className="inline-flex flex-wrap items-center gap-1.5">
                    <span>
                      {intl.formatMessage({
                        id: 'project.dashboard.overview.kpis.dueInspection',
                      })}
                    </span>
                    <span className="text-[11px] font-normal text-muted-foreground">
                      (
                      {intl.formatMessage({
                        id: 'project.dashboard.overview.kpis.dueInspectionNote',
                      })}
                      )
                    </span>
                  </span>
                ),
                value: intl.formatNumber(data.inspectionSummary.dueTotalCount),
                icon: (
                  <ClipboardCheck
                    className={cn(
                      'size-4',
                      data.inspectionSummary.overdueCount > 0
                        ? 'text-destructive'
                        : 'text-amber-600',
                    )}
                  />
                ),
                detail: intl.formatMessage(
                  {
                    id: 'project.dashboard.overview.kpis.dueInspectionMeta',
                  },
                  {
                    overdue: intl.formatNumber(
                      data.inspectionSummary.overdueCount,
                    ),
                    dueToday: intl.formatNumber(
                      data.inspectionSummary.dueTodayCount,
                    ),
                    upcoming: intl.formatNumber(
                      data.inspectionSummary.upcoming30dCount,
                    ),
                  },
                ),
                onClick: () =>
                  navigate(
                    `${ROUTES.PROJECT.MATERIALS_REQUIRING_INSPECTION}?status=due`,
                  ),
              },
              {
                key: 'warehouse',
                label: intl.formatMessage({
                  id: 'project.dashboard.overview.kpis.warehouse',
                }),
                value: intl.formatNumber(data.warehouseSummary.totalCount),
                icon: <Warehouse className="size-4 text-amber-600" />,
                detail: intl.formatMessage(
                  {
                    id: 'project.dashboard.overview.kpis.warehouseMeta',
                  },
                  {
                    available: intl.formatNumber(
                      data.warehouseSummary.availableCount,
                    ),
                    loaned: intl.formatNumber(
                      data.warehouseSummary.loanedCount,
                    ),
                    warehouses: intl.formatNumber(
                      data.warehouseSummary.warehouses.length,
                    ),
                  },
                ),
                onClick: () => navigate(ROUTES.PROJECT.WAREHOUSE_STOCK),
              },
              {
                key: 'damaged',
                label: intl.formatMessage({
                  id: 'project.dashboard.overview.kpis.damaged',
                }),
                value: intl.formatNumber(data.damagedSummary.totalCount),
                icon: (
                  <AlertTriangle
                    className={cn(
                      'size-4',
                      data.damagedSummary.totalCount > 0
                        ? 'text-destructive'
                        : 'text-muted-foreground',
                    )}
                  />
                ),
                detail: intl.formatMessage(
                  {
                    id: 'project.dashboard.overview.kpis.damagedMeta',
                  },
                  {
                    eps: intl.formatNumber(data.damagedSummary.epsCount),
                    warehouse: intl.formatNumber(
                      data.damagedSummary.warehouseCount,
                    ),
                    external: intl.formatNumber(
                      data.damagedSummary.externalCount,
                    ),
                  },
                ),
                onClick: () =>
                  navigate(`${ROUTES.PROJECT.MATERIALS}?condition=damaged`),
              },
            ]}
          />

          {/* Row 1: Growth by year + Equipment by managing unit */}
          <div className="grid gap-admin-page-section xl:grid-cols-12">
            <Card className="min-w-0 overflow-hidden xl:col-span-6">
              <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
                <CardHeading>
                  <CardTitle className="flex items-center gap-2">
                    <BarChart3
                      className="size-4 text-primary"
                      aria-hidden="true"
                    />
                    {intl.formatMessage({
                      id: 'project.dashboard.overview.charts.growth.title',
                    })}
                  </CardTitle>
                </CardHeading>
                <Tabs
                  value={growthMode}
                  onValueChange={(value) => setGrowthMode(value as GrowthMode)}
                >
                  <TabsList variant="button" size="xs">
                    <TabsTrigger value="year">
                      {intl.formatMessage({
                        id: 'project.dashboard.overview.charts.growth.byYear',
                      })}
                    </TabsTrigger>
                    <TabsTrigger value="month">
                      {intl.formatMessage(
                        {
                          id: 'project.dashboard.overview.charts.growth.byMonth',
                        },
                        { year: selectedYear },
                      )}
                    </TabsTrigger>
                  </TabsList>
                </Tabs>
              </CardHeader>
              <CardContent className="min-w-0 pt-2">
                {growthPoints.length === 0 ? (
                  <EmptyState
                    icon={BarChart3}
                    title={intl.formatMessage(
                      {
                        id:
                          growthMode === 'year'
                            ? 'project.dashboard.overview.charts.growth.empty'
                            : 'project.dashboard.overview.charts.growth.emptyMonth',
                      },
                      { year: selectedYear },
                    )}
                    className="min-h-64"
                  />
                ) : (
                  <EquipmentGrowthChart
                    data={growthPoints}
                    totalLabel={intl.formatMessage({
                      id: 'project.dashboard.overview.charts.growth.totalTooltip',
                    })}
                    newInPeriodLabel={intl.formatMessage({
                      id: 'project.dashboard.overview.charts.growth.newInPeriodTooltip',
                    })}
                  />
                )}
              </CardContent>
            </Card>

            <Card className="min-w-0 overflow-hidden xl:col-span-6">
              <Tabs
                value={orgMode}
                onValueChange={(value) => setOrgMode(value as OrgDisplayMode)}
                className="flex h-full flex-col"
              >
                <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
                  <CardHeading>
                    <CardTitle>
                      {intl.formatMessage({
                        id: 'project.dashboard.overview.charts.org.title',
                      })}
                    </CardTitle>
                    <p className="text-xs text-muted-foreground">
                      {intl.formatMessage({
                        id: 'project.dashboard.overview.charts.org.subtitle',
                      })}
                    </p>
                  </CardHeading>
                  <TabsList variant="button" size="xs">
                    <TabsTrigger value="chart">
                      <BarChart3 className="size-3.5" aria-hidden="true" />
                      {intl.formatMessage({
                        id: 'project.dashboard.overview.charts.org.chartTab',
                      })}
                    </TabsTrigger>
                    <TabsTrigger value="table">
                      <TableProperties
                        className="size-3.5"
                        aria-hidden="true"
                      />
                      {intl.formatMessage({
                        id: 'project.dashboard.overview.charts.org.tableTab',
                      })}
                    </TabsTrigger>
                  </TabsList>
                </CardHeader>
                <CardContent className="min-w-0 flex-1 pt-2">
                  {data.organizationBreakdown.length === 0 ? (
                    <EmptyState
                      icon={Boxes}
                      title={intl.formatMessage({
                        id: 'project.dashboard.overview.charts.org.empty',
                      })}
                      className="min-h-64"
                    />
                  ) : (
                    <>
                      <TabsContent value="chart" className="mt-0">
                        <div className="max-h-[340px] overflow-y-auto pr-1">
                          <EquipmentOrganizationChart
                            data={data.organizationBreakdown}
                            onItemClick={navigateToOrg}
                          />
                        </div>
                      </TabsContent>
                      <TabsContent value="table" className="mt-0">
                        <div className="max-h-[340px] overflow-auto">
                          <table className="w-full min-w-[460px] text-sm">
                            <thead className="sticky top-0 bg-card text-xs text-muted-foreground">
                              <tr className="border-b">
                                <th className="py-2 pr-3 text-left font-medium">
                                  {intl.formatMessage({
                                    id: 'project.dashboard.overview.orgTable.unit',
                                  })}
                                </th>
                                <th className="px-2 py-2 text-right font-medium">
                                  {intl.formatMessage({
                                    id: 'project.dashboard.overview.orgTable.total',
                                  })}
                                </th>
                                <th className="px-2 py-2 text-right font-medium">
                                  {intl.formatMessage({
                                    id: 'project.dashboard.overview.orgTable.good',
                                  })}
                                </th>
                                <th className="px-2 py-2 text-right font-medium">
                                  {intl.formatMessage({
                                    id: 'project.dashboard.overview.orgTable.loaned',
                                  })}
                                </th>
                                <th className="px-2 py-2 text-right font-medium">
                                  {intl.formatMessage({
                                    id: 'project.dashboard.overview.orgTable.damaged',
                                  })}
                                </th>
                                <th className="py-2 pl-2 text-right font-medium">
                                  {intl.formatMessage({
                                    id: 'project.dashboard.overview.orgTable.dueInspection',
                                  })}
                                </th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-border/60">
                              {data.organizationBreakdown.map((org) => (
                                <tr
                                  key={org.orgKey}
                                  className="cursor-pointer transition-colors hover:bg-muted/40"
                                  onClick={() => navigateToOrg(org)}
                                >
                                  <td className="py-2 pr-3">
                                    <div className="flex items-center gap-2">
                                      <span
                                        className="size-2 shrink-0 rounded-[2px]"
                                        style={{
                                          backgroundColor:
                                            org.orgKind === 'warehouse'
                                              ? 'var(--admin-amber-primary, #fe9a00)'
                                              : org.orgKind === 'external'
                                                ? 'var(--admin-neutral-400, #a3a4b0)'
                                                : org.orgKind === 'other'
                                                  ? 'var(--admin-neutral-300, #c2c3ca)'
                                                  : 'var(--admin-primary, #1677ff)',
                                        }}
                                      />
                                      <span className="font-medium text-foreground">
                                        {org.name}
                                      </span>
                                    </div>
                                  </td>
                                  <td className="px-2 py-2 text-right font-semibold tabular-nums">
                                    {intl.formatNumber(org.totalCount)}
                                  </td>
                                  <td className="px-2 py-2 text-right tabular-nums text-muted-foreground">
                                    {intl.formatNumber(org.goodCount)}
                                  </td>
                                  <td className="px-2 py-2 text-right tabular-nums text-muted-foreground">
                                    {intl.formatNumber(org.loanedCount)}
                                  </td>
                                  <td className="px-2 py-2 text-right tabular-nums">
                                    {org.damagedCount > 0 ? (
                                      <span className="font-medium text-destructive">
                                        {intl.formatNumber(org.damagedCount)}
                                      </span>
                                    ) : (
                                      <span className="text-muted-foreground">
                                        0
                                      </span>
                                    )}
                                  </td>
                                  <td className="py-2 pl-2 text-right tabular-nums">
                                    {org.orgKind === 'warehouse' ? (
                                      <span className="text-muted-foreground">
                                        —
                                      </span>
                                    ) : org.dueInspectionCount > 0 ? (
                                      <span className="font-medium text-amber-600">
                                        {intl.formatNumber(
                                          org.dueInspectionCount,
                                        )}
                                      </span>
                                    ) : (
                                      <span className="text-muted-foreground">
                                        0
                                      </span>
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
              </Tabs>
            </Card>
          </div>

          {/* Row 2: Due inspections (excluding warehouse) + Warehouse stock */}
          <div className="grid gap-admin-page-section xl:grid-cols-12">
            <Card className="min-w-0 overflow-hidden xl:col-span-7">
              <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
                <CardHeading>
                  <div className="flex flex-wrap items-center gap-2">
                    <CardTitle className="flex items-center gap-2">
                      <ClipboardCheck
                        className="size-4 text-primary"
                        aria-hidden="true"
                      />
                      {intl.formatMessage({
                        id: 'project.dashboard.overview.inspection.title',
                      })}
                    </CardTitle>
                    <Badge variant="outline" size="sm">
                      {intl.formatMessage({
                        id: 'project.dashboard.overview.inspection.excludedBadge',
                      })}
                    </Badge>
                  </div>
                </CardHeading>
                <Button
                  type="button"
                  variant="ghost"
                  mode="link"
                  size="sm"
                  onClick={() =>
                    navigate(ROUTES.PROJECT.MATERIALS_REQUIRING_INSPECTION)
                  }
                >
                  {intl.formatMessage({
                    id: 'project.dashboard.overview.inspection.viewQueue',
                  })}
                  <ArrowUpRight aria-hidden="true" />
                </Button>
              </CardHeader>
              <CardContent className="space-y-4 pt-2">
                <div className="grid gap-2.5 sm:grid-cols-3">
                  <button
                    type="button"
                    onClick={() =>
                      navigate(
                        `${ROUTES.PROJECT.MATERIALS_REQUIRING_INSPECTION}?status=due`,
                      )
                    }
                    className="cursor-pointer rounded-[var(--radius-admin-card)] border border-destructive/25 bg-destructive/5 px-3 py-2.5 text-left transition-colors hover:bg-destructive/10"
                  >
                    <div className="text-xs text-muted-foreground">
                      {intl.formatMessage({
                        id: 'project.dashboard.overview.inspection.buckets.due',
                      })}
                    </div>
                    <div className="mt-0.5 text-xl font-semibold text-destructive tabular-nums">
                      {intl.formatNumber(data.inspectionSummary.dueTotalCount)}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {intl.formatMessage(
                        {
                          id: 'project.dashboard.overview.inspection.buckets.dueDetail',
                        },
                        {
                          overdue: intl.formatNumber(
                            data.inspectionSummary.overdueCount,
                          ),
                          dueToday: intl.formatNumber(
                            data.inspectionSummary.dueTodayCount,
                          ),
                        },
                      )}
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      navigate(
                        `${ROUTES.PROJECT.MATERIALS_REQUIRING_INSPECTION}?status=upcoming`,
                      )
                    }
                    className="cursor-pointer rounded-[var(--radius-admin-card)] border border-amber-500/25 bg-amber-500/5 px-3 py-2.5 text-left transition-colors hover:bg-amber-500/10"
                  >
                    <div className="text-xs text-muted-foreground">
                      {intl.formatMessage({
                        id: 'project.dashboard.overview.inspection.buckets.upcoming',
                      })}
                    </div>
                    <div className="mt-0.5 text-xl font-semibold text-amber-700 tabular-nums dark:text-amber-400">
                      {intl.formatNumber(
                        data.inspectionSummary.upcoming30dCount,
                      )}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {intl.formatMessage({
                        id: 'project.dashboard.overview.inspection.buckets.upcomingDetail',
                      })}
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      navigate(
                        `${ROUTES.PROJECT.MATERIALS_REQUIRING_INSPECTION}?status=in_progress`,
                      )
                    }
                    className="cursor-pointer rounded-[var(--radius-admin-card)] border border-border bg-muted/30 px-3 py-2.5 text-left transition-colors hover:bg-muted/60"
                  >
                    <div className="text-xs text-muted-foreground">
                      {intl.formatMessage({
                        id: 'project.dashboard.overview.inspection.buckets.inProgress',
                      })}
                    </div>
                    <div className="mt-0.5 text-xl font-semibold text-primary tabular-nums">
                      {intl.formatNumber(
                        data.inspectionSummary.inProgressCount,
                      )}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {intl.formatMessage({
                        id: 'project.dashboard.overview.inspection.buckets.inProgressDetail',
                      })}
                    </div>
                  </button>
                </div>

                {data.urgentInspections.length === 0 ? (
                  <EmptyState
                    icon={CheckCircle2}
                    title={intl.formatMessage({
                      id: 'project.dashboard.overview.inspection.empty',
                    })}
                    className="min-h-40"
                  />
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[540px] text-sm">
                      <thead className="border-b text-xs text-muted-foreground">
                        <tr>
                          <th className="py-2 pr-3 text-left font-medium">
                            {intl.formatMessage({
                              id: 'project.dashboard.overview.inspection.table.material',
                            })}
                          </th>
                          <th className="px-2 py-2 text-left font-medium">
                            {intl.formatMessage({
                              id: 'project.dashboard.overview.inspection.table.owner',
                            })}
                          </th>
                          <th className="px-2 py-2 text-left font-medium">
                            {intl.formatMessage({
                              id: 'project.dashboard.overview.inspection.table.type',
                            })}
                          </th>
                          <th className="px-2 py-2 text-left font-medium">
                            {intl.formatMessage({
                              id: 'project.dashboard.overview.inspection.table.dueDate',
                            })}
                          </th>
                          <th className="py-2 pl-2 text-right font-medium">
                            {intl.formatMessage({
                              id: 'project.dashboard.overview.inspection.table.status',
                            })}
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border/60">
                        {data.urgentInspections.map((item) => (
                          <tr
                            key={`${item.materialId}-${item.inspectionTypeId}`}
                            className="hover:bg-muted/30"
                          >
                            <td className="py-2 pr-3">
                              <Link
                                to={buildPath(ROUTES.PROJECT.MATERIAL_DETAIL, {
                                  id: item.materialId,
                                })}
                                className="block hover:underline"
                              >
                                <div className="font-medium text-foreground">
                                  {item.materialCode}
                                </div>
                                <div className="max-w-56 truncate text-xs text-muted-foreground">
                                  {item.materialName}
                                </div>
                              </Link>
                            </td>
                            <td className="px-2 py-2 text-xs text-muted-foreground">
                              {item.ownerLabel}
                            </td>
                            <td className="px-2 py-2 text-xs">
                              {item.inspectionTypeName}
                            </td>
                            <td className="px-2 py-2 text-xs tabular-nums">
                              {formatDate(item.dueDate)}
                            </td>
                            <td className="py-2 pl-2 text-right">
                              <Badge
                                variant={getUrgentBadgeVariant(item.status)}
                                appearance="light"
                                size="sm"
                              >
                                {item.status === 'overdue'
                                  ? intl.formatMessage(
                                      {
                                        id: 'project.dashboard.overview.inspection.status.overdue',
                                      },
                                      { days: Math.abs(item.daysDelta) },
                                    )
                                  : item.status === 'due_today'
                                    ? intl.formatMessage({
                                        id: 'project.dashboard.overview.inspection.status.dueToday',
                                      })
                                    : item.status === 'in_progress'
                                      ? intl.formatMessage({
                                          id: 'project.dashboard.overview.inspection.status.inProgress',
                                        })
                                      : intl.formatMessage(
                                          {
                                            id: 'project.dashboard.overview.inspection.status.upcoming',
                                          },
                                          { days: item.daysDelta },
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

            <Card className="min-w-0 overflow-hidden xl:col-span-5">
              <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
                <CardHeading>
                  <CardTitle className="flex items-center gap-2">
                    <Warehouse
                      className="size-4 text-amber-600"
                      aria-hidden="true"
                    />
                    {intl.formatMessage({
                      id: 'project.dashboard.overview.warehouse.title',
                    })}
                  </CardTitle>
                </CardHeading>
                <Button
                  type="button"
                  variant="ghost"
                  mode="link"
                  size="sm"
                  onClick={() => navigate(ROUTES.PROJECT.WAREHOUSE_STOCK)}
                >
                  {intl.formatMessage({
                    id: 'project.dashboard.overview.warehouse.viewAll',
                  })}
                  <ArrowUpRight aria-hidden="true" />
                </Button>
              </CardHeader>
              <CardContent className="space-y-4 pt-2">
                <div className="grid grid-cols-3 gap-2.5">
                  <div className="rounded-[var(--radius-admin-card)] border border-border px-3 py-2">
                    <div className="text-xs text-muted-foreground">
                      {intl.formatMessage({
                        id: 'project.dashboard.overview.warehouse.available',
                      })}
                    </div>
                    <div className="mt-0.5 text-lg font-semibold tabular-nums">
                      {intl.formatNumber(data.warehouseSummary.availableCount)}
                    </div>
                  </div>
                  <div className="rounded-[var(--radius-admin-card)] border border-border px-3 py-2">
                    <div className="text-xs text-muted-foreground">
                      {intl.formatMessage({
                        id: 'project.dashboard.overview.warehouse.loaned',
                      })}
                    </div>
                    <div className="mt-0.5 text-lg font-semibold tabular-nums">
                      {intl.formatNumber(data.warehouseSummary.loanedCount)}
                    </div>
                  </div>
                  <div className="rounded-[var(--radius-admin-card)] border border-border px-3 py-2">
                    <div className="text-xs text-muted-foreground">
                      {intl.formatMessage({
                        id: 'project.dashboard.overview.warehouse.damaged',
                      })}
                    </div>
                    <div
                      className={cn(
                        'mt-0.5 text-lg font-semibold tabular-nums',
                        data.warehouseSummary.damagedCount > 0 &&
                          'text-destructive',
                      )}
                    >
                      {intl.formatNumber(data.warehouseSummary.damagedCount)}
                    </div>
                  </div>
                </div>

                <p className="rounded-[var(--radius-admin-card)] border border-border/70 bg-muted/35 px-3 py-2 text-xs text-muted-foreground">
                  {intl.formatMessage({
                    id: 'project.dashboard.overview.warehouse.note',
                  })}
                </p>

                {data.warehouseSummary.warehouses.length === 0 ? (
                  <EmptyState
                    icon={Warehouse}
                    title={intl.formatMessage({
                      id: 'project.dashboard.overview.warehouse.empty',
                    })}
                    className="min-h-36"
                  />
                ) : (
                  <div className="max-h-56 overflow-y-auto">
                    <table className="w-full text-sm">
                      <thead className="sticky top-0 border-b bg-card text-xs text-muted-foreground">
                        <tr>
                          <th className="py-2 pr-3 text-left font-medium">
                            {intl.formatMessage({
                              id: 'project.dashboard.overview.warehouse.table.warehouse',
                            })}
                          </th>
                          <th className="px-2 py-2 text-right font-medium">
                            {intl.formatMessage({
                              id: 'project.dashboard.overview.warehouse.table.total',
                            })}
                          </th>
                          <th className="px-2 py-2 text-right font-medium">
                            {intl.formatMessage({
                              id: 'project.dashboard.overview.warehouse.table.available',
                            })}
                          </th>
                          <th className="py-2 pl-2 text-right font-medium">
                            {intl.formatMessage({
                              id: 'project.dashboard.overview.warehouse.table.damaged',
                            })}
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border/60">
                        {data.warehouseSummary.warehouses.map((wh) => (
                          <tr
                            key={wh.warehouseId}
                            className="cursor-pointer transition-colors hover:bg-muted/40"
                            onClick={() =>
                              navigate(ROUTES.PROJECT.WAREHOUSE_STOCK)
                            }
                          >
                            <td className="py-2 pr-3">
                              <div className="font-medium">
                                {wh.warehouseName}
                              </div>
                              <div className="text-xs text-muted-foreground">
                                {wh.warehouseCode}
                              </div>
                            </td>
                            <td className="px-2 py-2 text-right font-semibold tabular-nums">
                              {intl.formatNumber(wh.totalCount)}
                            </td>
                            <td className="px-2 py-2 text-right tabular-nums text-muted-foreground">
                              {intl.formatNumber(wh.availableCount)}
                            </td>
                            <td className="py-2 pl-2 text-right tabular-nums">
                              {wh.damagedCount > 0 ? (
                                <span className="font-medium text-destructive">
                                  {intl.formatNumber(wh.damagedCount)}
                                </span>
                              ) : (
                                <span className="text-muted-foreground">0</span>
                              )}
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

          {/* Row 3: Damaged equipment sorted by repair status (Mock UI pending Repair Slip feature) */}
          <Card className="min-w-0 overflow-hidden">
            <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
              <CardHeading>
                <div className="flex flex-wrap items-center gap-2">
                  <CardTitle className="flex items-center gap-2">
                    <Wrench
                      className="size-4 text-destructive"
                      aria-hidden="true"
                    />
                    {intl.formatMessage({
                      id: 'project.dashboard.overview.damaged.title',
                    })}
                  </CardTitle>
                  <Badge variant="warning" appearance="light" size="sm">
                    {intl.formatMessage({
                      id: 'project.dashboard.overview.damaged.mockBadge',
                    })}
                  </Badge>
                </div>
              </CardHeading>
              <Button
                type="button"
                variant="ghost"
                mode="link"
                size="sm"
                onClick={() =>
                  navigate(`${ROUTES.PROJECT.MATERIALS}?condition=damaged`)
                }
              >
                {intl.formatMessage({
                  id: 'project.dashboard.overview.damaged.viewRealList',
                })}
                <ArrowUpRight aria-hidden="true" />
              </Button>
            </CardHeader>
            <CardContent className="space-y-3 pt-2">
              <div className="flex items-start gap-2 rounded-[var(--radius-admin-card)] border border-amber-500/25 bg-amber-500/5 px-3 py-2 text-xs text-muted-foreground">
                <Info
                  className="mt-0.5 size-3.5 shrink-0 text-amber-600"
                  aria-hidden="true"
                />
                <span>
                  {intl.formatMessage(
                    { id: 'project.dashboard.overview.damaged.mockNote' },
                    {
                      count: intl.formatNumber(data.damagedSummary.totalCount),
                    },
                  )}
                </span>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Button
                    type="button"
                    size="xs"
                    variant={
                      damagedStatusFilter === 'all' ? 'primary' : 'outline'
                    }
                    onClick={() => setDamagedStatusFilter('all')}
                  >
                    {intl.formatMessage({
                      id: 'project.dashboard.overview.damaged.filter.all',
                    })}{' '}
                    ({MOCK_DAMAGED_EQUIPMENT_ROWS.length})
                  </Button>
                  {DAMAGED_STATUS_ORDER.map((status) => (
                    <Button
                      key={status}
                      type="button"
                      size="xs"
                      variant={
                        damagedStatusFilter === status ? 'primary' : 'outline'
                      }
                      onClick={() => setDamagedStatusFilter(status)}
                    >
                      {damagedStatusLabels[status]} ({mockStatusCounts[status]})
                    </Button>
                  ))}
                </div>

                <div className="flex items-center gap-2">
                  <Label
                    htmlFor="damaged-sort-select"
                    className="shrink-0 text-xs text-muted-foreground"
                  >
                    {intl.formatMessage({
                      id: 'project.dashboard.overview.damaged.sortLabel',
                    })}
                  </Label>
                  <Select
                    value={damagedSort}
                    onValueChange={(value) =>
                      setDamagedSort(value as DamagedSortKey)
                    }
                  >
                    <SelectTrigger
                      id="damaged-sort-select"
                      className="h-8 w-52 text-xs"
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="status_priority">
                        {intl.formatMessage({
                          id: 'project.dashboard.overview.damaged.sort.statusPriority',
                        })}
                      </SelectItem>
                      <SelectItem value="status_alpha">
                        {intl.formatMessage({
                          id: 'project.dashboard.overview.damaged.sort.statusAlpha',
                        })}
                      </SelectItem>
                      <SelectItem value="reported_desc">
                        {intl.formatMessage({
                          id: 'project.dashboard.overview.damaged.sort.reportedDesc',
                        })}
                      </SelectItem>
                      <SelectItem value="owner">
                        {intl.formatMessage({
                          id: 'project.dashboard.overview.damaged.sort.owner',
                        })}
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {filteredAndSortedDamagedRows.length === 0 ? (
                <EmptyState
                  icon={Wrench}
                  title={intl.formatMessage({
                    id: 'project.dashboard.overview.damaged.empty',
                  })}
                  className="min-h-32"
                />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[780px] text-sm">
                    <thead className="border-b text-xs text-muted-foreground">
                      <tr>
                        <th className="py-2 pr-3 text-left font-medium">
                          {intl.formatMessage({
                            id: 'project.dashboard.overview.damaged.table.material',
                          })}
                        </th>
                        <th className="px-2 py-2 text-left font-medium">
                          {intl.formatMessage({
                            id: 'project.dashboard.overview.damaged.table.owner',
                          })}
                        </th>
                        <th className="px-2 py-2 text-left font-medium">
                          {intl.formatMessage({
                            id: 'project.dashboard.overview.damaged.table.issue',
                          })}
                        </th>
                        <th className="px-2 py-2 text-left font-medium">
                          {intl.formatMessage({
                            id: 'project.dashboard.overview.damaged.table.reportedDate',
                          })}
                        </th>
                        <th className="px-2 py-2 text-left font-medium">
                          {intl.formatMessage({
                            id: 'project.dashboard.overview.damaged.table.slip',
                          })}
                        </th>
                        <th className="py-2 pl-2 text-right font-medium">
                          {intl.formatMessage({
                            id: 'project.dashboard.overview.damaged.table.status',
                          })}
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/60">
                      {filteredAndSortedDamagedRows.map((row) => (
                        <tr key={row.id} className="hover:bg-muted/30">
                          <td className="py-2.5 pr-3">
                            <div className="font-medium text-foreground">
                              {row.materialCode}
                            </div>
                            <div className="text-xs text-muted-foreground">
                              {row.materialName}
                            </div>
                          </td>
                          <td className="px-2 py-2.5 text-xs">
                            <span className="font-medium">
                              {row.ownerLabel}
                            </span>
                          </td>
                          <td className="max-w-72 px-2 py-2.5 text-xs text-muted-foreground">
                            <div>{row.issueDescription}</div>
                            {row.note ? (
                              <div className="mt-0.5 text-[11px] opacity-80">
                                {row.note}
                              </div>
                            ) : null}
                          </td>
                          <td className="px-2 py-2.5 text-xs tabular-nums">
                            {formatDate(row.reportedDate)}
                          </td>
                          <td className="px-2 py-2.5 text-xs tabular-nums">
                            {row.repairSlipCode ?? (
                              <span className="text-muted-foreground">—</span>
                            )}
                          </td>
                          <td className="py-2.5 pl-2 text-right">
                            <Badge
                              variant={getMockRepairBadgeVariant(
                                row.repairStatus,
                              )}
                              appearance="light"
                              size="sm"
                            >
                              {damagedStatusLabels[row.repairStatus]}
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
        </>
      ) : null}
    </div>
  );
}
