import { useQuery } from '@tanstack/react-query';
import { useUser } from '@/providers/user-provider';
import {
  loadSafetyInspectionDashboardExtras,
  loadSafetyInspectionReport,
} from '../api/safety-inspection-report.api';
import type { SafetyInspectionReportFilters } from '../model/safety-inspection-report';

export const safetyInspectionReportKeys = {
  all: ['project', 'reports', 'safety-inspection'] as const,
  list: (userId: string | null, filters: SafetyInspectionReportFilters) =>
    [...safetyInspectionReportKeys.all, userId, filters] as const,
  dashboardExtras: (
    userId: string | null,
    filters: {
      startDate: string;
      endDate: string;
      year: number;
      groupId?: string;
      modelId?: string;
      epsDepartmentId?: string;
      epsTeamId?: string;
      epsEmployeeId?: string;
    },
  ) =>
    [
      ...safetyInspectionReportKeys.all,
      'dashboard-extras',
      userId,
      filters.startDate,
      filters.endDate,
      filters.year,
      filters.groupId ?? null,
      filters.modelId ?? null,
      filters.epsDepartmentId ?? null,
      filters.epsTeamId ?? null,
      filters.epsEmployeeId ?? null,
    ] as const,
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

export function useSafetyInspectionDashboardExtrasQuery(
  filters: {
    startDate: string;
    endDate: string;
    year: number;
    groupId?: string;
    modelId?: string;
    epsDepartmentId?: string;
    epsTeamId?: string;
    epsEmployeeId?: string;
  },
  enabled = true,
) {
  const { userId } = useUser();
  return useQuery({
    queryKey: safetyInspectionReportKeys.dashboardExtras(userId, filters),
    queryFn: ({ signal }) =>
      loadSafetyInspectionDashboardExtras(filters, signal),
    enabled,
    retry: 0,
  });
}
