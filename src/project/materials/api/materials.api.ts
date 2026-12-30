import {
  EPS_MAX_PAGE_SIZE,
  epsApi,
  epsGraphql,
  getEpsUpdatedAt,
  loadEpsPage,
  patchEps,
  toEpsFilter,
  toJsonPatch,
  type EpsRecord,
} from '@/features/eps/api/eps-api-client';
import { toEpsImages } from '@/project/material-models/api/material-models.api';
import {
  normalizeMaterialSpecificationEntry,
  type MaterialModelImage,
} from '@/project/material-models/model/material-model';
import { toEpsInspectionConfig } from '@/project/material-safety-inspections/api/safety-inspection-type-configs.api';
import {
  fromEpsChecklist,
  type EpsChecklistGroup,
} from '@/project/material-safety-inspections/model/safety-inspection-checklist';
import { getApiErrorMessage } from '@/lib/errors';
import { normalizeLinkedCodes } from '../model/linked-code';
import type {
  Material,
  MaterialFilterSummary,
  MaterialFormValues,
  MaterialGroupedListResult,
  MaterialGroupedRow,
  MaterialGroupMaterialCounts,
  MaterialHistoryEntry,
  MaterialListFilters,
  MaterialListResult,
  MaterialModelSyncPreview,
  MaterialPublicDetail,
  SaveMaterialInput,
} from '../model/material';
import { normalizeMaterialAssetType } from '../model/material-asset-type';
import type { MaterialQrTrackingMetric } from '../model/material-qr-tracking';

export interface BulkMaterialCreateResult {
  rowNumber: number;
  code: string;
  success: boolean;
  id: string | null;
  error: string | null;
}

/** Số dòng tối đa của một lần `POST /materials/bulk`. */
const BULK_CREATE_LIMIT = 500;

/** Vật tư như BE trả về: checklist có `detail = null`, danh sách không có `modelImages`. */
export type EpsMaterial = Omit<
  EpsRecord<Material>,
  'modelImageUrl' | 'modelImages'
> & { modelImages?: MaterialModelImage[] };

/** Fragment dùng chung cho mọi query trả `Material`. */
export const MATERIAL_FRAGMENT = `
  fragment MaterialFields on Material {
    specificationOverrides specificationOverrideLabels
    publicSpecificationSettings id code modelId placedIntoServiceDate
    capitalSourceId capitalSourceName unitPriceOverride
    inspectionSettingsOverrideEnabled requiresInspectionOverride
    inspectionIntervalValueOverride inspectionIntervalUnitOverride
    safetyInspectionChecklistOverrideEnabled nameOverride
    descriptionOverride serialNumber ownerPartyId borrowerPartyId condition
    note status isActive reservedHandoverId reservationStatus
    activeLoanHandoverId version createdAt updatedAt assetType
    useModelImages manufacturedDate expiryDate receiptCode
    modelSnapshot { id code name groupId description linkedCodes { label value } externalCodes manufacturer unit unitPriceDefault requiresInspection inspectionIntervalValue inspectionIntervalUnit skipInitialInspection useGroupSafetyInspectionChecklist specifications { id dataType name isList isPublic values valueLabels } customSpecifications { id dataType name isList isPublic values valueLabels } hiddenSpecificationIds safetyInspectionChecklist { id name criteria { id content detail } } publicDisplaySettings { basicInfo specifications safetyInspection } images { id fileId externalUrl sortOrder isCover } capturedAt }
    modelSafetyInspectionConfig { requiresInspection inspectionIntervalValue inspectionIntervalUnit skipInitialInspection safetyInspectionChecklist { id name criteria { id content detail } } }
    safetyInspectionChecklistOverride { id name criteria { id content detail } }
    images { id fileId externalUrl url sortOrder isCover }
    ownerSnapshot { kind type partyId catalogPartyId departmentId departmentCode departmentName teamId teamCode teamName employeeId employeeCode employeeName sourceType sourceId departmentSourceId teamSourceId employeeSourceId externalOrganizationId warehouseId scopePartyId code name representativeName phone email capturedAt }
    borrowerSnapshot { kind type partyId catalogPartyId departmentId departmentCode departmentName teamId teamCode teamName employeeId employeeCode employeeName sourceType sourceId departmentSourceId teamSourceId employeeSourceId externalOrganizationId warehouseId scopePartyId code name representativeName phone email capturedAt }
    publicDisplaySettings { basicInfo specifications safetyInspection }
    linkedCodes { label value }
    modelImage { id fileId externalUrl url sortOrder isCover }
  }
`;

