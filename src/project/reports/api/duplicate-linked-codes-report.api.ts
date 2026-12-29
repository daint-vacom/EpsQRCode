import { assertSupabaseConfigured, supabaseApi } from '@/lib/supabase';
import type {
  DuplicateLinkedCodesFilters,
  DuplicateLinkedCodesReportResult,
} from '../model/duplicate-linked-codes-report';

export async function loadDuplicateLinkedCodesReport(
  filters: DuplicateLinkedCodesFilters = {},
  signal?: AbortSignal,
): Promise<DuplicateLinkedCodesReportResult> {
  assertSupabaseConfigured();
  return (await supabaseApi.post(
    '/rpc/list_duplicate_linked_codes',
    { p_filters: filters },
    { signal },
  )) as DuplicateLinkedCodesReportResult;
}
