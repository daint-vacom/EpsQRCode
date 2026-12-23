import type {
  MaterialModelImage,
  MaterialModelImageDraft,
  MaterialModelInspectionIntervalUnit,
  MaterialModelSpecification,
  MaterialPublicDisplaySettings,
} from '@/project/material-models/model/material-model';
import type { SafetyInspectionChecklistGroup } from '@/project/material-safety-inspections/model/safety-inspection-checklist';
import type { SaveSafetyInspectionTypeConfigInput } from '@/project/material-safety-inspections/model/safety-inspection-type-config';
import type { LinkedCode } from './linked-code';
import type {
  MaterialAssetType,
  MaterialAssetTypeFilterValue,
} from './material-asset-type';

export type MaterialCondition = 'good' | 'damaged';
export type MaterialStatus = 'available' | 'loaned';
export type MaterialReservationStatus = 'draft' | 'pending';

export interface MaterialGroupMaterialCounts {
  counts: Record<string, number>;
  total: number;
}

/** Immutable metadata copied from the selected model when the material is created. */
export interface MaterialModelSnapshot {
  id: string;
  code: string;
  name: string;
  groupId: string | null;
  description: string;
  externalCodes: string[];
  linkedCodes: LinkedCode[];
  manufacturer: string;
  unit: string;
  unitPriceDefault: number | null;
  requiresInspection: boolean;
  inspectionIntervalValue: number;
  inspectionIntervalUnit: MaterialModelInspectionIntervalUnit;
  skipInitialInspection: boolean;
  useGroupSafetyInspectionChecklist: boolean;
  specifications: MaterialModelSpecification[];
  customSpecifications?: MaterialModelSpecification[];
  safetyInspectionChecklist?: SafetyInspectionChecklistGroup[];
  hiddenSpecificationIds?: string[];
  publicDisplaySettings?: MaterialPublicDisplaySettings;
  images: Omit<MaterialModelImage, 'url'>[];
  capturedAt: Date;
}

export interface MaterialModelImageReference {
  storagePath: string | null;
  externalUrl: string | null;
}

export interface MaterialModelImageRecord extends MaterialModelImageReference {
  id: string;
  sortOrder: number;
  isCover: boolean;
  url?: string;
}

export type MaterialModelSafetyInspectionConfig = Pick<
  MaterialModelSnapshot,
  | 'requiresInspection'
  | 'inspectionIntervalValue'
  | 'inspectionIntervalUnit'
  | 'skipInitialInspection'
> & {
  safetyInspectionChecklist: SafetyInspectionChecklistGroup[];
};

export type MaterialOwnerKind = 'eps' | 'external' | 'warehouse' | 'other';

export interface MaterialOwnerSnapshot {
  kind: MaterialOwnerKind;
  type: 'department' | 'team' | 'person' | 'external' | 'other' | 'warehouse';
  partyId: string | null;
  catalogPartyId: string | null;
  departmentId: string | null;
  departmentCode: string | null;
  departmentName: string | null;
  teamId: string | null;
  teamCode: string | null;
  teamName: string | null;
  employeeId: string | null;
  employeeCode: string | null;
  employeeName: string | null;
  sourceType: string | null;
  sourceId: string | null;
  departmentSourceId: string | null;
  teamSourceId: string | null;
  employeeSourceId: string | null;
  externalOrganizationId: string | null;
  warehouseId: string | null;
  scopePartyId: string | null;
  code: string;
  name: string;
  representativeName: string;
  phone: string;
  email: string;
  capturedAt: Date;
}

export interface MaterialPublicDetailSpecification {
  id: string;
  name: string;
  dataType: string;
  isList: boolean;
  values: string[];
  valueLabels: string[];
}

export interface MaterialPublicSafetyInspectionSchedule {
  typeId: string;
  typeName: string;
  enabled: boolean;
  intervalValue: number | null;
  intervalUnit: 'day' | 'month' | 'quarter' | null;
  nextDueDate: string | null;
  daysRemaining: number | null;
  status: 'disabled' | 'not_scheduled' | 'due' | 'upcoming' | 'in_progress';
}