const checklistFromEps = (checklist: unknown) =>
  fromEpsChecklist(checklist as EpsChecklistGroup[]);

export function fromEpsMaterial(material: EpsMaterial): Material {
  const { modelSnapshot, modelSafetyInspectionConfig } = material;
  return {
    ...material,
    assetType: normalizeMaterialAssetType(material.assetType),
    modelSnapshot: {
      ...modelSnapshot,
      safetyInspectionChecklist: checklistFromEps(
        modelSnapshot.safetyInspectionChecklist,
      ),
    },
    modelSafetyInspectionConfig: {
      ...modelSafetyInspectionConfig,
      safetyInspectionChecklist: checklistFromEps(
        modelSafetyInspectionConfig.safetyInspectionChecklist,
      ),
    },
    safetyInspectionChecklistOverride:
      material.safetyInspectionChecklistOverride &&
      checklistFromEps(material.safetyInspectionChecklistOverride),
    modelImages: material.modelImages ?? [],
    modelImageUrl: material.useModelImages
      ? (material.modelImage?.url ?? null)
      : null,
    updatedAt: getEpsUpdatedAt(material),
  };
}

/** Phân trang và cỡ trang đi riêng, không nằm trong `MaterialListFilters` của BE. */
export function toEpsMaterialFilter({
  page: _page,
  pageSize: _pageSize,
  groupPage: _groupPage,
  groupPageSize: _groupPageSize,
  ...filters
}: MaterialListFilters) {
  return toEpsFilter(filters);
}

const MATERIALS_QUERY = `
  query Materials($filter: MaterialListFilters, $first: Int, $skip: Int) {
    materials(filter: $filter, first: $first, skip: $skip) {
      nodes { ...MaterialFields }
      totalCount
    }
  }
  ${MATERIAL_FRAGMENT}
`;

export async function loadMaterials(
  filters: MaterialListFilters = {},
  signal?: AbortSignal,
): Promise<MaterialListResult> {
  const result = await loadEpsPage<EpsMaterial>(
    MATERIALS_QUERY,
    { filter: toEpsMaterialFilter(filters) },
    filters,
    signal,
  );
  return { ...result, items: result.items.map(fromEpsMaterial) };
}

export async function loadAllMaterials(): Promise<Material[]> {
  const materials: Material[] = [];
  for (let page = 1; ; page += 1) {
    const result = await loadMaterials({ page, pageSize: EPS_MAX_PAGE_SIZE });
    materials.push(...result.items);
    if (result.items.length === 0 || materials.length >= result.total) {
      return materials;
    }
  }
}

export async function loadGroupedMaterials(
  filters: MaterialListFilters,
  signal?: AbortSignal,
): Promise<MaterialGroupedListResult> {
  const result = await loadEpsPage<MaterialGroupedRow>(
    `query MaterialsGrouped(
      $filter: MaterialListFilters
      $first: Int
      $skip: Int
    ) {
      materialsGrouped(filter: $filter, first: $first, skip: $skip) {
        nodes {
          groupKey modelId modelName modelCode modelImage { url }
          ownerName condition quantity common
        }
        totalCount
      }
    }`,
    { filter: toEpsMaterialFilter(filters) },
    { page: filters.groupPage, pageSize: filters.groupPageSize },
    signal,
  );
  return {
    ...result,
    items: result.items.map((row) => ({
      ...row,
      modelImageUrl: row.modelImage?.url ?? null,
    })),
  };
}

const FILTER_SUMMARY_FIELDS =
  'total active inactive good damaged qrTotal qrScanned qrNotScanned ownerFilter { types departmentId teamId }';

