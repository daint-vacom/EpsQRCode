import { epsGraphql } from '@/features/eps/api/eps-api-client';
import { MATERIAL_MODEL_IMAGES_BUCKET } from '@/project/material-models/api/material-models.api';
import {
  DEFAULT_MATERIAL_PUBLIC_DISPLAY_SETTINGS,
  normalizeMaterialSpecificationEntry,
  type MaterialPublicDisplaySettings,
} from '@/project/material-models/model/material-model';
import type { SaveSafetyInspectionTypeConfigInput } from '@/project/material-safety-inspections/model/safety-inspection-type-config';
import {
  createSignedStorageUrl,
  removeStorageObjects,
  uploadStorageObject,
} from '@/lib/storage';
import { assertSupabaseConfigured, supabaseApi } from '@/lib/supabase';
import { normalizeLinkedCodes } from '../model/linked-code';
import type {
  Material,
  MaterialFilterSummary,
  MaterialFormValues,
  MaterialGroupedListResult,
  MaterialGroupMaterialCounts,
  MaterialHistoryEntry,
  MaterialImage,
  MaterialImageDraft,
  MaterialListFilters,
  MaterialListResult,
  MaterialModelSyncPreview,
  MaterialPublicDetail,
  SaveMaterialInput,
} from '../model/material';
import type { MaterialQrTrackingMetric } from '../model/material-qr-tracking';

export const MATERIAL_IMAGES_BUCKET = 'material-images';

export interface BulkMaterialCreateResult {
  rowNumber: number;
  code: string;
  success: boolean;
  id: string | null;
  error: string | null;
}

interface MaterialImagePayload {
  storage_bucket: string | null;
  storage_path: string | null;
  external_url: string | null;
  sort_order: number;
  is_cover: boolean;
}

async function request<T>(promise: Promise<unknown>): Promise<T> {
  return (await promise) as T;
}

export async function resolveListMaterialImages(
  materials: readonly Material[],
): Promise<Material[]> {
  const modelImageUrls = new Map<string, Promise<string | null>>();
  const materialsWithOwnImagesOnly = materials.map((material) => ({
    ...material,
    images: (material.images ?? []).filter(
      (image) => image.storageBucket !== MATERIAL_MODEL_IMAGES_BUCKET,
    ),
    modelImages: [],
  }));
  return Promise.all(
    materialsWithOwnImagesOnly.map(async (material) => {
      let modelImageUrl = material.useModelImages
        ? modelImageUrls.get(material.modelId)
        : undefined;
      if (!modelImageUrl) {
        modelImageUrl = material.useModelImages
          ? material.modelImage?.externalUrl
            ? Promise.resolve(material.modelImage.externalUrl)
            : material.modelImage?.storagePath
              ? createSignedStorageUrl(
                  MATERIAL_MODEL_IMAGES_BUCKET,
                  material.modelImage.storagePath,
                  3600,
                ).catch(() => null)
              : Promise.resolve(null)
          : Promise.resolve(null);
        if (material.useModelImages) {
          modelImageUrls.set(material.modelId, modelImageUrl);
        }
      }
      const [resolvedMaterial, resolvedModelImageUrl] = await Promise.all([
        resolveMaterialImages(material, true, false),
        modelImageUrl,
      ]);
      return {
        ...resolvedMaterial,
        modelImageUrl: resolvedModelImageUrl,
      };
    }),
  );
}

export async function loadMaterials(
  filters: MaterialListFilters = {},
  signal?: AbortSignal,
  options: { resolveImages?: boolean } = {},
): Promise<MaterialListResult> {
  assertSupabaseConfigured();
  const result = await request<MaterialListResult>(
    supabaseApi.post('/rpc/list_materials', { p_filters: filters }, { signal }),
  );
  const items =
    options.resolveImages === false
      ? result.items.map((material) => ({
          ...material,
          images: material.images.filter(
            (image) => image.storageBucket !== MATERIAL_MODEL_IMAGES_BUCKET,
          ),
          modelImages: [],
        }))
      : await resolveListMaterialImages(result.items);
  return {
    ...result,
    items,
  };
}

