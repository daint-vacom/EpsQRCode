import { useQuery } from '@tanstack/react-query';
import { useUser } from '@/providers/user-provider';
import { loadSafetyInspectionReport } from '../api/safety-inspection-report.api';
import type { SafetyInspectionReportFilters } from '../model/safety-inspection-report';

export const safetyInspectionReportKeys = {
  all: ['project', 'reports', 'safety-inspection'] as const,
  list: (userId: string | null, filters: SafetyInspectionReportFilters) =>
    [...safetyInspectionReportKeys.all, userId, filters] as const,
};

export function useSafetyInspectionReportQuery(
  filters: SafetyInspectionReportFilters,
  enabled = true,
) {
  const { userId } = useUser();
  return useQuery({
    queryKey: safetyInspectionReportKeys.list(userId, filters),
    queryFn: ({ signal }) => loadSafetyInspectionReport(filters, signal),
    enabled,
    retry: 0,
  });
}
