import { getEpsSignedFileUrl } from '@/features/eps/api/eps-api-client';
import {
  createCustomFileFolder,
  deleteFileManagerItem,
  listFileFolders,
  listFileManagerItems,
  uploadFileToFolder,
} from '@/project/files/api/file-manager.api';
import type { FileManagerItem } from '@/project/files/model/file-manager';
import type { ApiError } from '@/types/api.types';
import { toAbsoluteUrl } from '@/lib/helpers';
import {
  MAX_SPREADSHEET_FILE_BYTES,
  readXlsxFile,
  SpreadsheetError,
  type SpreadsheetWorkbook,
} from '@/lib/spreadsheets/xlsx';

export const SPREADSHEET_TEMPLATE_FOLDER_NAME = 'Biểu mẫu Excel';
export const SPREADSHEET_TEMPLATE_MIME_TYPE =
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
export const BUNDLED_SPREADSHEET_TEMPLATE_PREFIX = 'bundled:';

export const SPREADSHEET_TEMPLATE_DEFINITIONS = {
  materialsImport: {
    key: 'materialsImport',
    fileName: 'thiet-bi-nhap.xlsx',
    bundledPath: '/templates/thiet-bi-nhap.xlsx',
    folderName: 'Nhập thiết bị',
    titleMessageId: 'settings.spreadsheetTemplates.materialsImport',
  },
  materialsExport: {
    key: 'materialsExport',
    fileName: 'thiet-bi-xuat.xlsx',
    bundledPath: '/templates/thiet-bi-xuat.xlsx',
    folderName: 'Xuất thiết bị',
    titleMessageId: 'settings.spreadsheetTemplates.materialsExport',
  },
  safetyInspectionImport: {
    key: 'safetyInspectionImport',
    fileName: 'phieu-kiem-dinh-nhap.xlsx',
    bundledPath: '/templates/phieu-kiem-dinh-nhap.xlsx',
    folderName: 'Nhập phiếu kiểm định',
    titleMessageId: 'settings.spreadsheetTemplates.safetyInspectionImport',
  },
  safetyInspectionExport: {
    key: 'safetyInspectionExport',
    fileName: 'phieu-kiem-dinh-xuat.xlsx',
    bundledPath: '/templates/phieu-kiem-dinh-xuat.xlsx',
    folderName: 'Xuất phiếu kiểm định',
    titleMessageId: 'settings.spreadsheetTemplates.safetyInspectionExport',
  },
  safetyInspectionReport: {
    key: 'safetyInspectionReport',
    fileName: 'kiem-dinh-thiet-bi-an-toan.xlsx',
    bundledPath: '/templates/kiem-dinh-thiet-bi-an-toan.xlsx',
    folderName: 'Xuất báo cáo kiểm định',
    titleMessageId: 'settings.spreadsheetTemplates.safetyInspectionReport',
  },
} as const;

export type SpreadsheetTemplateKey =
  keyof typeof SPREADSHEET_TEMPLATE_DEFINITIONS;

function isTemplateFileName(key: SpreadsheetTemplateKey, fileName: string) {
  const definition = SPREADSHEET_TEMPLATE_DEFINITIONS[key];
  return definition.fileName.toLowerCase() === fileName.toLowerCase();
}

function isTemplateFolderName(key: SpreadsheetTemplateKey, folderName: string) {
  return SPREADSHEET_TEMPLATE_DEFINITIONS[key].folderName === folderName;
}

export interface SpreadsheetTemplateSummary {
  id: string;
  key: SpreadsheetTemplateKey;
  fileName: string;
  updatedAt: Date | null;
  isBundled: boolean;
}

export interface SpreadsheetTemplate extends SpreadsheetTemplateSummary {
  workbook: SpreadsheetWorkbook;
  sourceBlob: Blob;
}

interface SpreadsheetTemplateFile extends SpreadsheetTemplateSummary {
  blob: Blob;
}

function bundledTemplateId(key: SpreadsheetTemplateKey) {
  return `${BUNDLED_SPREADSHEET_TEMPLATE_PREFIX}${key}`;
}

