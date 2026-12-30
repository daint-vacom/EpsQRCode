import { epsApi, epsGraphql } from '@/features/eps/api/eps-api-client';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { listFileManagerItems, uploadFileToFolder } from './file-manager.api';

vi.mock('@/features/eps/api/eps-api-client', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  epsApi: { post: vi.fn() },
  epsGraphql: vi.fn(),
}));

describe('file manager api', () => {
  beforeEach(() => vi.clearAllMocks());

  it('lists only the child folders of the current folder, then its files', async () => {
    const date = '2026-12-30T00:00:00Z';
    const folder = { name: 'A', createdDate: date, updatedDate: date };
    vi.mocked(epsGraphql).mockResolvedValue({
      fileFolders: [
        { ...folder, id: 'root', parentId: null },
        { ...folder, id: 'child', parentId: 'root' },
      ],
      fileManagerFiles: [
        {
          id: 'file',
          fileName: 'a.pdf',
          contentType: 'application/pdf',
          size: 2048,
          createdDate: date,
        },
      ],
    });

    const items = await listFileManagerItems('root');

    expect(items.map((item) => item.id)).toEqual(['child', 'file']);
    expect(items[1]).toMatchObject({ sizeLabel: '2.0 KB', folderId: 'root' });
  });

  it('sends no folderId when uploading to the root', async () => {
    vi.mocked(epsApi.post).mockResolvedValue({ id: 'new' });

    await expect(
      uploadFileToFolder(null, new File(['x'], 'a.txt')),
    ).resolves.toBe('new');

    const body = vi.mocked(epsApi.post).mock.calls[0][1] as FormData;
    expect([...body.keys()]).toEqual(['file']);
  });
});
