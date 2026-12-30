import type { RoleColor } from '@/project/model/role-color';
import { z } from 'zod';

export type QrCodeAccountStatus = 'active' | 'suspended' | 'deactivated';

export interface AccountRole {
  name: string;
  color: RoleColor;
}

export interface Account {
  userId: string;
  username: string;
  displayName: string;
  epsDepartmentId: string | null;
  epsDepartmentName: string | null;
  epsTeamId: string | null;
  epsTeamName: string | null;
  status: QrCodeAccountStatus;
  roleIds: string[];
  roles: AccountRole[];
  warehouseIds: string[];
  warehouseNames: string[];
}

export interface MyQrCodeAccount {
  username: string;
  displayName: string;
  status: QrCodeAccountStatus;
  roles: AccountRole[];
  epsEmployeeCode: string;
  epsDepartmentName: string | null;
  epsTeamName: string | null;
}

export interface ExternalOrganization {
  id: string;
  code: string;
  name: string;
  isActive: boolean;
}

export interface AccountFilterSummary {
  total: number;
  active: number;
  suspended: number;
  deactivated: number;
}

export interface ExternalOrganizationFilterSummary {
  total: number;
  active: number;
  inactive: number;
}

export interface AccountRoleOption {
  id: string;
  code: string;
  name: string;
  isSystem: boolean;
}

export interface AccountWarehouseOption {
  id: string;
  code: string;
  name: string;
  address: string | null;
}

export const accountFormSchema = z.object({
  status: z.enum(['active', 'suspended', 'deactivated']),
  roleIds: z.array(z.string()),
  warehouseIds: z.array(z.string()),
});

export type AccountFormValues = z.infer<typeof accountFormSchema>;

export const accountDefaultValues: AccountFormValues = {
  status: 'active',
  roleIds: [],
  warehouseIds: [],
};

export const externalOrganizationFormSchema = z.object({
  code: z.string().trim().min(1, 'Vui lòng nhập mã đơn vị.'),
  name: z.string().trim().min(1, 'Vui lòng nhập tên đơn vị.'),
  isActive: z.boolean(),
});

export type ExternalOrganizationFormValues = z.infer<
  typeof externalOrganizationFormSchema
>;

export const ACCOUNT_PERMISSION_CODES = {
  view: 'organization:account:view',
  manage: 'organization:account:manage',
  externalView: 'organization:external-organization:view',
  externalManage: 'organization:external-organization:manage',
} as const;
