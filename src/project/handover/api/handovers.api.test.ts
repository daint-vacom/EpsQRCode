import { beforeEach, describe, expect, it, vi } from 'vitest';
import { actOnHandover, loadHandovers, saveHandover } from './handovers.api';

const { post, put, loadEpsPage } = vi.hoisted(() => ({
  post: vi.fn(),
  put: vi.fn(),
  loadEpsPage: vi.fn(),
}));

vi.mock('@/features/eps/api/eps-api-client', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  epsApi: { post, put },
  loadEpsPage,
}));

const values = {
  type: 'loan' as const,
  senderPartyId: 'sender-1',
  recipientPartyId: '',
  dueDate: '',
  note: 'Bàn giao thiết bị',
  attachmentFileIds: ['file-1'],
} as Parameters<typeof saveHandover>[1];

describe('handovers API', () => {
  beforeEach(() => {
    post.mockReset().mockResolvedValue({ id: 'handover-1' });
    put.mockReset().mockResolvedValue({ id: 'handover-1' });
    loadEpsPage.mockReset();
  });

  it('keeps page numbers out of the filter and drops blanks', async () => {
    await loadHandovers({
      search: '',
      materialId: 'material-1',
      page: 3,
      pageSize: 25,
    });

    expect(loadEpsPage.mock.calls[0][1]).toEqual({
      filter: { materialId: 'material-1' },
    });
    expect(loadEpsPage.mock.calls[0][2]).toEqual({ page: 3, pageSize: 25 });
  });

  it('creates or replaces a draft and sends null for blank fields', async () => {
    const body = { ...values, recipientPartyId: null, dueDate: null };

    await saveHandover(null, values);
    await saveHandover('handover-1', values);

    expect(post).toHaveBeenCalledWith('/handovers', body);
    expect(put).toHaveBeenCalledWith('/handovers/handover-1', body);
  });

  it('posts the action with the document version and item results', async () => {
    await expect(
      actOnHandover({
        id: 'handover-1',
        action: 'confirm',
        expectedVersion: 4,
        itemResults: [],
      }),
    ).resolves.toBe('handover-1');

    expect(post).toHaveBeenCalledWith('/handovers/handover-1/confirm', {
      expectedVersion: 4,
      note: null,
      itemResults: [],
    });
  });
});
