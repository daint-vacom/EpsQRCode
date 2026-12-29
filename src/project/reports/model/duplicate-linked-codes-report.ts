export type DuplicateLinkedCodeEntityType = 'model' | 'material';

export type DuplicateLinkedCodeConflictScope =
  | 'all'
  | 'within_record'
  | 'across_records'
  | 'mixed'
  | 'materials_only'
  | 'models_only';

export interface DuplicateLinkedCodeEntry {
  entityType: DuplicateLinkedCodeEntityType;
  entityId: string;
  entityCode: string;
  entityName: string;
  isActive: boolean;
  entryIndex: number;
  label: string;
  value: string;
  isWithinRecordDuplicate: boolean;
  modelCode: string | null;
  ownerName: string | null;
}

export interface DuplicateLinkedCodeGroup {
  normalizedValue: string;
  displayValue: string;
  occurrenceCount: number;
  entityCount: number;
  materialCount: number;
  modelCount: number;
  hasWithinRecordDuplicate: boolean;
  hasMixedEntityTypes: boolean;
  distinctLabels: string[];
  entries: DuplicateLinkedCodeEntry[];
}

export interface DuplicateLinkedCodesSummary {
  duplicateCodeCount: number;
  totalOccurrenceCount: number;
  withinRecordCodeCount: number;
  acrossRecordsCodeCount: number;
  mixedEntityCodeCount: number;
  affectedMaterialCount: number;
  affectedModelCount: number;
}

export interface DuplicateLinkedCodesFilters {
  search?: string;
  conflictScope?: DuplicateLinkedCodeConflictScope;
  page?: number;
  pageSize?: number;
}

export interface DuplicateLinkedCodesReportResult {
  summary: DuplicateLinkedCodesSummary;
  items: DuplicateLinkedCodeGroup[];
  total: number;
  page: number;
  pageSize: number;
}

export const EMPTY_DUPLICATE_LINKED_CODES_SUMMARY: DuplicateLinkedCodesSummary =
  {
    duplicateCodeCount: 0,
    totalOccurrenceCount: 0,
    withinRecordCodeCount: 0,
    acrossRecordsCodeCount: 0,
    mixedEntityCodeCount: 0,
    affectedMaterialCount: 0,
    affectedModelCount: 0,
  };