export async function loadGroupedMaterials(
  filters: MaterialListFilters,
  signal?: AbortSignal,
): Promise<MaterialGroupedListResult> {
  assertSupabaseConfigured();
  const result = await request<MaterialGroupedListResult>(
    supabaseApi.post(
      '/rpc/list_materials_grouped',
      { p_filters: filters },
      { signal },
    ),
  );
  const modelImageUrls = new Map<string, Promise<string | null>>();
  return {
    ...result,
    items: await Promise.all(
      result.items.map(async (row) => {
        let imageUrl = modelImageUrls.get(row.modelId);
        if (!imageUrl) {
          imageUrl = row.modelImage?.externalUrl
            ? Promise.resolve(row.modelImage.externalUrl)
            : row.modelImage?.storagePath
              ? createSignedStorageUrl(
                  MATERIAL_MODEL_IMAGES_BUCKET,
                  row.modelImage.storagePath,
                  3600,
                )
              : Promise.resolve(null);
          modelImageUrls.set(row.modelId, imageUrl);
        }
        return { ...row, modelImageUrl: await imageUrl };
      }),
    ),
  };
}

export async function loadMaterialFilterSummary(
  filters: Pick<
    MaterialListFilters,
    | 'search'
    | 'status'
    | 'groupIds'
    | 'modelIds'
    | 'assetTypes'
    | 'statuses'
    | 'scanStates'
    | 'updatedFrom'
    | 'updatedTo'
  > = {},
  signal?: AbortSignal,
): Promise<MaterialFilterSummary> {
  assertSupabaseConfigured();
  return request<MaterialFilterSummary>(
    supabaseApi.post(
      '/rpc/get_material_filter_summary',
      { p_filters: filters },
      { signal },
    ),
  );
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
  filters: Pick<
    MaterialListFilters,
    'search' | 'status' | 'ownerPartyId' | 'groupIds'
  > = {},
  signal?: AbortSignal,
): Promise<MaterialFilterSummary> {
  assertSupabaseConfigured();
  return request<MaterialFilterSummary>(
    supabaseApi.post(
      '/rpc/get_material_qr_tracking_filter_summary',
      { p_filters: filters },
      { signal },
    ),
  );
}

export async function loadMaterialQrTrackingMetrics(
  materialIds: string[],
  signal?: AbortSignal,
): Promise<MaterialQrTrackingMetric[]> {
  assertSupabaseConfigured();
  const uniqueMaterialIds = [...new Set(materialIds)];
  const metrics = await request<MaterialQrTrackingMetric[]>(
    supabaseApi.post(
      '/rpc/list_material_qr_tracking',
      { p_material_ids: uniqueMaterialIds },
      { signal },
    ),
  );
  const metricIds = new Set(metrics.map((metric) => metric.materialId));
  if (metricIds.size !== uniqueMaterialIds.length) {
    throw new Error(
      'Không tải đủ thông tin theo dõi mã QR cho trang hiện tại.',
    );
  }
  return metrics;
}

export async function recordMaterialQrScan(
  materialId: string,
): Promise<boolean> {
  assertSupabaseConfigured();
  return request<boolean>(
    supabaseApi.post('/rpc/record_material_qr_scan', { p_id: materialId }),
  );
}

export async function createMaterialsBulk(
  values: MaterialFormValues[],
): Promise<BulkMaterialCreateResult[]> {
  assertSupabaseConfigured();
  const rows = await request<BulkMaterialCreateResult[]>(
    supabaseApi.post('/rpc/create_materials_bulk', {
      p_items: values.map((item) => ({
        ...item,
        specificationOverrideLabels: item.specificationOverrideLabels ?? {},
        images: [],
      })),
    }),
  );
  return rows;
}

export async function loadMaterial(
  id: string,
  signal?: AbortSignal,
): Promise<Material> {
  assertSupabaseConfigured();
  return resolveMaterialImages(
    await request<Material>(
      supabaseApi.post('/rpc/get_material', { p_id: id }, { signal }),
    ),
  );
}

export async function loadPublicMaterialDetail(
  id: string,
  signal?: AbortSignal,
): Promise<MaterialPublicDetail | null> {
  assertSupabaseConfigured();
  const detail = await request<MaterialPublicDetail | null>(
    supabaseApi.post(
      '/rpc/get_material_public_detail',
      { p_id: id },
      { signal },
    ),
  );
  if (!detail?.basicInfo) return detail;

  const images = await Promise.all(
    detail.basicInfo.images.map(async (image) => ({
      ...image,
      url:
        image.externalUrl ??
        (image.storageBucket && image.storagePath
          ? await createSignedStorageUrl(
              image.storageBucket,
              image.storagePath,
              300,
            ).catch(() => '')
          : ''),
    })),
  );

  return {
    ...detail,
    basicInfo: { ...detail.basicInfo, images },
  };
}

