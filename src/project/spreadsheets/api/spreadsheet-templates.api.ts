import {
  createCustomFileFolder,
  deleteFileManagerItem,
  listFileFolders,
  listFileManagerItems,
  loadFileStorageReference,
  uploadFilesToFolder,
} from '@/project/files/api/file-manager.api';
import type {
  FileFolder,
  FileManagerItem,
} from '@/project/files/model/file-manager';
import { toAbsoluteUrl } from '@/lib/helpers';
import {
  MAX_SPREADSHEET_FILE_BYTES,
  readXlsxFile,
  SpreadsheetError,
  type SpreadsheetWorkbook,
} from '@/lib/spreadsheets/xlsx';
import { createSignedStorageUrl } from '@/lib/storage';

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

async function findTemplateFolder(): Promise<FileFolder | null> {
  const folders = await listFileFolders();
  return (
    folders.find(
      (folder) =>
        folder.parentId === null &&
        folder.folderType === 'custom' &&
        folder.name === SPREADSHEET_TEMPLATE_FOLDER_NAME,
    ) ?? null
  );
}

async function ensureTemplateFolder(userId: string) {
  const existingFolder = await findTemplateFolder();
  if (existingFolder) return existingFolder;

  try {
    await createCustomFileFolder(
      null,
      SPREADSHEET_TEMPLATE_FOLDER_NAME,
      userId,
    );
  } catch (error) {
    const folderAfterCreate = await findTemplateFolder().catch(() => null);
    if (folderAfterCreate) return folderAfterCreate;
    throw error;
  }

  const createdFolder = await findTemplateFolder();
  if (!createdFolder) {
    throw new Error('Không tìm thấy thư mục lưu biểu mẫu Excel vừa tạo.');
  }
  return createdFolder;
}

async function ensureTemplateCategoryFolder(
  key: SpreadsheetTemplateKey,
  userId: string,
) {
  const parentFolder = await ensureTemplateFolder(userId);
  const findCategoryFolder = async () => {
    const folders = await listFileFolders();
    return (
      folders.find(
        (folder) =>
          folder.parentId === parentFolder.id &&
          folder.folderType === 'custom' &&
          isTemplateFolderName(key, folder.name),
      ) ?? null
    );
  };

  const existingFolder = await findCategoryFolder();
  if (existingFolder) return existingFolder;

  try {
    await createCustomFileFolder(
      parentFolder.id,
      SPREADSHEET_TEMPLATE_DEFINITIONS[key].folderName,
      userId,
    );
  } catch (error) {
    const folderAfterCreate = await findCategoryFolder().catch(() => null);
    if (folderAfterCreate) return folderAfterCreate;
    throw error;
  }

  const createdFolder = await findCategoryFolder();
  if (!createdFolder) {
    throw new Error('Không tìm thấy thư mục lưu biểu mẫu Excel vừa tạo.');
  }
  return createdFolder;
}

async function listSharedTemplateItems(
  key: SpreadsheetTemplateKey,
): Promise<FileManagerItem[]> {
  const rootFolder = await findTemplateFolder();
  if (!rootFolder) return [];

  const rootItems = await listFileManagerItems(rootFolder.id);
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

function isPermissionError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const candidate = error as {
    status?: number;
    code?: string;
    message?: string;
    response?: { status?: number; data?: { code?: string; message?: string } };
  };
  const status = candidate.status ?? candidate.response?.status;
  const code = candidate.code ?? candidate.response?.data?.code;
  const message = String(
    candidate.message ?? candidate.response?.data?.message ?? '',
  ).toLowerCase();
  return (
    status === 401 ||
    status === 403 ||
    code === '42501' ||
    message.includes('permission denied') ||
    message.includes('row-level security')
  );
}

export async function listSpreadsheetTemplates(
  key: SpreadsheetTemplateKey,
): Promise<SpreadsheetTemplateSummary[]> {
  let sharedItems: FileManagerItem[] = [];
  try {
    sharedItems = await listSharedTemplateItems(key);
  } catch (error) {
    if (!isPermissionError(error)) throw error;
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

  const reference = await loadFileStorageReference(template.id);
  const signedUrl = await createSignedStorageUrl(
    reference.storageBucket,
    reference.storagePath,
  );
  const response = await fetch(signedUrl);
  if (!response.ok) {
    throw new Error('Không tải được biểu mẫu Excel dùng chung.');
  }

  return {
    ...template,
    fileName: reference.fileName,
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
  userId: string;
}): Promise<void> {
  const { key, file, userId } = input;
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

  const categoryFolder = await ensureTemplateCategoryFolder(key, userId);
  const [newFileId] = await uploadFilesToFolder(categoryFolder.id, userId, [
    normalizedFile,
  ]);
  if (!newFileId) {
    throw new Error('Không nhận được mã của biểu mẫu Excel vừa tải lên.');
  }

  const [uploadedItems, rootFolder] = await Promise.all([
    listFileManagerItems(categoryFolder.id),
    findTemplateFolder(),
  ]);
  const newItem = uploadedItems.find((item) => item.id === newFileId);
  if (!newItem || newItem.kind !== 'file') {
    throw new Error('Không xác nhận được biểu mẫu Excel vừa tải lên.');
  }

  const rootItems = rootFolder ? await listFileManagerItems(rootFolder.id) : [];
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
