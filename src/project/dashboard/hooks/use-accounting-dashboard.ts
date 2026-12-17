import { useQuery } from '@tanstack/react-query';
import { useUser } from '@/providers/user-provider';
import { loadAccountingDashboardSummary } from '../api/accounting-dashboard.api';
import type { AccountingDashboardFilters } from '../model/accounting-dashboard';

export const accountingDashboardKeys = {
  all: ['project', 'accounting-dashboard'] as const,
  summary: (userId: string | null, filters: AccountingDashboardFilters) =>
    [
      ...accountingDashboardKeys.all,
      'summary',
      userId,
      filters.startDate,
      filters.endDate,
      filters.assetType ?? null,
      filters.capitalSourceId ?? null,
      filters.epsDepartmentId ?? null,
    ] as const,
};

export function useAccountingDashboardSummaryQuery(
  filters: AccountingDashboardFilters,
  enabled = true,
) {
  const { userId } = useUser();

  return useQuery({
    queryKey: accountingDashboardKeys.summary(userId, filters),
    queryFn: ({ signal }) => loadAccountingDashboardSummary(filters, signal),
    enabled,
    retry: 0,
  });
}
