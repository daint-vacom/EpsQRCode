import {
  epsApi,
  epsGraphql,
  patchEps,
} from '@/features/eps/api/eps-api-client';
import {
  formatFileSize,
  type FileFolder,
  type FileManagerItem,
} from '../model/file-manager';

const MAX_UPLOAD_BYTES = 20 * 1024 * 1024;

const FOLDER_FIELDS = 'id parentId name createdDate updatedDate';

interface FolderRecord {
  id: string;
  parentId: string | null;
  name: string;
  createdDate: string | Date;
  updatedDate: string | Date;
}

interface FileRecord {
  id: string;
  fileName: string;
  contentType: string;
  size: number;
  createdDate: string | Date;
}

function formatDateTime(value: Date) {
  return new Intl.DateTimeFormat('vi-VN', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(value);
}

function toFolder(record: FolderRecord): FileFolder {
  return {
    id: record.id,
    parentId: record.parentId,
    name: record.name,
    createdAt: new Date(record.createdDate),
    updatedAt: new Date(record.updatedDate),
    children: [],
    depth: 0,
  };
}

export async function listFileFolders(): Promise<FileFolder[]> {
  const data = await epsGraphql<{ fileFolders: FolderRecord[] }>(
    `query FileFolders { fileFolders { ${FOLDER_FIELDS} } }`,
  );
  return data.fileFolders.map(toFolder);
}

export async function listFileManagerItems(
  folderId: string | null,
): Promise<FileManagerItem[]> {
  const data = await epsGraphql<{
    fileFolders: FolderRecord[];
    fileManagerFiles: FileRecord[];
  }>(
    `query FileManagerItems($folderId: UUID) {
      fileFolders { ${FOLDER_FIELDS} }
      fileManagerFiles(folderId: $folderId) { id fileName contentType size createdDate }
    }`,
    { folderId },
  );

  return [
    ...data.fileFolders
      .filter((folder) => folder.parentId === folderId)
      .map((folder) => {
        const modifiedAt = new Date(folder.updatedDate);
        return {
          id: folder.id,
          kind: 'folder' as const,
          name: folder.name,
          mimeType: 'Folder',
          sizeBytes: 0,
          sizeLabel: '—',
          modifiedAt,
          modifiedAtLabel: formatDateTime(modifiedAt),
          folderId: folder.id,
        };
      }),
    ...data.fileManagerFiles.map((file) => {
      const modifiedAt = new Date(file.createdDate);
      return {
        id: file.id,
        kind: 'file' as const,
        name: file.fileName,
        mimeType: file.contentType,
        sizeBytes: file.size,
        sizeLabel: formatFileSize(file.size),
        modifiedAt,
        modifiedAtLabel: formatDateTime(modifiedAt),
        folderId,
      };
    }),
  ];
}

export function createCustomFileFolder(parentId: string | null, name: string) {
  return epsApi.post<{ id: string }>('/file-folders', {
    parentId,
    name: name.trim(),
  });
}

/** Trả về id của tệp vừa tải lên. `folderId` null là thư mục gốc. */
export async function uploadFileToFolder(
  folderId: string | null,
  file: File,
  onProgress?: (progress: number) => void,
): Promise<string> {
  if (file.size > MAX_UPLOAD_BYTES) {
    throw new Error('Tệp vượt quá dung lượng tối đa 20 MB.');
  }
  const body = new FormData();
  if (folderId) body.append('folderId', folderId);
  body.append('file', file);

  const { id } = await epsApi.post<{ id: string }>('/files', body, {
    timeout: 0,
    onUploadProgress: ({ loaded, total }) => {
      // Giữ 99% đến khi BE trả lời.
      if (total) onProgress?.(Math.min(99, Math.round((loaded / total) * 99)));
    },
  });
  return id;
}

export async function renameFileManagerItem(
  item: FileManagerItem,
  name: string,
) {
  const nextName = name.trim();
  if (!nextName) throw new Error('Tên mục không được để trống.');

  if (item.kind === 'folder') {
    await patchEps(`/file-folders/${item.id}`, { name: nextName });
  } else {
    await patchEps(`/files/${item.id}`, { fileName: nextName });
  }
}

// BE từ chối thư mục còn nội dung và tệp đang được liên kết (409).
export async function deleteFileManagerItem(item: FileManagerItem) {
  const path = item.kind === 'folder' ? '/file-folders' : '/files';
  await epsApi.delete(`${path}/${item.id}`);
}
