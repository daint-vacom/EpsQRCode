import { useQuery } from '@tanstack/react-query';
import { useUser } from '@/providers/user-provider';
import { loadHandoverDashboardSummary } from '../api/handover-dashboard.api';
import type { HandoverDashboardFilters } from '../model/handover-dashboard';

export const handoverDashboardKeys = {
  all: ['project', 'handover-dashboard'] as const,
  summary: (userId: string | null, filters: HandoverDashboardFilters) =>
    [
      ...handoverDashboardKeys.all,
      'summary',
      userId,
      filters.startDate,
      filters.endDate,
      filters.partyId ?? null,
    ] as const,
};

export function useHandoverDashboardSummaryQuery(
  filters: HandoverDashboardFilters,
  enabled = true,
) {
  const { userId } = useUser();

  return useQuery({
    queryKey: handoverDashboardKeys.summary(userId, filters),
    queryFn: ({ signal }) => loadHandoverDashboardSummary(filters, signal),
    enabled,
    retry: 0,
  });
}