export async function loadMaterialFilterSummary(
  filters: MaterialListFilters = {},
  signal?: AbortSignal,
): Promise<MaterialFilterSummary> {
  const { materialFilterSummary } = await epsGraphql<{
    materialFilterSummary: MaterialFilterSummary;
  }>(
    `query ($filter: MaterialListFilters) {
      materialFilterSummary(filter: $filter) { ${FILTER_SUMMARY_FIELDS} }
    }`,
    { filter: toEpsMaterialFilter(filters) },
    signal,
  );
  return materialFilterSummary;
}

export async function loadMaterialGroupMaterialCounts(
  signal?: AbortSignal,
): Promise<MaterialGroupMaterialCounts> {
  const { materialGroupMaterialCounts } = await epsGraphql<{
    materialGroupMaterialCounts: MaterialGroupMaterialCounts;
  }>('{ materialGroupMaterialCounts { counts total } }', undefined, signal);
  return materialGroupMaterialCounts;
}

export async function loadMaterialQrTrackingFilterSummary(
  filters: MaterialListFilters = {},
  signal?: AbortSignal,
): Promise<MaterialFilterSummary> {
  const { materialQrTrackingFilterSummary } = await epsGraphql<{
    materialQrTrackingFilterSummary: MaterialFilterSummary;
  }>(
    `query ($filter: MaterialListFilters) {
      materialQrTrackingFilterSummary(filter: $filter) {
        ${FILTER_SUMMARY_FIELDS}
      }
    }`,
    { filter: toEpsMaterialFilter(filters) },
    signal,
  );
  return materialQrTrackingFilterSummary;
}

export async function loadMaterialQrTrackingMetrics(
  materialIds: string[],
  signal?: AbortSignal,
): Promise<MaterialQrTrackingMetric[]> {
  const uniqueMaterialIds = [...new Set(materialIds)];
  const { materialQrTracking } = await epsGraphql<{
    materialQrTracking: MaterialQrTrackingMetric[];
  }>(
    `query ($materialIds: [UUID!]!) {
      materialQrTracking(materialIds: $materialIds) {
        materialId scanCount lastPrintedAt
      }
    }`,
    { materialIds: uniqueMaterialIds },
    signal,
  );
  const metricIds = new Set(
    materialQrTracking.map((metric) => metric.materialId),
  );
  if (metricIds.size !== uniqueMaterialIds.length) {
    throw new Error(
      'Không tải đủ thông tin theo dõi mã QR cho trang hiện tại.',
    );
  }
  return materialQrTracking;
}

export async function recordMaterialQrScan(
  materialId: string,
): Promise<boolean> {
  const { recorded } = await epsApi.post<{ recorded: boolean }>(
    `/materials/${materialId}/qr-scans`,
  );
  return recorded;
}

export async function loadMaterial(
  id: string,
  signal?: AbortSignal,
): Promise<Material> {
  const { material } = await epsGraphql<{ material: EpsMaterial | null }>(
    `query Material($id: UUID!) {
      material(id: $id) {
        ...MaterialFields
        modelImages { id fileId externalUrl url sortOrder isCover }
      }
    }
    ${MATERIAL_FRAGMENT}`,
    { id },
    signal,
  );
  if (!material) throw new Error('Không tìm thấy thiết bị.');
  return fromEpsMaterial(material);
}

export async function loadPublicMaterialDetail(
  id: string,
  signal?: AbortSignal,
): Promise<MaterialPublicDetail | null> {
  const { publicMaterialDetail } = await epsGraphql<{
    publicMaterialDetail: MaterialPublicDetail | null;
  }>(
    `query PublicMaterialDetail($id: UUID!) {
      publicMaterialDetail(id: $id) {
        basicInfo { code name description condition status note groupName ownerName representativeName images { id fileId externalUrl url sortOrder isCover } lastPrintedLabel { widthMm heightMm previewSvg } assetType }
        specifications { id name dataType isList values valueLabels }
        safetyInspection { schedules { typeId typeName enabled intervalValue intervalUnit nextDueDate daysRemaining status } history { id typeName inspectedAt result } }
      }
    }`,
    { id },
    signal,
  );
  return publicMaterialDetail;
}

