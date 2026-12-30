import { loadAllEpsNodes } from '@/features/eps/api/eps-api-client';
import type { MaterialCapitalSource } from '../model/material-capital-source';

const CAPITAL_SOURCES_QUERY = `
  query MaterialCapitalSources($first: Int, $after: String) {
    materialCapitalSources(
      first: $first
      after: $after
      where: { isActive: { eq: true } }
    ) {
      nodes { id code name sortOrder isActive }
      pageInfo { hasNextPage endCursor }
    }
  }
`;

export function loadMaterialCapitalSources(
  signal?: AbortSignal,
): Promise<MaterialCapitalSource[]> {
  return loadAllEpsNodes<MaterialCapitalSource>(
    CAPITAL_SOURCES_QUERY,
    {},
    signal,
  );
}
