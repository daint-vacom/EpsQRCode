import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { SaveMaterialInput } from '../model/material';
import {
  createMaterialsBulk,
  loadMaterials,
  saveHandoverMaterial,
  saveMaterial,
} from './materials.api';

const { epsApi, loadEpsPage, patchEps } = vi.hoisted(() => ({
  epsApi: { post: vi.fn(), put: vi.fn() },
  loadEpsPage: vi.fn(),
  patchEps: vi.fn(),
}));

vi.mock('@/features/eps/api/eps-api-client', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  epsApi,
  loadEpsPage,
  patchEps,
}));

const values: SaveMaterialInput['values'] = {
  code: 'MAT-001',
  modelId: 'model-1',
  useModelImages: true,
  nameOverride: '',
  descriptionOverride: '',
  unit: 'cái',
  specificationOverrides: {},
  serialNumber: '',
  linkedCodes: [],
  placedIntoServiceDate: '',
  capitalSourceId: '',
  unitPriceOverride: 0,
  ownerPartyId: 'party-1',
  condition: 'good',
  note: '',
};

const input: SaveMaterialInput = {
  id: null,
  expectedVersion: null,
  values,
  images: [
    {
      fileId: 'model-file',
      url: '',
      sortOrder: 0,
      isCover: true,
      isModelImage: true,
    },
    { fileId: 'own-file', url: '', sortOrder: 1, isCover: false },
  ],
  publicDisplaySettings: {
    basicInfo: true,
    specifications: true,
    safetyInspection: false,
  },
  publicSpecificationSettings: {},
  inspectionConfigs: [],
};

describe('materials API', () => {
  beforeEach(() => vi.clearAllMocks());

  it('tách phân trang và bỏ giá trị trống khỏi bộ lọc', async () => {
    loadEpsPage.mockResolvedValue({
      items: [],
      total: 0,
      page: 2,
      pageSize: 20,
    });
    const filters = { groupId: 'group-1', search: '', page: 2, pageSize: 20 };

    await loadMaterials(filters);

    expect(loadEpsPage).toHaveBeenCalledWith(
      expect.any(String),
      { filter: { groupId: 'group-1' } },
      filters,
      undefined,
    );
  });

  it('tạo mới gửi mẫu, đơn vị giữ và chỉ ảnh riêng của thiết bị', async () => {
    epsApi.post.mockResolvedValue({ id: 'material-1' });

    await expect(saveMaterial(input)).resolves.toBe('material-1');

    const [url, body] = epsApi.post.mock.calls[0];
    expect(url).toBe('/materials');
    expect(body).toMatchObject({
      modelId: 'model-1',
      ownerPartyId: 'party-1',
      placedIntoServiceDate: null,
      capitalSourceId: null,
      unitPriceOverride: 0,
      images: [{ fileId: 'own-file', externalUrl: null, isCover: false }],
    });
  });

  it('sửa kèm version và không gửi mẫu hay đơn vị giữ', async () => {
    await saveMaterial({ ...input, id: 'material-1', expectedVersion: 4 });

    const [url, body, version] = patchEps.mock.calls[0];
    expect(url).toBe('/materials/material-1');
    expect(version).toBe(4);
    expect(body).not.toHaveProperty('modelId');
    expect(body).not.toHaveProperty('ownerPartyId');
  });

  it('sửa trong phiếu bàn giao gửi JSON Patch có kiểm tra version', async () => {
    await saveHandoverMaterial('handover-1', {
      ...input,
      id: 'material-1',
      expectedVersion: 4,
    });

    const [url, operations] = epsApi.put.mock.calls[0];
    expect(url).toBe('/handovers/handover-1/materials/material-1');
    expect(operations[0]).toEqual({ op: 'test', path: '/version', value: 4 });
  });

  it('chia lô 500 dòng và giữ số dòng theo toàn bộ danh sách', async () => {
    epsApi.post.mockImplementation(async (_url, body) =>
      body.items.map((_item: unknown, index: number) => ({
        rowNumber: index + 1,
        success: true,
      })),
    );

    const results = await createMaterialsBulk(Array(501).fill(values));

    expect(epsApi.post).toHaveBeenCalledTimes(2);
    expect(results[500].rowNumber).toBe(501);
  });

  it('giữ lại kết quả lô đã commit khi lô sau bị lỗi', async () => {
    epsApi.post.mockImplementationOnce(async (_url, body) =>
      body.items.map((_item: unknown, index: number) => ({
        rowNumber: index + 1,
        code: `TB-${index + 1}`,
        success: true,
        id: `id-${index + 1}`,
        error: null,
      })),
    );
    epsApi.post.mockRejectedValueOnce(new Error('Lỗi mạng ở lô 2'));

    const results = await createMaterialsBulk(Array(502).fill(values));

    expect(results).toHaveLength(502);
    expect(results[0]).toMatchObject({
      rowNumber: 1,
      success: true,
      id: 'id-1',
    });
    expect(results[499]).toMatchObject({ rowNumber: 500, success: true });
    expect(results[500]).toMatchObject({
      rowNumber: 501,
      success: false,
      id: null,
      error: 'Lỗi mạng ở lô 2',
    });
    expect(results[501]).toMatchObject({ rowNumber: 502, success: false });
  });
});
