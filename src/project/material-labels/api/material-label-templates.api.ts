import {
  epsApi,
  epsGraphql,
  getEpsSignedFileUrl,
  getEpsUpdatedAt,
  loadAllEpsNodes,
  patchEps,
  uploadEpsFile,
  type EpsRecord,
} from '@/features/eps/api/eps-api-client';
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

export async function downloadMaterialLabelLbxBuffer(
  fileId: string,
  signal?: AbortSignal,
): Promise<ArrayBuffer> {
  const signedUrl = await getEpsSignedFileUrl(fileId);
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

// Giới hạn mỗi lần gọi của BE.
const MAX_PREFERENCE_IDS = 200;
const MAX_PRINT_SNAPSHOT_IDS = 100;

function toBatches<T>(items: T[], size: number): T[][] {
  return Array.from({ length: Math.ceil(items.length / size) }, (_, index) =>
    items.slice(index * size, (index + 1) * size),
  );
}

export async function loadMaterialLabelTemplatePreferences(
  materialIds: string[],
  signal?: AbortSignal,
): Promise<MaterialLabelTemplatePreference[]> {
  const batches = await Promise.all(
    toBatches(materialIds, MAX_PREFERENCE_IDS).map((ids) =>
      epsGraphql<{
        materialLabelPreferences: MaterialLabelTemplatePreference[];
      }>(
        `query ($materialIds: [UUID!]!) {
          materialLabelPreferences(materialIds: $materialIds) {
            materialId templateId lastPrintedAt
          }
        }`,
        { materialIds: ids },
        signal,
      ),
    ),
  );
  return batches.flatMap((batch) => batch.materialLabelPreferences);
}

export async function loadMaterialLabelPrintSnapshot(
  materialId: string,
  signal?: AbortSignal,
): Promise<MaterialLabelPrintSnapshot | null> {
  const { materialLastPrintedLabel } = await epsGraphql<{
    materialLastPrintedLabel: MaterialLabelPrintSnapshot | null;
  }>(
    `query ($materialId: UUID!) {
      materialLastPrintedLabel(materialId: $materialId) {
        materialId templateId templateSnapshot previewSvg lastPrintedAt
      }
    }`,
    { materialId },
    signal,
  );
  return materialLastPrintedLabel;
}

/** Trên 100 vật tư thì ghi theo từng đợt; mỗi đợt BE ghi nguyên khối. */
export async function saveMaterialLabelTemplatePreferences(
  materialIds: string[],
  template: MaterialLabelTemplate,
  previews: Record<string, string>,
): Promise<void> {
  for (const ids of toBatches(materialIds, MAX_PRINT_SNAPSHOT_IDS)) {
    await epsApi.post('/material-label-print-snapshots', {
      materialIds: ids,
      templateId: template.id,
      templateSnapshot: template,
      materialPreviews: Object.fromEntries(ids.map((id) => [id, previews[id]])),
    });
  }
}
