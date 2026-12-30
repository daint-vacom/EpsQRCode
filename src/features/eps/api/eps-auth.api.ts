import type { RoleColor } from '@/project/model/role-color';
import type { AuthUser } from '@/stores/auth.store';
import { epsApi, epsSessionApi } from './eps-api-client';

export interface EpsLoginCredentials {
  userName: string;
  password: string;
}

export interface EpsRoleBadge {
  id: string;
  code: string;
  name: string;
  color: RoleColor;
}

/** `MeResDto` của BE, trả về từ login và `GET /auth/me`. */
export interface EpsMe {
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  userName: string;
  isAdmin: boolean;
  roles: string[];
  permissions: string[];
  departmentId: string | null;
  departmentName: string | null;
  teamId: string | null;
  teamName: string | null;
  roleDetails: EpsRoleBadge[];
}

export function toAuthUser(me: EpsMe): AuthUser {
  return {
    id: me.employeeId,
    name: me.employeeName,
    userName: me.userName,
    permissions: me.permissions,
    isAdmin: me.isAdmin,
  };
}

export function loginToEps(credentials: EpsLoginCredentials): Promise<EpsMe> {
  return epsSessionApi.post<EpsMe>('/auth/login', credentials);
}

export function getEpsSession(signal?: AbortSignal): Promise<EpsMe> {
  return epsApi.get<EpsMe>('/auth/me', { signal });
}

export async function logoutFromEps(): Promise<void> {
  await epsSessionApi.post('/auth/logout');
}
