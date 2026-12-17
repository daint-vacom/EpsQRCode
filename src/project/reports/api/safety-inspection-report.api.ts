import { assertSupabaseConfigured, supabaseApi } from '@/lib/supabase';
import type {
  SafetyInspectionDashboardExtras,
  SafetyInspectionReportExportPage,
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

export async function loadSafetyInspectionReportExportPage(
  filters: SafetyInspectionReportFilters,
  page: number,
  pageSize: number,
  signal?: AbortSignal,
): Promise<SafetyInspectionReportExportPage> {
  assertSupabaseConfigured();
  return request(
    supabaseApi.post(
      '/rpc/get_material_safety_inspection_report_export',
      {
        p_start_date: filters.startDate,
        p_end_date: filters.endDate,
        p_group_id: filters.groupId ?? null,
        p_model_id: filters.modelId ?? null,
        p_eps_department_id: filters.epsDepartmentId ?? null,
        p_eps_team_id: filters.epsTeamId ?? null,
        p_eps_employee_id: filters.epsEmployeeId ?? null,
        p_page: page,
        p_page_size: pageSize,
      },
      { signal },
    ),
  );
}

export async function loadSafetyInspectionDashboardExtras(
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
  signal?: AbortSignal,
): Promise<SafetyInspectionDashboardExtras> {
  assertSupabaseConfigured();
  return request(
    supabaseApi.post(
      '/rpc/get_safety_inspection_dashboard_extras',
      {
        p_start_date: filters.startDate,
        p_end_date: filters.endDate,
        p_year: filters.year,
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
