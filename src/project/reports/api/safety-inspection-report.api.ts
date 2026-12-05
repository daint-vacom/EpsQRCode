import { assertSupabaseConfigured, supabaseApi } from '@/lib/supabase';
import type {
  SafetyInspectionReportFilters,
  SafetyInspectionReportResult,
} from '../model/safety-inspection-report';

async function request<T>(promise: Promise<unknown>): Promise<T> {
  return (await promise) as T;
}

export async function loadSafetyInspectionReport(
  filters: SafetyInspectionReportFilters,
  signal?: AbortSignal,
): Promise<SafetyInspectionReportResult> {
  assertSupabaseConfigured();
  return request(
    supabaseApi.post(
      '/rpc/get_material_safety_inspection_report',
      {
        p_start_date: filters.startDate,
        p_end_date: filters.endDate,
        p_group_id: filters.groupId ?? null,
        p_model_id: filters.modelId ?? null,
        p_eps_department_id: filters.epsDepartmentId ?? null,
        p_eps_team_id: filters.epsTeamId ?? null,
        p_eps_employee_id: filters.epsEmployeeId ?? null,
      },
      { signal },
    ),
  );
}
