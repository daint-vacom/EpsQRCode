import {
  epsApi,
  epsGraphql,
  getEpsUpdatedAt,
  loadAllEpsNodes,
  patchEps,
  uploadEpsFile,
  type EpsRecord,
} from '@/features/eps/api/eps-api-client';
import { assertSupabaseConfigured, supabaseApi } from '@/lib/supabase';
import type {
  MaterialLabelPrintSnapshot,
  MaterialLabelTemplate,
  MaterialLabelTemplateFilterSummary,
  MaterialLabelTemplateInput,
  MaterialLabelTemplatePreference,
} from '../model/material-label-template';

export const MAX_LBX_FILE_BYTES = 10 * 1024 * 1024;

export interface UploadedLbxFile {
  fileId: string;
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
  const uploaded = await uploadEpsFile(file, 'material-label-lbx');
  return {
    fileId: uploaded.id,
    fileName: uploaded.fileName,
    fileHash,
    fileSize: uploaded.size,
  };
}

/** Link tải sống 10 phút, dùng được cho plugin in không có cookie đăng nhập. */
export async function createMaterialLabelLbxSignedUrl(
  fileId: string,
): Promise<string> {
  const { url } = await epsApi.get<{ url: string }>(
    `/files/${fileId}/signed-url`,
  );
  return url;
}

export async function downloadMaterialLabelLbxBuffer(
  fileId: string,
  signal?: AbortSignal,
): Promise<ArrayBuffer> {
  const signedUrl = await createMaterialLabelLbxSignedUrl(fileId);
  const response = await fetch(signedUrl, { signal });
  if (!response.ok) {
    throw new Error(`Không tải được file mẫu nhãn (${response.status}).`);
  }
  return response.arrayBuffer();
}

const LABEL_TEMPLATES_QUERY = `
  query MaterialLabelTemplates($first: Int, $after: String) {
    materialLabelTemplates(first: $first, after: $after) {
      nodes {
        id
        name
        description
        widthMm
        heightMm
        tapeWidthMm
        lbxFileId
        lbxFileName
        lbxFileHash
        lbxFileSize
        lbxSchema
        isDefault
        isActive
        recommendedAssetTypes
        defaultAssetTypes
        recommendedGroupIds
        defaultGroupIds
        createdAt
        updatedAt
      }
      pageInfo { hasNextPage endCursor }
    }
  }
`;

export async function loadMaterialLabelTemplates(
  signal?: AbortSignal,
): Promise<MaterialLabelTemplate[]> {
  const nodes = await loadAllEpsNodes<EpsRecord<MaterialLabelTemplate>>(
    LABEL_TEMPLATES_QUERY,
    {},
    signal,
  );
  return nodes.map((template) => ({
    ...template,
    updatedAt: getEpsUpdatedAt(template),
  }));
}

export async function loadMaterialLabelTemplateFilterSummary(
  search = '',
  signal?: AbortSignal,
): Promise<MaterialLabelTemplateFilterSummary> {
  const { materialLabelTemplateFilterSummary } = await epsGraphql<{
    materialLabelTemplateFilterSummary: MaterialLabelTemplateFilterSummary;
  }>(
    `query ($search: String) {
      materialLabelTemplateFilterSummary(search: $search) {
        total active inactive default notDefault
      }
    }`,
    { search: search.trim() || null },
    signal,
  );
  return materialLabelTemplateFilterSummary;
}

/** BE tự lấy tên và dung lượng tệp theo `lbxFileId`. */
export async function saveMaterialLabelTemplate({
  id,
  lbxFileName: _lbxFileName,
  lbxFileSize: _lbxFileSize,
  ...values
}: MaterialLabelTemplateInput): Promise<MaterialLabelTemplate> {
  const template = await (id
    ? patchEps<EpsRecord<MaterialLabelTemplate>>(
        `/material-label-templates/${id}`,
        values,
      )
    : epsApi.post<EpsRecord<MaterialLabelTemplate>>(
        '/material-label-templates',
        values,
      ));
  return { ...template, updatedAt: getEpsUpdatedAt(template) };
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