/** Các field sửa được. Đơn vị giữ và mẫu chỉ gửi khi tạo. */
export function toEpsMaterialValues(values: MaterialFormValues) {
  return {
    assetType: normalizeMaterialAssetType(values.assetType),
    useModelImages: values.useModelImages,
    nameOverride: values.nameOverride || null,
    descriptionOverride: values.descriptionOverride || null,
    unit: values.unit,
    specificationOverrides: values.specificationOverrides,
    specificationOverrideLabels: values.specificationOverrideLabels ?? {},
    customSpecifications: values.customSpecifications?.map(
      normalizeMaterialSpecificationEntry,
    ),
    hiddenSpecificationIds: values.hiddenSpecificationIds ?? [],
    serialNumber: values.serialNumber || null,
    linkedCodes: normalizeLinkedCodes(values.linkedCodes ?? []),
    placedIntoServiceDate: values.placedIntoServiceDate || null,
    manufacturedDate: values.manufacturedDate || null,
    expiryDate: values.expiryDate || null,
    capitalSourceId: values.capitalSourceId || null,
    unitPriceOverride: values.unitPriceOverride,
    isActive: values.isActive,
    condition: values.condition,
    note: values.note || null,
    inspectionSettingsOverrideEnabled: values.inspectionSettingsOverrideEnabled,
    requiresInspectionOverride: values.requiresInspectionOverride,
    inspectionIntervalValueOverride: values.inspectionIntervalValueOverride,
    inspectionIntervalUnitOverride: values.inspectionIntervalUnitOverride,
    safetyInspectionChecklistOverrideEnabled:
      values.safetyInspectionChecklistOverrideEnabled,
    safetyInspectionChecklistOverride: values.safetyInspectionChecklistOverride,
  };
}

function toEpsNewMaterial(values: MaterialFormValues) {
  return {
    ...toEpsMaterialValues(values),
    code: values.code.trim() || null,
    modelId: values.modelId,
    ownerPartyId: values.ownerPartyId || null,
    ownerSnapshot: values.ownerSnapshot,
  };
}

export async function createMaterialsBulk(
  values: MaterialFormValues[],
): Promise<BulkMaterialCreateResult[]> {
  const results: BulkMaterialCreateResult[] = [];
  for (let start = 0; start < values.length; start += BULK_CREATE_LIMIT) {
    const slice = values.slice(start, start + BULK_CREATE_LIMIT);
    try {
      const batch = await epsApi.post<BulkMaterialCreateResult[]>(
        '/materials/bulk',
        {
          items: slice.map(toEpsNewMaterial),
        },
        { timeout: 0 },
      );
      results.push(
        ...batch.map((row) => ({ ...row, rowNumber: row.rowNumber + start })),
      );
    } catch (error) {
      // Nếu lô đầu tiên lỗi hoàn toàn thì throw bình thường. Nếu các lô trước đã
      // commit, giữ lại kết quả đã tạo và đánh dấu phần còn lại lỗi để tránh import trùng.
      if (results.length === 0) throw error;
      const message = getApiErrorMessage(error);
      for (let index = start; index < values.length; index++) {
        results.push({
          rowNumber: index + 1,
          code: values[index].code.trim(),
          success: false,
          id: null,
          error: message,
        });
      }
      break;
    }
  }
  return results;
}

async function toEpsMaterialRelations(input: SaveMaterialInput) {
  return {
    images: await toEpsImages(input.images, 'material-image'),
    publicDisplaySettings: input.publicDisplaySettings,
    publicSpecificationSettings: input.publicSpecificationSettings,
    inspectionConfigs: input.inspectionConfigs.map(toEpsInspectionConfig),
  };
}