async function resolveMaterialImages(
  material: Material,
  coverOnly = false,
  resolveModelGallery = true,
): Promise<Material> {
  const images = await Promise.all(
    material.images
      .filter((image) => image.storageBucket !== MATERIAL_MODEL_IMAGES_BUCKET)
      .map(async (image) => {
        if (coverOnly && !image.isCover) return { ...image, url: '' };
        return {
          ...image,
          url:
            image.externalUrl ??
            (image.storageBucket && image.storagePath
              ? await createSignedStorageUrl(
                  image.storageBucket,
                  image.storagePath,
                  3600,
                )
              : ''),
        };
      }),
  );
  const modelImages = resolveModelGallery
    ? await Promise.all(
        material.modelImages.map(async (image) => ({
          ...image,
          storageBucket: MATERIAL_MODEL_IMAGES_BUCKET,
          url:
            image.externalUrl ??
            (image.storagePath
              ? await createSignedStorageUrl(
                  MATERIAL_MODEL_IMAGES_BUCKET,
                  image.storagePath,
                  3600,
                ).catch(() => '')
              : ''),
        })),
      )
    : [];
  return { ...material, images, modelImages };
}

function safeFileName(fileName: string) {
  return fileName.replace(/[^a-zA-Z0-9._-]+/g, '-').slice(-120) || 'image';
}

async function uploadMaterialImage(
  file: File,
  ownerPartyId: string,
): Promise<string> {
  const path = `parties/${ownerPartyId || 'unassigned'}/objects/${crypto.randomUUID()}/${safeFileName(file.name)}`;
  await uploadStorageObject({
    bucket: MATERIAL_IMAGES_BUCKET,
    path,
    file,
  });
  return path;
}

export async function saveMaterial(
  id: string | null,
  expectedVersion: number | null,
  values: MaterialFormValues,
  images: MaterialImageDraft[],
  previousImages: MaterialImage[],
  publicDisplaySettings: MaterialPublicDisplaySettings = DEFAULT_MATERIAL_PUBLIC_DISPLAY_SETTINGS,
  publicSpecificationSettings: Record<string, boolean> = {},
  inspectionConfigs: SaveSafetyInspectionTypeConfigInput[] = [],
  handoverId: string | null = null,
): Promise<string> {
  assertSupabaseConfigured();
  if (handoverId && !id) {
    throw new Error('An existing material is required for handover editing');
  }
  const uploadedPaths: string[] = [];

  try {
    const imagePayload: MaterialImagePayload[] = [];
    const imageOwnerPartyId =
      values.ownerSnapshot?.kind === 'other'
        ? (values.ownerSnapshot.scopePartyId ?? '')
        : values.ownerPartyId;
    for (const [sortOrder, image] of images.entries()) {
      const storageBucket = image.file
        ? MATERIAL_IMAGES_BUCKET
        : (image.storageBucket ?? null);
      const storagePath = image.file
        ? await uploadMaterialImage(
            image.file,
            imageOwnerPartyId || values.ownerSnapshot?.scopePartyId || '',
          )
        : (image.storagePath ?? null);
      if (image.file && storagePath) uploadedPaths.push(storagePath);
      imagePayload.push({
        storage_bucket: storagePath ? storageBucket : null,
        storage_path: storagePath,
        external_url: storagePath ? null : (image.externalUrl ?? null),
        sort_order: sortOrder,
        is_cover: image.isCover,
      });
    }

    const savedId = await request<string>(
      supabaseApi.post(
        handoverId
          ? '/rpc/save_handover_material_with_safety_inspection_type_configs'
          : '/rpc/save_material_with_safety_inspection_type_configs',
        {
          ...(handoverId ? { p_handover_id: handoverId } : {}),
          p_id: id,
          p_expected_version: expectedVersion,
          p_values: {
            ...values,
            ...(values.customSpecifications !== undefined
              ? {
                  customSpecifications: values.customSpecifications.map(
                    normalizeMaterialSpecificationEntry,
                  ),
                }
              : {}),
            specificationOverrideLabels:
              values.specificationOverrideLabels ?? {},
            hiddenSpecificationIds: values.hiddenSpecificationIds ?? [],
            images: imagePayload,
          },
          p_public_display_settings: publicDisplaySettings,
          p_public_specification_settings: publicSpecificationSettings,
          p_linked_codes: normalizeLinkedCodes(values.linkedCodes ?? []),
          p_inspection_configs: inspectionConfigs.map(
            ({
              typeId,
              removed,
              catalogTypeId,
              typeName,
              checklist,
              intervalValue,
              intervalUnit,
              enabled,
              startsOn,
            }) => ({
              typeId,
              catalogTypeId,
              typeName,
              checklist,
              checklistMode: removed ? 'remove' : 'replace',
              intervalValue,
              intervalUnit,
              enabled,
              startsOn,
            }),
          ),
        },
      ),
    );

    const retainedPaths = new Set(
      imagePayload
        .filter((image) => image.storage_bucket === MATERIAL_IMAGES_BUCKET)
        .map((image) => image.storage_path)
        .filter((path): path is string => path !== null),
    );
    const removedPaths = previousImages
      .filter((image) => image.storageBucket === MATERIAL_IMAGES_BUCKET)
      .map((image) => image.storagePath)
      .filter(
        (path): path is string => path !== null && !retainedPaths.has(path),
      );
    if (removedPaths.length > 0) {
      await removeStorageObjects(MATERIAL_IMAGES_BUCKET, removedPaths).catch(
        () => undefined,
      );
    }
    return savedId;
  } catch (error) {
    if (uploadedPaths.length > 0) {
      await removeStorageObjects(MATERIAL_IMAGES_BUCKET, uploadedPaths).catch(
        () => undefined,
      );
    }
    throw error;
  }
}

