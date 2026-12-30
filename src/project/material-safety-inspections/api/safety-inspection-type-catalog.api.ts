import {
  epsApi,
  loadAllEpsNodes,
  patchEps,
} from '@/features/eps/api/eps-api-client';
import type {
  SafetyInspectionTypeCatalogInput,
  SafetyInspectionTypeCatalogItem,
} from '../model/safety-inspection-type-catalog';

const INSPECTION_TYPES_QUERY = `
  query SafetyInspectionTypes($first: Int, $after: String) {
    safetyInspectionTypes(
      first: $first
      after: $after
      order: [{ name: ASC }, { id: ASC }]
    ) {
      nodes { id code name archivedAt isSystem }
      pageInfo { hasNextPage endCursor }
    }
  }
`;

export function loadSafetyInspectionTypeCatalog(
  signal?: AbortSignal,
): Promise<SafetyInspectionTypeCatalogItem[]> {
  return loadAllEpsNodes<SafetyInspectionTypeCatalogItem>(
    INSPECTION_TYPES_QUERY,
    {},
    signal,
  );
}

export function saveSafetyInspectionTypeCatalogItem(
  input: SafetyInspectionTypeCatalogInput,
): Promise<SafetyInspectionTypeCatalogItem> {
  const values = { code: input.code.trim(), name: input.name.trim() };
  return input.id
    ? patchEps(`/safety-inspection-types/${input.id}`, values)
    : epsApi.post('/safety-inspection-types', values);
}

export async function archiveSafetyInspectionTypeCatalogItem(
  id: string,
): Promise<void> {
  await epsApi.delete(`/safety-inspection-types/${id}`);
}
