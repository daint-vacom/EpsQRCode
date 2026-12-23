import { assertSupabaseConfigured, supabaseApi } from '@/lib/supabase';
import {
  buildReportQueryPayload,
  type ReportCatalog,
  type ReportQueryInput,
  type ReportResult,
} from '../model/pivot-report';

async function request<T>(promise: Promise<unknown>): Promise<T> {
  return (await promise) as T;
}

/**
 * Backend-agnostic adapter for metadata-driven multi-dimensional reports.
 * Currently backed by Supabase RPCs; swap to `.NET` REST or Hot Chocolate GraphQL
 * here without changing UI, hooks, or saved-view payloads.
 */
export async function getReportCatalog(
  dataset?: string,
  signal?: AbortSignal,
): Promise<ReportCatalog> {
  assertSupabaseConfigured();
  return request<ReportCatalog>(
    supabaseApi.post(
      '/rpc/get_report_catalog',
      { p_dataset: dataset ?? null },
      { signal },
    ),
  );
}

export async function runReportQuery(
  query: ReportQueryInput,
  signal?: AbortSignal,
): Promise<ReportResult> {
  assertSupabaseConfigured();
  return request<ReportResult>(
    supabaseApi.post(
      '/rpc/run_report_query',
      { p_query: buildReportQueryPayload(query) },
      { signal },
    ),
  );
}
