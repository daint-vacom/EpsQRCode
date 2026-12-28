import { assertSupabaseConfigured, supabaseApi } from '@/lib/supabase';
import type { EquipmentOverviewDashboardSummary } from '../model/equipment-overview-dashboard';

export async function loadEquipmentOverviewDashboard(
  year?: number,
  signal?: AbortSignal,
): Promise<EquipmentOverviewDashboardSummary> {
  assertSupabaseConfigured();
  return (await supabaseApi.post(
    '/rpc/get_equipment_overview_dashboard',
    {
      p_year: year ?? null,
    },
    { signal },
  )) as EquipmentOverviewDashboardSummary;
}