function getBundledTemplateSummary(
  key: SpreadsheetTemplateKey,
): SpreadsheetTemplateSummary {
  return {
    id: bundledTemplateId(key),
    key,
    fileName: SPREADSHEET_TEMPLATE_DEFINITIONS[key].fileName,
    updatedAt: null,
    isBundled: true,
  };
}

async function findFolderId(parentId: string | null, name: string) {
  const folders = await listFileFolders();
  return folders.find(
    (folder) => folder.parentId === parentId && folder.name === name,
  )?.id;
}

async function ensureFolderId(parentId: string | null, name: string) {
  const existingId = await findFolderId(parentId, name);
  if (existingId) return existingId;

  try {
    return (await createCustomFileFolder(parentId, name)).id;
  } catch (error) {
    // Người khác vừa tạo cùng thư mục thì dùng luôn.
    const createdId = await findFolderId(parentId, name).catch(() => undefined);
    if (createdId) return createdId;
    throw error;
  }
}

async function listSharedTemplateItems(
  key: SpreadsheetTemplateKey,
): Promise<FileManagerItem[]> {
  const rootFolderId = await findFolderId(
    null,
    SPREADSHEET_TEMPLATE_FOLDER_NAME,
  );
  if (!rootFolderId) return [];

  const rootItems = await listFileManagerItems(rootFolderId);
  const categoryFolder = rootItems.find(
    (item) => item.kind === 'folder' && isTemplateFolderName(key, item.name),
  );
  const categoryItems = categoryFolder
    ? await listFileManagerItems(categoryFolder.id)
    : [];
  const legacyItems = rootItems.filter(
    (item) => item.kind === 'file' && isTemplateFileName(key, item.name),
  );
  const categoryFiles = categoryItems.filter(
    (item) => item.kind === 'file' && item.name.toLowerCase().endsWith('.xlsx'),
  );
  const itemsById = new Map<string, FileManagerItem>();
  for (const item of [...legacyItems, ...categoryFiles]) {
    itemsById.set(item.id, item);
  }

  return [...itemsById.values()].sort(
    (left, right) =>
      right.modifiedAt.getTime() - left.modifiedAt.getTime() ||
      left.name.localeCompare(right.name, 'vi'),
  );
}

export async function listSpreadsheetTemplates(
  key: SpreadsheetTemplateKey,
): Promise<SpreadsheetTemplateSummary[]> {
  let sharedItems: FileManagerItem[] = [];
  try {
    sharedItems = await listSharedTemplateItems(key);
  } catch (error) {
    // Không có quyền kho tệp thì vẫn dùng được biểu mẫu mặc định.
    const { status } = error as ApiError;
    if (status !== 401 && status !== 403) throw error;
  }
  const sharedTemplates = sharedItems.map((item) => ({
    id: item.id,
    key,
    fileName: item.name,
    updatedAt: item.modifiedAt,
    isBundled: false,
  }));

  return [...sharedTemplates, getBundledTemplateSummary(key)];
}

async function loadBundledTemplateFile(
  key: SpreadsheetTemplateKey,
): Promise<SpreadsheetTemplateFile> {
  const definition = SPREADSHEET_TEMPLATE_DEFINITIONS[key];
  const response = await fetch(toAbsoluteUrl(definition.bundledPath), {
    cache: 'no-store',
  });
  if (!response.ok) {
    throw new Error('Không tải được biểu mẫu Excel mặc định.');
  }

  return {
    ...getBundledTemplateSummary(key),
    blob: await response.blob(),
  };
}

async function loadSpreadsheetTemplateFile(
  key: SpreadsheetTemplateKey,
  templateId?: string,
): Promise<SpreadsheetTemplateFile> {
  if (templateId === bundledTemplateId(key)) {
    return loadBundledTemplateFile(key);
  }
  const templates = await listSpreadsheetTemplates(key);
  const template = templateId
    ? templates.find((item) => item.id === templateId)
    : templates[0];
  if (!template) {
    throw new Error('Không tìm thấy biểu mẫu Excel cần tải.');
  }
  if (template.isBundled) return loadBundledTemplateFile(key);

  const response = await fetch(await getEpsSignedFileUrl(template.id));
  if (!response.ok) {
    throw new Error('Không tải được biểu mẫu Excel dùng chung.');
  }

  return {
    ...template,
    blob: await response.blob(),
  };
}

