import { epsGraphql } from '@/features/eps/api/eps-api-client';
import {
  buildReportQueryPayload,
  type ReportCatalog,
  type ReportQueryInput,
  type ReportResult,
} from '../model/pivot-report';

const CATALOG_QUERY = `
  query ReportCatalog($dataset: String) {
    reportCatalog(dataset: $dataset) {
      version
      datasets {
        id labelKey defaultMode
        limits {
          maxRowDimensions maxColumnPivotValues maxMeasures maxSortRules
          maxFilterRules defaultPageSize maxPageSize maxGroups
        }
        fields {
          id labelField labelKey groupKey dataType format selector
          supportsDescendants timeGrains operators
          options { value labelKey }
          capabilities { detail dimension columnPivot filter sort }
        }
        measures { id labelKey format default }
      }
    }
  }
`;

const RUN_QUERY = `
  query ReportQuery($input: ReportQueryInput!) {
    reportQuery(input: $input)
  }
`;

export async function getReportCatalog(
  dataset?: string,
  signal?: AbortSignal,
): Promise<ReportCatalog> {
  const { reportCatalog } = await epsGraphql<{ reportCatalog: ReportCatalog }>(
    CATALOG_QUERY,
    { dataset: dataset || null },
    signal,
  );
  return reportCatalog;
}

export async function runReportQuery(
  query: ReportQueryInput,
  signal?: AbortSignal,
): Promise<ReportResult> {
  const { reportQuery } = await epsGraphql<{ reportQuery: ReportResult }>(
    RUN_QUERY,
    { input: buildReportQueryPayload(query) },
    signal,
  );
  return reportQuery;
}