export interface MaterialPublicSafetyInspectionHistoryItem {
  id: string;
  typeName: string;
  inspectedAt: Date;
  result: 'passed' | 'failed' | null;
}

export interface MaterialPublicSafetyInspection {
  schedules: MaterialPublicSafetyInspectionSchedule[];
  history: MaterialPublicSafetyInspectionHistoryItem[];
}

export interface MaterialPublicDetail {
  basicInfo: {
    code: string;
    assetType?: MaterialAssetType | null;
    name: string;
    description: string;
    condition: MaterialCondition;
    status: MaterialStatus;
    note: string | null;
    groupName: string | null;
    ownerName: string | null;
    representativeName: string | null;
    images: MaterialImage[];
    lastPrintedLabel: {
      widthMm: number;
      heightMm: number;
      previewSvg: string;
    } | null;
  } | null;
  specifications: MaterialPublicDetailSpecification[] | null;
  safetyInspection: MaterialPublicSafetyInspection | null;
}

export type MaterialBorrowerSnapshot = Pick<
  MaterialOwnerSnapshot,
  | 'kind'
  | 'type'
  | 'partyId'
  | 'catalogPartyId'
  | 'scopePartyId'
  | 'code'
  | 'name'
  | 'representativeName'
  | 'phone'
  | 'email'
>;

export type MaterialOwnerSnapshotDraft = Pick<
  MaterialOwnerSnapshot,
  'kind' | 'code' | 'name' | 'representativeName' | 'phone' | 'email'
> &
  Partial<
    Pick<
      MaterialOwnerSnapshot,
      | 'departmentId'
      | 'departmentCode'
      | 'departmentName'
      | 'teamId'
      | 'teamCode'
      | 'teamName'
      | 'employeeId'
      | 'scopePartyId'
    >
  >;

export interface Material {
  id: string;
  code: string;
  assetType?: MaterialAssetType | null;
  receiptCode?: string | null;
  modelId: string;
  modelSnapshot: MaterialModelSnapshot;
  modelImage: MaterialModelImageReference | null;
  modelImageUrl?: string | null;
  modelImages: MaterialModelImageRecord[];
  useModelImages: boolean;
  placedIntoServiceDate: string | null;
  manufacturedDate: string | null;
  expiryDate: string | null;
  capitalSourceId: string | null;
  capitalSourceName: string | null;
  unitPriceOverride: number | null;
  modelSafetyInspectionConfig: MaterialModelSafetyInspectionConfig;
  inspectionSettingsOverrideEnabled: boolean;
  requiresInspectionOverride: boolean | null;
  inspectionIntervalValueOverride: number | null;
  inspectionIntervalUnitOverride: MaterialModelInspectionIntervalUnit | null;
  safetyInspectionChecklistOverrideEnabled: boolean;
  safetyInspectionChecklistOverride: SafetyInspectionChecklistGroup[] | null;
  nameOverride: string | null;
  descriptionOverride: string | null;
  images: MaterialImage[];
  specificationOverrides: Record<string, string[]>;
  specificationOverrideLabels: Record<string, string[]>;
  serialNumber: string | null;
  linkedCodes: LinkedCode[];
  ownerPartyId: string | null;
  ownerSnapshot: MaterialOwnerSnapshot;
  borrowerPartyId: string | null;
  borrowerSnapshot: MaterialBorrowerSnapshot | null;
  condition: MaterialCondition;
  note: string | null;
  status: MaterialStatus;
  isActive: boolean;
  reservedHandoverId: string | null;
  reservationStatus: MaterialReservationStatus | null;
  activeLoanHandoverId: string | null;
  version: number;
  createdAt: Date;
  updatedAt: Date;
  publicDisplaySettings?: MaterialPublicDisplaySettings;
  publicSpecificationSettings: Record<string, boolean>;
}