export async function loadSpreadsheetTemplate(
  key: SpreadsheetTemplateKey,
  templateId?: string,
): Promise<SpreadsheetTemplate> {
  const templateFile = await loadSpreadsheetTemplateFile(key, templateId);
  const file = new File([templateFile.blob], templateFile.fileName, {
    type: templateFile.blob.type || SPREADSHEET_TEMPLATE_MIME_TYPE,
  });
  const workbook = await readXlsxFile(file);
  return {
    id: templateFile.id,
    key: templateFile.key,
    fileName: templateFile.fileName,
    updatedAt: templateFile.updatedAt,
    isBundled: templateFile.isBundled,
    workbook,
    sourceBlob: templateFile.blob,
  };
}

export async function downloadSpreadsheetTemplateFile(
  key: SpreadsheetTemplateKey,
  templateId?: string,
): Promise<{ fileName: string; blob: Blob }> {
  const templateFile = await loadSpreadsheetTemplateFile(key, templateId);
  const file = new File([templateFile.blob], templateFile.fileName, {
    type: templateFile.blob.type || SPREADSHEET_TEMPLATE_MIME_TYPE,
  });
  await readXlsxFile(file);
  return {
    fileName: templateFile.fileName,
    blob: templateFile.blob,
  };
}

export async function saveSpreadsheetTemplate(input: {
  key: SpreadsheetTemplateKey;
  file: File;
}): Promise<void> {
  const { key, file } = input;
  if (!file.name.toLowerCase().endsWith('.xlsx')) {
    throw new SpreadsheetError('common.spreadsheets.errors.fileType');
  }
  if (file.size > MAX_SPREADSHEET_FILE_BYTES) {
    throw new SpreadsheetError('common.spreadsheets.errors.fileSize');
  }

  const workbook = await readXlsxFile(file);
  const preserveOriginalPackage =
    key === 'safetyInspectionImport' ||
    key === 'safetyInspectionExport' ||
    key === 'safetyInspectionReport';
  let normalizedFile = file;
  if (!preserveOriginalPackage) {
    const buffer = await workbook.xlsx.writeBuffer();
    if (buffer.byteLength > MAX_SPREADSHEET_FILE_BYTES) {
      throw new SpreadsheetError('common.spreadsheets.errors.fileSize');
    }
    normalizedFile = new File([buffer], file.name, {
      type: file.type || SPREADSHEET_TEMPLATE_MIME_TYPE,
      lastModified: file.lastModified,
    });
  }

  const rootFolderId = await ensureFolderId(
    null,
    SPREADSHEET_TEMPLATE_FOLDER_NAME,
  );
  const categoryFolderId = await ensureFolderId(
    rootFolderId,
    SPREADSHEET_TEMPLATE_DEFINITIONS[key].folderName,
  );
  const newFileId = await uploadFileToFolder(categoryFolderId, normalizedFile);

  const [uploadedItems, rootItems] = await Promise.all([
    listFileManagerItems(categoryFolderId),
    listFileManagerItems(rootFolderId),
  ]);
  const staleItems = [...uploadedItems, ...rootItems].filter(
    (item) =>
      item.kind === 'file' &&
      item.name.toLowerCase() === file.name.toLowerCase() &&
      item.id !== newFileId,
  );
  await Promise.allSettled(staleItems.map(deleteFileManagerItem));
}

export async function deleteSpreadsheetTemplate(
  key: SpreadsheetTemplateKey,
  templateId: string,
): Promise<void> {
  if (templateId.startsWith(BUNDLED_SPREADSHEET_TEMPLATE_PREFIX)) {
    throw new Error('Biểu mẫu mặc định tích hợp sẵn không thể xóa.');
  }

  const item = (await listSharedTemplateItems(key)).find(
    (candidate) => candidate.id === templateId,
  );
  if (!item) throw new Error('Không tìm thấy biểu mẫu Excel cần xóa.');
  await deleteFileManagerItem(item);
}
