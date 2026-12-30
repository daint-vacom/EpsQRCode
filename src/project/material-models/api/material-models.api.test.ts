import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { MaterialModelFormValues } from '../model/material-model';
import { loadMaterialModels, updateMaterialModel } from './material-models.api';

const { loadAllEpsNodes, patchEps, uploadEpsFile } = vi.hoisted(() => ({
  loadAllEpsNodes: vi.fn(),
  patchEps: vi.fn(),
  uploadEpsFile: vi.fn(),
}));

vi.mock('@/features/eps/api/eps-api-client', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  loadAllEpsNodes,
  patchEps,
  uploadEpsFile,
}));

const values: MaterialModelFormValues = {
  code: 'M1',
  codeMode: 'manual',
  name: ' Ampe kìm ',
  groupId: 'group-1',
  assetType: null,
  description: '',
  manufacturer: '',
  unit: '',
  unitPriceDefault: 0,
  linkedCodes: [],
  requiresInspection: false,
  inspectionIntervalValue: 1,
  inspectionIntervalUnit: 'month',
  skipInitialInspection: false,
  useGroupSafetyInspectionChecklist: true,
  specifications: [],
  safetyInspectionChecklist: [],
};

describe('material models API', () => {
  beforeEach(() => vi.clearAllMocks());

  it('giữ tệp cũ, tải tệp mới và giữ liên kết ngoài khi lưu ảnh', async () => {
    uploadEpsFile.mockResolvedValue({ id: 'file-new' });

    await updateMaterialModel(
      'model-1',
      values,
      [
        { fileId: 'file-old', url: 'x', sortOrder: 0, isCover: true },
        {
          file: new File(['a'], 'a.png'),
          url: '',
          sortOrder: 1,
          isCover: false,
        },
        {
          externalUrl: 'https://example.com/a.png',
          url: 'https://example.com/a.png',
          sortOrder: 2,
          isCover: false,
        },
      ],
      { basicInfo: true, specifications: true, safetyInspection: false },
    );

    expect(patchEps).toHaveBeenCalledWith(
      '/material-models/model-1',
      expect.objectContaining({
        name: 'Ampe kìm',
        description: null,
        unitPriceDefault: 0,
        images: [
          { fileId: 'file-old', externalUrl: null, isCover: true },
          { fileId: 'file-new', externalUrl: null, isCover: false },
          {
            fileId: null,
            externalUrl: 'https://example.com/a.png',
            isCover: false,
          },
        ],
      }),
    );
  });

  it('suy ảnh bìa, mã ngoài và updatedAt từ dữ liệu BE', async () => {
    const createdAt = new Date('2026-12-30T00:00:00Z');
    loadAllEpsNodes.mockResolvedValue([
      {
        id: 'model-1',
        assetType: null,
        images: [
          { id: 'i1', fileId: 'f1', url: 'u1', isCover: false },
          { id: 'i2', fileId: 'f2', url: 'u2', isCover: true },
        ],
        linkedCodes: [{ label: 'ERP', value: 'L1' }],
        safetyInspectionChecklist: [
          {
            id: 'g',
            name: 'G',
            criteria: [{ id: 'c', content: 'C', detail: null }],
          },
        ],
        createdAt,
        updatedAt: null,
      },
    ]);

    const [model] = await loadMaterialModels();

    expect(model).toMatchObject({
      imageUrl: 'u2',
      externalCodes: ['L1'],
      updatedAt: createdAt,
    });
    expect(
      model.safetyInspectionChecklist?.[0].criteria[0].detail,
    ).toBeUndefined();
  });
});
