import { epsApi, epsGraphql } from '@/features/eps/api/eps-api-client';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  importMaterialReceiptFromExcel,
  loadMaterialReceipt,
} from './material-receipts.api';
import type { MaterialReceiptExcelImportValues } from './material-receipts.api';

vi.mock('@/features/eps/api/eps-api-client', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  epsApi: { post: vi.fn() },
  epsGraphql: vi.fn(),
}));

const values: MaterialReceiptExcelImportValues = {
  warehouseId: 'w',
  note: '',
  receivedOn: '2026-12-30',
  requestRegistrationScope: 'all',
  requestRegistrationPartyIds: [],
  lines: [],
};

function sentRequestIds() {
  return vi
    .mocked(epsApi.post)
    .mock.calls.map(([, body]) => (body as { requestId: string }).requestId);
}

describe('material receipts api', () => {
  beforeEach(() => vi.clearAllMocks());

  it('keeps the import requestId only while the outcome is unknown', async () => {
    vi.mocked(epsApi.post)
      .mockRejectedValueOnce({ status: 503 })
      .mockRejectedValueOnce({ status: 429 })
      .mockRejectedValueOnce({ status: 400 })
      .mockResolvedValue({ id: 'r' });

    for (let attempt = 0; attempt < 3; attempt += 1) {
      await expect(
        importMaterialReceiptFromExcel('u', values),
      ).rejects.toBeDefined();
    }
    await expect(importMaterialReceiptFromExcel('u', values)).resolves.toBe(
      'r',
    );

    const [first, second, third, fourth] = sentRequestIds();
    expect([second, third]).toEqual([first, first]);
    expect(fourth).not.toBe(first);
  });

  it('turns a stored representative back into form values', async () => {
    vi.mocked(epsGraphql).mockResolvedValue({
      materialReceipt: {
        lines: [
          {
            representative: {
              id: 'p',
              materialValues: { modelId: 'm', nameOverride: null, unit: null },
              images: [{ fileId: 'f', externalUrl: null, isCover: true }],
            },
          },
        ],
      },
    });

    const receipt = await loadMaterialReceipt('r');
    const representative = receipt.lines[0].representative!;

    expect(representative.materialValues.nameOverride).toBe('');
    expect(representative.materialValues).not.toHaveProperty('unit');
    expect(representative.images[0].url).toMatch(/\/files\/f$/);
  });
});
