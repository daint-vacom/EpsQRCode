import { createSignedStorageUrl, uploadStorageObject } from '@/lib/storage';
import { assertSupabaseConfigured, supabaseApi } from '@/lib/supabase';
import type {
  MaterialLabelPrintSnapshot,
  MaterialLabelTemplate,
  MaterialLabelTemplateFilterSummary,
  MaterialLabelTemplateInput,
  MaterialLabelTemplatePreference,
} from '../model/material-label-template';

export const MATERIAL_LABEL_TEMPLATES_BUCKET = 'material-label-templates';
export const MAX_LBX_FILE_BYTES = 10 * 1024 * 1024;

type MaterialLabelTemplatesResponse = { items: MaterialLabelTemplate[] };

export interface UploadedLbxFile {
  storagePath: string;
  fileName: string;
  fileHash: string;
  fileSize: number;
}

async function request<T>(promise: Promise<unknown>): Promise<T> {
  return (await promise) as T;
}

export async function uploadMaterialLabelLbxFile(
  file: File,
  fileHash: string,
): Promise<UploadedLbxFile> {
  if (file.size > MAX_LBX_FILE_BYTES) {
    throw new Error('Dung lượng file .lbx vượt quá giới hạn 10 MB.');
  }
  const safeName = file.name.trim() || 'template.lbx';
  const hashSegment = fileHash.slice(0, 16) || crypto.randomUUID().slice(0, 12);
  const storagePath = `templates/${crypto.randomUUID()}-${hashSegment}.lbx`;
  const normalizedFile = new File([file], safeName, {
    type: 'application/octet-stream',
  });

  await uploadStorageObject({
    bucket: MATERIAL_LABEL_TEMPLATES_BUCKET,
    path: storagePath,
    file: normalizedFile,
    upsert: false,
  });

  return {
    storagePath,
    fileName: safeName,
    fileHash,
    fileSize: file.size,
  };
}

export async function createMaterialLabelLbxSignedUrl(
  storagePath: string,
  expiresInSeconds = 600,
): Promise<string> {
  return createSignedStorageUrl(
    MATERIAL_LABEL_TEMPLATES_BUCKET,
    storagePath,
    expiresInSeconds,
  );
}

export async function downloadMaterialLabelLbxBuffer(
  storagePath: string,
  signal?: AbortSignal,
): Promise<ArrayBuffer> {
  const signedUrl = await createMaterialLabelLbxSignedUrl(storagePath, 300);
  const response = await fetch(signedUrl, { signal });
  if (!response.ok) {
    throw new Error(`Không tải được file mẫu nhãn (${response.status}).`);
  }
  return response.arrayBuffer();
}

export async function loadMaterialLabelTemplates(
  signal?: AbortSignal,
): Promise<MaterialLabelTemplate[]> {
  assertSupabaseConfigured();
  const result = await request<MaterialLabelTemplatesResponse>(
    supabaseApi.post('/rpc/list_material_label_templates', {}, { signal }),
  );
  return result.items;
}

export async function loadMaterialLabelTemplateFilterSummary(
  search = '',
  signal?: AbortSignal,
): Promise<MaterialLabelTemplateFilterSummary> {
  assertSupabaseConfigured();
  return request(
    supabaseApi.post(
      '/rpc/get_material_label_template_filter_summary',
      { p_search: search.trim() || null },
      { signal },
    ),
  );
}

export async function saveMaterialLabelTemplate(
  input: MaterialLabelTemplateInput,
): Promise<MaterialLabelTemplate> {
  assertSupabaseConfigured();
  return request(
    supabaseApi.post('/rpc/save_material_label_template', {
      p_id: input.id,
      p_payload: {
        name: input.name,
        description: input.description,
        widthMm: input.widthMm,
        heightMm: input.heightMm,
        tapeWidthMm: input.tapeWidthMm,
        lbxStoragePath: input.lbxStoragePath,
        lbxFileName: input.lbxFileName,
        lbxFileHash: input.lbxFileHash,
        lbxFileSize: input.lbxFileSize,
        lbxSchema: input.lbxSchema,
        isDefault: input.isDefault,
        isActive: input.isActive,
        ...(input.recommendedAssetTypes !== undefined
          ? { recommendedAssetTypes: input.recommendedAssetTypes }
          : {}),
        ...(input.defaultAssetTypes !== undefined
          ? { defaultAssetTypes: input.defaultAssetTypes }
          : {}),
        ...(input.recommendedGroupIds !== undefined
          ? { recommendedGroupIds: input.recommendedGroupIds }
          : {}),
        ...(input.defaultGroupIds !== undefined
          ? { defaultGroupIds: input.defaultGroupIds }
          : {}),
      },
    }),
  );
}

export async function loadMaterialLabelTemplatePreferences(
  materialIds: string[],
  signal?: AbortSignal,
): Promise<MaterialLabelTemplatePreference[]> {
  assertSupabaseConfigured();
  return request(
    supabaseApi.post(
      '/rpc/list_material_label_template_preferences',
      { p_material_ids: materialIds },
      { signal },
    ),
  );
}

export async function loadMaterialLabelPrintSnapshot(
  materialId: string,
  signal?: AbortSignal,
): Promise<MaterialLabelPrintSnapshot | null> {
  assertSupabaseConfigured();
  return request(
    supabaseApi.post(
      '/rpc/get_material_last_label_print',
      { p_material_id: materialId },
      { signal },
    ),
  );
}

export async function saveMaterialLabelTemplatePreferences(
  materialIds: string[],
  template: MaterialLabelTemplate,
  previews: Record<string, string>,
): Promise<void> {
  assertSupabaseConfigured();
  await request(
    supabaseApi.post('/rpc/save_material_label_template_preferences', {
      p_material_ids: materialIds,
      p_template_id: template.id,
      p_template_snapshot: template,
      p_material_previews: previews,
    }),
  );
}
