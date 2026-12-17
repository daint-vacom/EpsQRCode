import { assertSupabaseConfigured, supabaseApi } from '@/lib/supabase';
import type {
  HandoverDashboardFilters,
  HandoverDashboardSummary,
} from '../model/handover-dashboard';

export async function loadHandoverDashboardSummary(
  filters: HandoverDashboardFilters,
  signal?: AbortSignal,
): Promise<HandoverDashboardSummary> {
  assertSupabaseConfigured();
  return (await supabaseApi.post(
    '/rpc/get_handover_dashboard_summary',
    {
      p_start_date: filters.startDate,
      p_end_date: filters.endDate,
      p_party_id: filters.partyId || null,
    },
    { signal },
  )) as HandoverDashboardSummary;
}
