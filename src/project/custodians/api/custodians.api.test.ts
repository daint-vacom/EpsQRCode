import { beforeEach, describe, expect, it, vi } from 'vitest';
import { loadCustodians, loadEpsOwnerEmployees } from './custodians.api';

const { loadAllEpsNodes, epsGraphql } = vi.hoisted(() => ({
  loadAllEpsNodes: vi.fn(),
  epsGraphql: vi.fn(),
}));

vi.mock('@/features/eps/api/eps-api-client', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  loadAllEpsNodes,
  epsGraphql,
}));

const party = {
  id: 'party-1',
  code: 'P1',
  name: 'Đơn vị',
  isActive: true,
  canRepresent: true,
  canManageMaterial: false,
  canManageHandover: true,
};

describe('custodians API', () => {
  beforeEach(() => {
    loadAllEpsNodes.mockReset();
    epsGraphql.mockReset();
  });

  it('gộp đơn vị EPS, đơn vị ngoài và kho vào một danh sách', async () => {
    const createdAt = new Date('2026-12-30T00:00:00Z');
    loadAllEpsNodes.mockImplementation(async (query: string) => {
      if (query.includes('epsOrganizations(')) {
        return [
          {
            ...party,
            id: 'team-1',
            sourceId: 'team-1',
            type: 'team',
            parentId: 'department-1',
            representativeAccounts: [
              { id: 'user-1', username: 'linh', displayName: 'Linh' },
            ],
          },
        ];
      }
      const id = query.includes('warehouses(') ? 'warehouse-1' : 'external-1';
      return [{ ...party, id, createdAt, updatedAt: null }];
    });

    const custodians = await loadCustodians();

    expect(custodians).toMatchObject([
      {
        id: 'team-1',
        type: 'team',
        sourceType: 'eps_team',
        parentId: 'department-1',
        representativeUserId: 'user-1',
        representativeDisplayName: 'Linh',
      },
      { id: 'external-1', type: 'external', updatedAt: createdAt },
      { id: 'warehouse-1', type: 'warehouse', canRepresent: true },
    ]);
    expect(loadAllEpsNodes.mock.calls[0][1]).toEqual({
      where: { isActive: { eq: true } },
    });
  });

  it('đổi số trang thành skip khi tìm nhân viên', async () => {
    epsGraphql.mockResolvedValue({
      epsEmployees: { nodes: [], totalCount: 45 },
    });

    await expect(
      loadEpsOwnerEmployees({ search: 'an', page: 3, pageSize: 20 }),
    ).resolves.toEqual({ items: [], total: 45, page: 3, pageSize: 20 });
    expect(epsGraphql.mock.calls[0][1]).toMatchObject({
      search: 'an',
      accessMode: 'manage',
      first: 20,
      skip: 40,
    });
  });
});
