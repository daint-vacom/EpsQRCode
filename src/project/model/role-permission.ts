import { z } from 'zod';
import { ROLE_COLORS, type RoleColor } from './role-color';

export const PERMISSION_TAGS = ['Xem', 'Chỉnh sửa', 'Xóa', 'Duyệt'] as const;
export {
  ROLE_COLORS,
  ROLE_COLOR_CLASSES,
  ROLE_COLOR_LABELS,
  ROLE_COLOR_SWATCH_CLASSES,
  ROLE_COLOR_TEXT_CLASSES,
} from './role-color';
export type { RoleColor } from './role-color';

export type PermissionTag = (typeof PERMISSION_TAGS)[number];
export type SummaryState = 'all' | 'partial' | 'none' | 'na';
export const PERMISSION_SCOPES = [
  'team',
  'department',
  'assigned_warehouses',
  'all',
] as const;
export type PermissionScope = (typeof PERMISSION_SCOPES)[number];

export const roleFormSchema = z.object({
  code: z
    .string()
    .trim()
    .min(1, 'Vui lòng nhập mã vai trò.')
    .regex(
      /^[A-Za-z][A-Za-z0-9_]*$/,
      'Mã chỉ gồm chữ không dấu, số, dấu gạch dưới và bắt đầu bằng chữ cái (lưu dạng chữ in hoa).',
    ),
  name: z.string().trim().min(1, 'Vui lòng nhập tên vai trò.'),
  color: z.enum(ROLE_COLORS),
  description: z.string(),
});

export type RoleFormValues = z.infer<typeof roleFormSchema>;

export interface RoleSummary {
  id: string;
  code?: string;
  name: string;
  color: RoleColor;
  description: string;
  userCount: number;
  isSystem?: boolean;
}

export interface PermissionItem {
  code: string;
  name: string;
  description?: string;
  selected: boolean;
  scope: PermissionScope | null;
  scopeOptions: PermissionScope[];
  tags: PermissionTag[];
  sensitive?: boolean;
}

export interface PermissionGroup {
  name: string;
  permissions: PermissionItem[];
}

export interface PermissionModule {
  code: string;
  name: string;
  description: string;
  groups: PermissionGroup[];
}

export function applySelectedPermissionCodes(
  modules: PermissionModule[],
  grants: ReadonlyMap<string, PermissionScope | null>,
): PermissionModule[] {
  return modules.map((module) => ({
    ...module,
    groups: module.groups.map((group) => ({
      ...group,
      permissions: group.permissions.map((permission) => ({
        ...permission,
        selected: grants.has(permission.code),
        scope: grants.get(permission.code) ?? null,
      })),
    })),
  }));
}

export function getModulePermissions(module: PermissionModule) {
  return module.groups.flatMap((group) => group.permissions);
}

export function getTagSummary(
  module: PermissionModule,
  tag: PermissionTag,
): SummaryState {
  const taggedPermissions = getModulePermissions(module).filter((permission) =>
    permission.tags.includes(tag),
  );

  if (taggedPermissions.length === 0) return 'na';

  const selectedCount = taggedPermissions.filter(
    (permission) => permission.selected,
  ).length;

  if (selectedCount === taggedPermissions.length) return 'all';
  if (selectedCount > 0) return 'partial';
  return 'none';
}

export function countPermissions(module: PermissionModule) {
  const permissions = getModulePermissions(module);
  const selected = permissions.filter((permission) => permission.selected);
  const sensitive = permissions.filter((permission) => permission.sensitive);

  return {
    selected: selected.length,
    total: permissions.length,
    sensitiveSelected: selected.filter((permission) => permission.sensitive)
      .length,
    sensitiveTotal: sensitive.length,
  };
}
