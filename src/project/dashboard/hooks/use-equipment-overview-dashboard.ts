import { useQuery } from '@tanstack/react-query';
import { useUser } from '@/providers/user-provider';
import { loadEquipmentOverviewDashboard } from '../api/equipment-overview-dashboard.api';

export const equipmentOverviewDashboardKeys = {
  all: ['project', 'equipment-overview-dashboard'] as const,
  summary: (userId: string | null, year?: number) =>
    [
      ...equipmentOverviewDashboardKeys.all,
      'summary',
      userId,
      year ?? 'current',
    ] as const,
};

export function useEquipmentOverviewDashboardQuery(
  year?: number,
  enabled = true,
) {
  const { userId } = useUser();

  return useQuery({
    queryKey: equipmentOverviewDashboardKeys.summary(userId, year),
    queryFn: ({ signal }) => loadEquipmentOverviewDashboard(year, signal),
    enabled,
    retry: 0,
  });
}
