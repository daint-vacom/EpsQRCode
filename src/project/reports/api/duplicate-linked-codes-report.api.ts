import {
  epsGraphql,
  loadEpsPage,
  toEpsFilter,
} from '@/features/eps/api/eps-api-client';
import type {
  DuplicateLinkedCodeGroup,
  DuplicateLinkedCodesFilters,
  DuplicateLinkedCodesReportResult,
  DuplicateLinkedCodesSummary,
} from '../model/duplicate-linked-codes-report';

const GROUPS_QUERY = `
  query DuplicateLinkedCodes($filter: DuplicateLinkedCodeFilters, $first: Int, $skip: Int) {
    duplicateLinkedCodes(filter: $filter, first: $first, skip: $skip) {
      totalCount
      nodes {
        normalizedValue displayValue occurrenceCount entityCount materialCount
        modelCount hasWithinRecordDuplicate hasMixedEntityTypes distinctLabels
        entries {
          entityType entityId entityCode entityName isActive entryIndex label
          value isWithinRecordDuplicate modelCode ownerName
        }
      }
    }
  }
`;

const SUMMARY_QUERY = `
  query DuplicateLinkedCodesSummary {
    duplicateLinkedCodesSummary {
      duplicateCodeCount totalOccurrenceCount withinRecordCodeCount
      acrossRecordsCodeCount mixedEntityCodeCount affectedMaterialCount
      affectedModelCount
    }
  }
`;

export async function loadDuplicateLinkedCodesReport(
  { page, pageSize, ...filter }: DuplicateLinkedCodesFilters = {},
  signal?: AbortSignal,
): Promise<DuplicateLinkedCodesReportResult> {
  const [groups, { duplicateLinkedCodesSummary }] = await Promise.all([
    loadEpsPage<DuplicateLinkedCodeGroup>(
      GROUPS_QUERY,
      { filter: toEpsFilter(filter) },
      { page, pageSize },
      signal,
    ),
    epsGraphql<{ duplicateLinkedCodesSummary: DuplicateLinkedCodesSummary }>(
      SUMMARY_QUERY,
      undefined,
      signal,
    ),
  ]);
  return { ...groups, summary: duplicateLinkedCodesSummary };
}
