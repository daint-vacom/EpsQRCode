import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { loadDuplicateLinkedCodesReport } from '../api/duplicate-linked-codes-report.api';
import type { DuplicateLinkedCodesFilters } from '../model/duplicate-linked-codes-report';

export const duplicateLinkedCodesReportKeys = {
  all: ['reports', 'duplicate-linked-codes'] as const,
  list: (filters: DuplicateLinkedCodesFilters) =>
    [...duplicateLinkedCodesReportKeys.all, filters] as const,
};

export function useDuplicateLinkedCodesReportQuery(
  filters: DuplicateLinkedCodesFilters,
  enabled = true,
) {
  return useQuery({
    queryKey: duplicateLinkedCodesReportKeys.list(filters),
    queryFn: ({ signal }) => loadDuplicateLinkedCodesReport(filters, signal),
    placeholderData: keepPreviousData,
    enabled,
  });
}
