import { useEffect, useState } from 'react';
import { AccountingDashboardPanel } from '@/project/dashboard/components/accounting-dashboard-panel';
import { EquipmentOverviewDashboardPanel } from '@/project/dashboard/components/equipment-overview-dashboard-panel';
import { HandoverDashboardPanel } from '@/project/dashboard/components/handover-dashboard-panel';
import { HANDOVER_PERMISSION_CODES } from '@/project/handover/model/handover-permissions';
import { MATERIAL_PERMISSION_CODES } from '@/project/materials/model/material-permissions';
import { MATERIAL_RECEIPT_PERMISSION_CODES } from '@/project/receipts/model/material-receipt';
import { SafetyInspectionReportPage } from '@/project/reports/pages/safety-inspection-report-page';
import {
  ArrowLeftRight,
  Calculator,
  ClipboardCheck,
  LayoutGrid,
} from 'lucide-react';
import { useIntl } from 'react-intl';
import { useSearchParams } from 'react-router-dom';
import { PROJECT_FEATURE_ICONS } from '@/config/project-feature-icons';
import { mergeSearchParams } from '@/lib/search-params';
import { useUser } from '@/providers/user-provider';
import { useWorkspace } from '@/providers/workspace-provider';
import { AdminMetricStripSkeleton } from '@/components/ui/admin-metric-strip';
import { ErrorState } from '@/components/ui/error-state';
import { PageHeader } from '@/components/ui/page-header';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

type DashboardView = 'overview' | 'handover' | 'accounting' | 'inspection';
const DASHBOARD_VIEW_SEARCH_PARAM = 'dashboardView';

function DashboardLoading({ label }: { label: string }) {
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
    </div>
  );
}

export function ProjectDashboardPage() {
  const intl = useIntl();
  const { hasPermission } = useUser();
  const { isPermissionsPending } = useWorkspace();
  const [searchParams, setSearchParams] = useSearchParams();
  const [headerActionsTarget, setHeaderActionsTarget] =
    useState<HTMLDivElement | null>(null);
  const canViewMaterials = hasPermission(MATERIAL_PERMISSION_CODES.view);
  const canViewReceipts = hasPermission(MATERIAL_RECEIPT_PERMISSION_CODES.view);
  const canViewHandovers = hasPermission(HANDOVER_PERMISSION_CODES.view);
  const canViewAccounting = canViewMaterials || canViewReceipts;
  const canViewInspections = canViewMaterials;
  const viewOptions: { value: DashboardView; label: string }[] = [];

  if (canViewMaterials) {
    viewOptions.push({
      value: 'overview',
      label: intl.formatMessage({ id: 'project.dashboard.views.overview' }),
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
                      option.value === 'overview'
                        ? LayoutGrid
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
          actions={
            <div
              ref={setHeaderActionsTarget}
              className="flex flex-wrap items-center justify-end gap-2"
            />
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
              {option.value === 'overview' ? (
                <EquipmentOverviewDashboardPanel
                  enabled={
                    !isPermissionsPending &&
                    canViewMaterials &&
                    activeView === 'overview'
                  }
                />
              ) : option.value === 'handover' ? (
                <HandoverDashboardPanel
                  enabled={
                    !isPermissionsPending &&
                    canViewHandovers &&
                    activeView === 'handover'
                  }
                />
              ) : option.value === 'accounting' ? (
                <AccountingDashboardPanel
                  enabled={
                    !isPermissionsPending &&
                    canViewAccounting &&
                    activeView === 'accounting'
                  }
                  canViewMaterials={canViewMaterials}
                  canViewReceipts={canViewReceipts}
                />
              ) : (
                <SafetyInspectionReportPage
                  embedded
                  headerActionsTarget={headerActionsTarget}
                />
              )}
            </TabsContent>
          ))
        )}
      </Tabs>
    </div>
  );
}
