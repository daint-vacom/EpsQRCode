import { assertSupabaseConfigured, supabaseApi } from '@/lib/supabase';
import type {
  AccountingDashboardFilters,
  AccountingDashboardSummary,
} from '../model/accounting-dashboard';

export async function loadAccountingDashboardSummary(
  filters: AccountingDashboardFilters,
  signal?: AbortSignal,
): Promise<AccountingDashboardSummary> {
  assertSupabaseConfigured();
  return (await supabaseApi.post(
    '/rpc/get_accounting_dashboard_summary',
    {
      p_start_date: filters.startDate,
      p_end_date: filters.endDate,
      p_asset_type: filters.assetType || null,
      p_capital_source_id: filters.capitalSourceId || null,
      p_eps_department_id: filters.epsDepartmentId || null,
    },
    { signal },
  )) as AccountingDashboardSummary;
}