export interface MaterialFormValues {
  code: string;
  assetType?: MaterialAssetType | null;
  modelId: string;
  useModelImages: boolean;
  nameOverride: string;
  descriptionOverride: string;
  unit: string;
  specificationOverrides: Record<string, string[]>;
  specificationOverrideLabels?: Record<string, string[]>;
  customSpecifications?: MaterialModelSpecification[];
  hiddenSpecificationIds?: string[];
  serialNumber: string;
  linkedCodes: LinkedCode[];
  placedIntoServiceDate: string;
  manufacturedDate?: string;
  expiryDate?: string;
  capitalSourceId: string;
  unitPriceOverride: number | null;
  isActive?: boolean;
  ownerPartyId: string;
  ownerSnapshot?: MaterialOwnerSnapshotDraft;
  condition: MaterialCondition;
  note: string;
  inspectionSettingsOverrideEnabled?: boolean;
  requiresInspectionOverride?: boolean;
  inspectionIntervalValueOverride?: number;
  inspectionIntervalUnitOverride?: MaterialModelInspectionIntervalUnit;
  safetyInspectionChecklistOverrideEnabled?: boolean;
  safetyInspectionChecklistOverride?: SafetyInspectionChecklistGroup[];
}

export function getMaterialInspectionSettings(material: Material) {
  const usesOverride = material.inspectionSettingsOverrideEnabled;
  const requiresInspection = usesOverride
    ? (material.requiresInspectionOverride ?? false)
    : material.modelSafetyInspectionConfig.requiresInspection;

  return {
    requiresInspection,
    inspectionIntervalValue:
      usesOverride && requiresInspection
        ? (material.inspectionIntervalValueOverride ??
          material.modelSafetyInspectionConfig.inspectionIntervalValue)
        : material.modelSafetyInspectionConfig.inspectionIntervalValue,
    inspectionIntervalUnit:
      usesOverride && requiresInspection
        ? (material.inspectionIntervalUnitOverride ??
          material.modelSafetyInspectionConfig.inspectionIntervalUnit)
        : material.modelSafetyInspectionConfig.inspectionIntervalUnit,
  };
}

export function getMaterialSafetyInspectionChecklist(material: Material) {
  return material.safetyInspectionChecklistOverrideEnabled
    ? (material.safetyInspectionChecklistOverride ?? [])
    : material.modelSafetyInspectionConfig.safetyInspectionChecklist;
}

export type SaveMaterialInput = {
  id: string | null;
  expectedVersion: number | null;
  values: MaterialFormValues;
  images: MaterialImageDraft[];
  previousImages: MaterialImage[];
  publicDisplaySettings: MaterialPublicDisplaySettings;
  publicSpecificationSettings: Record<string, boolean>;
  inspectionConfigs: SaveSafetyInspectionTypeConfigInput[];
};

export interface MaterialImage extends MaterialModelImage {
  storageBucket: string | null;
}

export interface MaterialImageDraft extends MaterialModelImageDraft {
  storageBucket?: string | null;
}

export interface MaterialListFilters {
  excludedMaterialIds?: readonly string[];
  id?: string;
  excludeReserved?: boolean;
  allowReservedByHandoverId?: string;
  search?: string;
  modelId?: string;
  modelIds?: string[];
  groupId?: string;
  groupIds?: string[];
  ownerPartyId?: string;
  ownerScopePartyId?: string;
  ownerName?: string;
  ownerCatalogId?: string;
  borrowerPartyId?: string;
  borrowerScopePartyId?: string;
  borrowerName?: string;
  receiptId?: string;
  ownerKind?: MaterialOwnerKind;
  isActive?: boolean;
  status?: MaterialStatus;
  statuses?: MaterialStatus[];
  condition?: MaterialCondition;
  scanState?: 'scanned' | 'not_scanned';
  scanStates?: ('scanned' | 'not_scanned')[];
  assetType?: MaterialAssetTypeFilterValue;
  assetTypes?: MaterialAssetTypeFilterValue[];
  page?: number;
  pageSize?: number;
  updatedFrom?: string;
  updatedTo?: string;
  /** Notion-style multi-row filter tree evaluated via the shared analytics compiler. */
  reportFilter?: {
    conjunction: 'and' | 'or';
    rules: unknown[];
  };
  /** Opaque group identity used only by the grouped materials read model. */
  groupKey?: string;
  groupBy?: { owner: boolean; condition: boolean };
  groupPage?: number;
  groupPageSize?: number;
}

