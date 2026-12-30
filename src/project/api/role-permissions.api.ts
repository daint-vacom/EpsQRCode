import { epsApi, patchEps } from '@/features/eps/api/eps-api-client';
import type { RoleColor } from '../model/role-color';
import {
  applySelectedPermissionCodes,
  PERMISSION_SCOPES,
  PERMISSION_TAGS,
  type PermissionModule,
  type PermissionScope,
  type PermissionTag,
  type RoleSummary,
} from '../model/role-permission';

interface CreateRoleInput {
  code: string;
  name: string;
  color: RoleColor;
  description: string | null;
}

type UpdateRoleInput = Omit<CreateRoleInput, 'code'>;

export interface RolePermissionsWorkspace {
  roles: RoleSummary[];
  modulesByRoleId: Record<string, PermissionModule[]>;
}

interface RoleDto {
  id: string;
  code: string;
  name: string;
  description: string | null;
  color: RoleColor;
  isSystem: boolean;
  employeeCount: number;
  permissions: string[];
  scopes: Record<string, PermissionScope>;
}

interface PermissionModuleDto {
  code: string;
  name: string;
  description: string;
  groups: {
    name: string;
    permissions: {
      code: string;
      name: string;
      tags: string[];
      sensitive: boolean;
      scopeOptions: string[];
    }[];
  }[];
}

export async function loadRolePermissionsWorkspace(): Promise<RolePermissionsWorkspace> {
  const [roles, catalog] = await Promise.all([
    epsApi.get<RoleDto[]>('/roles'),
    epsApi.get<PermissionModuleDto[]>('/roles/permission-catalog'),
  ]);

  const modules = catalog.map<PermissionModule>((module) => ({
    ...module,
    groups: module.groups.map((group) => ({
      name: group.name,
      permissions: group.permissions.map((permission) => ({
        code: permission.code,
        name: permission.name,
        sensitive: permission.sensitive,
        selected: false,
        scope: null,
        scopeOptions: permission.scopeOptions.filter(
          (scope): scope is PermissionScope =>
            PERMISSION_SCOPES.includes(scope as PermissionScope),
        ),
        tags: permission.tags.filter((tag): tag is PermissionTag =>
          PERMISSION_TAGS.includes(tag as PermissionTag),
        ),
      })),
    })),
  }));
  const permissions = modules.flatMap((module) =>
    module.groups.flatMap((group) => group.permissions),
  );

  const modulesByRoleId = Object.fromEntries(
    roles.map((role) => {
      // BE cho ADMIN toàn quyền mà không lưu từng mã.
      const granted = new Set(
        role.code === 'ADMIN'
          ? permissions.map((permission) => permission.code)
          : role.permissions,
      );
      const grants = new Map(
        permissions
          .filter((permission) => granted.has(permission.code))
          .map((permission) => [
            permission.code,
            permission.scopeOptions.length
              ? (role.scopes[permission.code] ?? 'all')
              : null,
          ]),
      );
      return [role.id, applySelectedPermissionCodes(modules, grants)];
    }),
  );

  return {
    roles: roles.map<RoleSummary>((role) => ({
      id: role.id,
      code: role.code,
      name: role.name,
      color: role.color,
      description: role.description ?? '',
      userCount: role.employeeCount,
      isSystem: role.isSystem,
    })),
    modulesByRoleId,
  };
}

export async function replaceRolePermissions(
  roleId: string,
  selectedGrants: Array<{ code: string; scope: PermissionScope | null }>,
): Promise<void> {
  await epsApi.put(`/roles/${roleId}/permissions`, {
    permissions: selectedGrants.map((grant) => grant.code),
    scopes: Object.fromEntries(
      selectedGrants.flatMap((grant) =>
        grant.scope ? [[grant.code, grant.scope]] : [],
      ),
    ),
  });
}

export function updateRole(
  roleId: string,
  input: UpdateRoleInput,
): Promise<{ id: string }> {
  return patchEps(`/roles/${roleId}`, { ...input });
}

export function createRole(input: CreateRoleInput): Promise<{ id: string }> {
  return epsApi.post('/roles', input);
}

export async function deleteRole(roleId: string): Promise<void> {
  await epsApi.delete(`/roles/${roleId}`);
}