export function saveHandoverMaterial(
  handoverId: string,
  input: SaveMaterialInput,
): Promise<string> {
  if (!input.id) {
    throw new Error('An existing material is required for handover editing');
  }
  return saveMaterial(
    input.id,
    input.expectedVersion,
    input.values,
    input.images,
    input.previousImages,
    input.publicDisplaySettings,
    input.publicSpecificationSettings,
    input.inspectionConfigs,
    handoverId,
  );
}

export async function previewMaterialModelSync(
  id: string,
): Promise<MaterialModelSyncPreview> {
  assertSupabaseConfigured();
  return request(
    supabaseApi.post('/rpc/preview_material_model_sync', { p_id: id }),
  );
}

export async function applyMaterialModelSync(
  id: string,
  expectedVersion: number,
  expectedModelUpdatedAt: string,
): Promise<string> {
  assertSupabaseConfigured();
  return request(
    supabaseApi.post('/rpc/apply_material_model_sync', {
      p_id: id,
      p_expected_version: expectedVersion,
      p_expected_model_updated_at: expectedModelUpdatedAt,
    }),
  );
}

export async function updateMaterialAvailability(
  id: string,
  isActive: boolean,
): Promise<Pick<Material, 'id' | 'isActive' | 'updatedAt' | 'version'>> {
  assertSupabaseConfigured();
  return request<Pick<Material, 'id' | 'isActive' | 'updatedAt' | 'version'>>(
    supabaseApi.post('/rpc/set_material_availability', {
      p_id: id,
      p_is_active: isActive,
    }),
  );
}

export async function deleteMaterial(material: Material): Promise<void> {
  assertSupabaseConfigured();
  await request(
    supabaseApi.post('/rpc/delete_material', { p_id: material.id }),
  );
  const imagePaths = material.images
    .filter((image) => image.storageBucket === MATERIAL_IMAGES_BUCKET)
    .map((image) => image.storagePath)
    .filter((path): path is string => Boolean(path));
  if (imagePaths.length > 0) {
    await removeStorageObjects(MATERIAL_IMAGES_BUCKET, imagePaths).catch(
      () => undefined,
    );
  }
}

export async function deleteMaterials(materials: Material[]): Promise<void> {
  const results = await Promise.allSettled(materials.map(deleteMaterial));
  const failure = results.find(
    (result): result is PromiseRejectedResult => result.status === 'rejected',
  );
  if (failure) throw failure.reason;
}

export async function loadMaterialHistory(
  materialId: string,
  signal?: AbortSignal,
): Promise<MaterialHistoryEntry[]> {
  assertSupabaseConfigured();
  return request(
    supabaseApi.post(
      '/rpc/list_material_history',
      { p_material_id: materialId },
      { signal },
    ),
  );
}
