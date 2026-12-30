import {
  epsApi,
  epsGraphql,
  getEpsUpdatedAt,
  loadAllEpsNodes,
  patchEps,
  uploadEpsFile,
  type EpsRecord,
} from '@/features/eps/api/eps-api-client';
import { toEpsInspectionConfig } from '@/project/material-safety-inspections/api/safety-inspection-type-configs.api';
import {
  fromEpsChecklist,
  type EpsChecklistGroup,
} from '@/project/material-safety-inspections/model/safety-inspection-checklist';
import type { SaveSafetyInspectionTypeConfigInput } from '@/project/material-safety-inspections/model/safety-inspection-type-config';
import { normalizeLinkedCodes } from '@/project/materials/model/linked-code';
import { normalizeMaterialAssetType } from '@/project/materials/model/material-asset-type';
import {
  DEFAULT_MATERIAL_PUBLIC_DISPLAY_SETTINGS,
  type MaterialGroupModelCounts,
  type MaterialModel,
  type MaterialModelFilterSummary,
  type MaterialModelFormValues,
  type MaterialModelImage,
  type MaterialModelImageDraft,
  type MaterialPublicDisplaySettings,
} from '../model/material-model';

/** Bucket Supabase của ảnh mẫu, còn dùng ở các luồng vật tư chưa chuyển sang BE. */
export const MATERIAL_MODEL_IMAGES_BUCKET = 'material-model-images';

export interface BulkMaterialModelCreateResult {
  rowNumber: number;
  code: string;
  success: boolean;
  id: string | null;
  error: string | null;
}

type EpsMaterialModel = Omit<
  EpsRecord<MaterialModel>,
  | 'assetType'
  | 'images'
  | 'imageUrl'
  | 'externalCodes'
  | 'safetyInspectionChecklist'
> & {
  assetType: string | null;
  images: Array<Omit<MaterialModelImage, 'storagePath'>>;
  safetyInspectionChecklist: EpsChecklistGroup[];
};

const MATERIAL_MODELS_QUERY = `
  query MaterialModels($first: Int, $after: String) {
    materialModels(first: $first, after: $after) {
      nodes {
        id
        code
        name
        groupId
        assetType
        manufacturer
        unit
        unitPriceDefault
        images { id fileId externalUrl url sortOrder isCover }
        description
        linkedCodes { label value }
        requiresInspection
        hasActiveSafetyInspection
        inspectionIntervalValue
        inspectionIntervalUnit
        skipInitialInspection
        useGroupSafetyInspectionChecklist
        specifications { id dataType name isList isPublic values valueLabels }
        effectiveSpecifications {
          id dataType name isList isPublic values valueLabels
        }
        safetyInspectionChecklist { id name criteria { id content detail } }
        publicDisplaySettings { basicInfo specifications safetyInspection }
        isActive
        createdAt
        updatedAt
      }
      pageInfo { hasNextPage endCursor }
    }
  }
`;

export async function loadMaterialModels(
  signal?: AbortSignal,
): Promise<MaterialModel[]> {
  const nodes = await loadAllEpsNodes<EpsMaterialModel>(
    MATERIAL_MODELS_QUERY,
    {},
    signal,
  );
  return nodes.map((model) => ({
    ...model,
    assetType: normalizeMaterialAssetType(model.assetType),
    images: model.images.map((image) => ({ ...image, storagePath: null })),
    imageUrl: model.images.find((image) => image.isCover)?.url ?? null,
    externalCodes: model.linkedCodes.map((code) => code.value),
    safetyInspectionChecklist: fromEpsChecklist(
      model.safetyInspectionChecklist,
    ),
    updatedAt: getEpsUpdatedAt(model),
  }));
}

export async function loadMaterialModelFilterSummary(
  filters: { search?: string; groupId?: string; groupIds?: string[] } = {},
  signal?: AbortSignal,
): Promise<MaterialModelFilterSummary> {
  const { materialModelFilterSummary } = await epsGraphql<{
    materialModelFilterSummary: MaterialModelFilterSummary;
  }>(
    `query ($search: String, $groupIds: [UUID!]) {
      materialModelFilterSummary(search: $search, groupIds: $groupIds) {
        total active inactive requiresInspection notRequiresInspection
      }
    }`,
    {
      search: filters.search?.trim() || null,
      groupIds:
        filters.groupIds ?? (filters.groupId ? [filters.groupId] : null),
    },
    signal,
  );
  return materialModelFilterSummary;
}

