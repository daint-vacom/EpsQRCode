import { describe, expect, it } from 'vitest';
import { buildFileFolderTree, formatFileSize } from './file-manager';

describe('file manager model helpers', () => {
  it('builds the folder tree from stored display names', () => {
    const tree = buildFileFolderTree([
      {
        id: 'folder-1',
        parentId: 'shared-files',
        name: 'Tài liệu dùng chung',
        createdAt: new Date('2026-01-01T00:00:00Z'),
        updatedAt: new Date('2026-01-01T00:00:00Z'),
        children: [],
        depth: 0,
      },
      {
        id: 'shared-files',
        parentId: null,
        name: 'Tệp dùng chung',
        createdAt: new Date('2026-01-01T00:00:00Z'),
        updatedAt: new Date('2026-01-01T00:00:00Z'),
        children: [],
        depth: 0,
      },
    ]);

    expect(tree[0].name).toBe('Tệp dùng chung');
    expect(tree[0].children[0].name).toBe('Tài liệu dùng chung');
    expect(tree[0].children[0].depth).toBe(1);
  });

  it('formats storage sizes for the file list', () => {
    expect(formatFileSize(0)).toBe('0 B');
    expect(formatFileSize(1024 * 1024)).toBe('1.0 MB');
    expect(formatFileSize(5 * 1024 * 1024 * 1024)).toBe('5.0 GB');
  });
});
