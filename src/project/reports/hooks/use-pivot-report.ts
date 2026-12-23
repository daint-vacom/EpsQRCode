import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useUser } from '@/providers/user-provider';
import { getReportCatalog, runReportQuery } from '../api/pivot-report.api';
import {
  buildReportQueryPayload,
  type ReportQueryInput,
} from '../model/pivot-report';

export const pivotReportKeys = {
  all: ['project', 'pivot-reports'] as const,
  catalog: (userId: string | null | undefined, dataset?: string) =>
    [
      ...pivotReportKeys.all,
      'catalog',
      userId ?? null,
      dataset ?? 'all',
    ] as const,
  query: (
    userId: string | null | undefined,
    payload: Record<string, unknown>,
  ) => [...pivotReportKeys.all, 'query', userId ?? null, payload] as const,
};

export function useReportCatalogQuery(dataset?: string, enabled = true) {
  const { userId } = useUser();
  return useQuery({
    queryKey: pivotReportKeys.catalog(userId, dataset),
    queryFn: ({ signal }) => getReportCatalog(dataset, signal),
    enabled: enabled && Boolean(userId),
    staleTime: 5 * 60 * 1000,
    retry: 0,
  });
}

export function useReportQuery(query: ReportQueryInput, enabled = true) {
  const { userId } = useUser();
  const payload = buildReportQueryPayload(query);
  const canExecute =
    enabled &&
    Boolean(userId) &&
    (query.mode === 'detail'
      ? query.columns.length > 0
      : query.mode === 'group'
        ? query.rowDimensions.length > 0 && query.measures.length > 0
        : query.rowDimensions.length > 0 &&
          Boolean(query.columnDimension) &&
          query.measures.length > 0);

  return useQuery({
    queryKey: pivotReportKeys.query(userId, payload),
    queryFn: ({ signal }) => runReportQuery(query, signal),
    enabled: canExecute,
    placeholderData: keepPreviousData,
    retry: 0,
  });
}