export async function loadMaterialGroupModelCounts(
  signal?: AbortSignal,
): Promise<MaterialGroupModelCounts> {
  const { materialGroupModelCounts } = await epsGraphql<{
    materialGroupModelCounts: MaterialGroupModelCounts;
  }>('{ materialGroupModelCounts { counts total } }', undefined, signal);
  return materialGroupModelCounts;
}

function toEpsMaterialModel(values: MaterialModelFormValues) {
  return {
    code: values.code.trim() || null,
    name: values.name.trim(),
    groupId: values.groupId,
    assetType: normalizeMaterialAssetType(values.assetType),
    description: values.description.trim() || null,
    manufacturer: values.manufacturer.trim() || null,
    unit: values.unit.trim() || null,
    unitPriceDefault: values.unitPriceDefault,
    linkedCodes: normalizeLinkedCodes(values.linkedCodes),
    requiresInspection: values.requiresInspection,
    inspectionIntervalValue: values.inspectionIntervalValue,
    inspectionIntervalUnit: values.inspectionIntervalUnit,
    skipInitialInspection: values.skipInitialInspection,
    useGroupSafetyInspectionChecklist: values.useGroupSafetyInspectionChecklist,
    specifications: values.specifications,
    safetyInspectionChecklist: values.safetyInspectionChecklist,
  };
}

async function toEpsMaterialModelWithRelations(
  values: MaterialModelFormValues,
  images: MaterialModelImageDraft[],
  publicDisplaySettings: MaterialPublicDisplaySettings,
  inspectionConfigs: SaveSafetyInspectionTypeConfigInput[],
) {
  const imagePayload = [];
  for (const image of images) {
    const fileId = image.file
      ? (await uploadEpsFile(image.file, 'material-model-image')).id
      : (image.fileId ?? null);
    imagePayload.push({
      fileId,
      externalUrl: fileId ? null : (image.externalUrl ?? null),
      isCover: image.isCover,
    });
  }
  return {
    ...toEpsMaterialModel(values),
    images: imagePayload,
    publicDisplaySettings,
    inspectionConfigs: inspectionConfigs.map(toEpsInspectionConfig),
  };
}

export async function createMaterialModel(
  values: MaterialModelFormValues,
  images: MaterialModelImageDraft[],
  publicDisplaySettings: MaterialPublicDisplaySettings = DEFAULT_MATERIAL_PUBLIC_DISPLAY_SETTINGS,
  inspectionConfigs: SaveSafetyInspectionTypeConfigInput[] = [],
): Promise<string> {
  const model = await epsApi.post<{ id: string }>(
    '/material-models',
    await toEpsMaterialModelWithRelations(
      values,
      images,
      publicDisplaySettings,
      inspectionConfigs,
    ),
  );
  return model.id;
}

export function createMaterialModelsBulk(
  values: MaterialModelFormValues[],
): Promise<BulkMaterialModelCreateResult[]> {
  return epsApi.post('/material-models/bulk', {
    items: values.map(toEpsMaterialModel),
  });
}

export async function updateMaterialModel(
  id: string,
  values: MaterialModelFormValues,
  images: MaterialModelImageDraft[],
  publicDisplaySettings: MaterialPublicDisplaySettings,
  inspectionConfigs: SaveSafetyInspectionTypeConfigInput[] = [],
): Promise<void> {
  await patchEps(
    `/material-models/${id}`,
    await toEpsMaterialModelWithRelations(
      values,
      images,
      publicDisplaySettings,
      inspectionConfigs,
    ),
  );
}

export async function updateMaterialModelLinkedCodes(
  id: string,
  linkedCodes: MaterialModelFormValues['linkedCodes'],
): Promise<void> {
  await patchEps(`/material-models/${id}`, {
    linkedCodes: normalizeLinkedCodes(linkedCodes),
  });
}

export async function updateMaterialModelAvailability(
  id: string,
  isActive: boolean,
): Promise<Pick<MaterialModel, 'id' | 'isActive' | 'updatedAt'>> {
  const model = await patchEps<EpsRecord<MaterialModel>>(
    `/material-models/${id}`,
    { isActive },
  );
  return {
    id: model.id,
    isActive: model.isActive,
    updatedAt: getEpsUpdatedAt(model),
  };
}

export async function deleteMaterialModel(id: string): Promise<void> {
  await epsApi.delete(`/material-models/${id}`);
}