export async function saveMaterial(input: SaveMaterialInput): Promise<string> {
  const { id, values, expectedVersion } = input;
  if (id) {
    await patchEps(
      `/materials/${id}`,
      {
        code: values.code.trim(),
        ...toEpsMaterialValues(values),
        ...(await toEpsMaterialRelations(input)),
      },
      expectedVersion ?? undefined,
    );
    return id;
  }

  const material = await epsApi.post<{ id: string }>('/materials', {
    ...toEpsNewMaterial(values),
    ...(await toEpsMaterialRelations(input)),
  });
  return material.id;
}

/** Sửa thiết bị ngay trong phiếu bàn giao đang mở. */
export async function saveHandoverMaterial(
  handoverId: string,
  input: SaveMaterialInput,
): Promise<string> {
  const { id, values, expectedVersion } = input;
  if (!id) {
    throw new Error('An existing material is required for handover editing');
  }
  await epsApi.put(
    `/handovers/${handoverId}/materials/${id}`,
    toJsonPatch(
      {
        code: values.code.trim(),
        ...toEpsMaterialValues(values),
        ...(await toEpsMaterialRelations(input)),
      },
      expectedVersion ?? undefined,
    ),
    { headers: { 'Content-Type': 'application/json-patch+json' } },
  );
  return id;
}

export async function previewMaterialModelSync(
  id: string,
): Promise<MaterialModelSyncPreview> {
  const { materialModelSyncPreview } = await epsGraphql<{
    materialModelSyncPreview: MaterialModelSyncPreview;
  }>(
    `query MaterialModelSyncPreview($id: UUID!) {
      materialModelSyncPreview(id: $id) {
        materialId preservedOverrides changedFields modelUpdatedAt
        currentSnapshot { ...SnapshotFields }
        proposedSnapshot { ...SnapshotFields }
      }
    }
    fragment SnapshotFields on MaterialModelSnapshotDto {
      id code name groupId description externalCodes manufacturer unit
      unitPriceDefault requiresInspection inspectionIntervalValue
      inspectionIntervalUnit skipInitialInspection
      useGroupSafetyInspectionChecklist hiddenSpecificationIds capturedAt
      linkedCodes { label value }
      specifications { id dataType name isList isPublic values valueLabels }
      customSpecifications { id dataType name isList isPublic values valueLabels }
      safetyInspectionChecklist { id name criteria { id content detail } }
      publicDisplaySettings { basicInfo specifications safetyInspection }
      images { id fileId externalUrl sortOrder isCover }
    }`,
    { id },
  );
  return materialModelSyncPreview;
}

export async function applyMaterialModelSync(
  id: string,
  expectedVersion: number,
  expectedModelUpdatedAt: string,
): Promise<string> {
  await epsApi.post(`/materials/${id}/model-sync`, {
    expectedVersion,
    expectedModelUpdatedAt,
  });
  return id;
}

export async function updateMaterialAvailability(
  id: string,
  isActive: boolean,
): Promise<Pick<Material, 'id' | 'isActive' | 'updatedAt' | 'version'>> {
  const material = await patchEps<EpsRecord<Material>>(`/materials/${id}`, {
    isActive,
  });
  return {
    id: material.id,
    isActive: material.isActive,
    version: material.version,
    updatedAt: getEpsUpdatedAt(material),
  };
}

export async function deleteMaterials(materials: Material[]): Promise<void> {
  const results = await Promise.allSettled(
    materials.map(({ id }) => epsApi.delete(`/materials/${id}`)),
  );
  const failure = results.find(
    (result): result is PromiseRejectedResult => result.status === 'rejected',
  );
  if (failure) throw failure.reason;
}

export async function loadMaterialHistory(
  materialId: string,
  signal?: AbortSignal,
): Promise<MaterialHistoryEntry[]> {
  const { materialHistory } = await epsGraphql<{
    materialHistory: MaterialHistoryEntry[];
  }>(
    `query MaterialHistory($materialId: UUID!) {
      materialHistory(materialId: $materialId) {
        id materialId actorUserId actorDisplayName action note
        fromState toState createdAt
      }
    }`,
    { materialId },
    signal,
  );
  return materialHistory;
}
