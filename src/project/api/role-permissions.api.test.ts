import { epsApi } from '@/features/eps/api/eps-api-client';
import { describe, expect, it, vi } from 'vitest';
import { loadRolePermissionsWorkspace } from './role-permissions.api';

vi.mock('@/features/eps/api/eps-api-client', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  epsApi: { get: vi.fn() },
}));

const permission = (code: string, scopeOptions: string[] = []) => ({
  code,
  name: code,
  tags: ['Xem'],
  sensitive: false,
  scopeOptions,
});
const role = (id: string, code: string, permissions: string[]) => ({
  id,
  code,
  permissions,
  scopes: Object.fromEntries(permissions.map((item) => [item, 'team'])),
});

describe('loadRolePermissionsWorkspace', () => {
  it('cho ADMIN mọi quyền và chỉ giữ phạm vi của quyền có lựa chọn', async () => {
    vi.mocked(epsApi.get).mockImplementation(async (url: string) =>
      url === '/roles'
        ? [role('1', 'ADMIN', []), role('2', 'KHO', ['a', 'b'])]
        : [
            {
              code: 'm',
              groups: [
                {
                  name: 'g',
                  permissions: [
                    permission('a', ['team', 'all']),
                    permission('b'),
                  ],
                },
              ],
            },
          ],
    );

    const { modulesByRoleId } = await loadRolePermissionsWorkspace();
    const grants = (id: string) =>
      modulesByRoleId[id][0].groups[0].permissions.map((item) => [
        item.selected,
        item.scope,
      ]);

    expect(grants('1')).toEqual([
      [true, 'all'],
      [true, null],
    ]);
    expect(grants('2')).toEqual([
      [true, 'team'],
      [true, null],
    ]);
  });
});