export interface MaterialGroupingConfig {
  owner: boolean;
  condition: boolean;
}
export const DEFAULT_MATERIAL_GROUPING_CONFIG: MaterialGroupingConfig = {
  owner: true,
  condition: false,
};
export const MATERIAL_IMPORT_GROUPING_CONFIG: MaterialGroupingConfig = {
  owner: false,
  condition: false,
};

export interface MaterialGroupingValue {
  id: string;
  modelCode: string;
  ownerCode?: string | null;
  ownerName?: string | null;
  condition?: string | null;
}

/** Builds a stable grouping identity from the shared material grouping config. */
export function getMaterialGroupingKey(
  material: MaterialGroupingValue,
  config: MaterialGroupingConfig = DEFAULT_MATERIAL_GROUPING_CONFIG,
): string {
  const normalize = (value?: string | null) =>
    value?.trim().toLocaleLowerCase('vi-VN') ?? '';

  return JSON.stringify([
    normalize(material.modelCode) || `missing-model:${material.id}`,
    config.owner
      ? normalize(material.ownerCode) || normalize(material.ownerName)
      : null,
    config.condition ? normalize(material.condition) : null,
  ]);
}

export function getMaterialGroupingCommonValue(
  values: Array<string | null | undefined>,
): string {
  const completeValues = values
    .map((value) => value?.trim() ?? '')
    .filter(Boolean);
  if (completeValues.length === 0) return '';

  const distinctValues = new Set(
    completeValues.map((value) => value.toLocaleLowerCase('vi-VN')),
  );
  if (distinctValues.size > 1 || completeValues.length !== values.length) {
    return '…';
  }
  return completeValues[0];
}

export interface MaterialGroupedRow {
  groupKey: string;
  modelId: string;
  modelName: string;
  modelCode: string;
  modelImage: MaterialModelImageReference | null;
  modelImageUrl?: string | null;
  ownerName: string | null;
  condition: MaterialCondition | null;
  quantity: number;
  common: Record<string, string | null>;
}
export type MaterialGrouped = MaterialGroupedRow;

export interface MaterialGroupedListResult {
  items: MaterialGroupedRow[];
  total: number;
  page: number;
  pageSize: number;
}

export interface MaterialListResult {
  items: Material[];
  total: number;
  page: number;
  pageSize: number;
}

export type MaterialOwnerFilterType =
  'department' | 'team' | 'person' | 'warehouse' | 'external';

export interface MaterialOwnerFilter {
  types: MaterialOwnerFilterType[];
  departmentId: string | null;
  teamId: string | null;
}

export interface MaterialFilterSummary {
  total: number;
  active: number;
  inactive: number;
  good: number;
  damaged: number;
  ownerFilter: MaterialOwnerFilter;
  qrTotal?: number;
  qrScanned?: number;
  qrNotScanned?: number;
}

export interface MaterialModelSyncPreview {
  materialId: string;
  currentSnapshot: MaterialModelSnapshot;
  proposedSnapshot: MaterialModelSnapshot;
  preservedOverrides: string[];
  changedFields: string[];
  modelUpdatedAt: string;
}

export interface ApplyMaterialModelSyncInput {
  id: string;
  expectedVersion: number;
  expectedModelUpdatedAt: string;
}

export type MaterialHistoryAction =
  'created' | 'updated' | 'model_synced' | 'handover';
export interface MaterialHistoryEntry {
  id: string;
  materialId: string;
  actorUserId: string;
  actorDisplayName: string | null;
  action: MaterialHistoryAction;
  note: string | null;
  fromState: Record<string, unknown> | null;
  toState: Record<string, unknown>;
  createdAt: Date;
}
