import {
  epsApi,
  epsGraphql,
  loadAllEpsNodes,
  patchEps,
} from '@/features/eps/api/eps-api-client';
import { getEpsSession } from '@/features/eps/api/eps-auth.api';
import {
  assertSupabaseConfigured,
  supabaseApi,
  supabaseFunctionApi,
} from '@/lib/supabase';
import type {
  Account,
  AccountFilterSummary,
  AccountFormValues,
  AccountRole,
  AccountRoleOption,
  AccountType,
  AccountWarehouseOption,
  ExternalOrganization,
  ExternalOrganizationFilterSummary,
  ExternalOrganizationFormValues,
  FakeEpsEmployee,
  MyQrCodeAccount,
} from '../model/account';

interface AccountRow {
  user_id: string;
  username: string | null;
  display_name: string;
  account_type: AccountType | null;
  eps_employee_id: string | null;
  eps_employee_name: string | null;
  eps_department_id: string | null;
  eps_department_name: string | null;
  eps_team_id: string | null;
  eps_team_name: string | null;
  external_organization_id: string | null;
  external_organization_name: string | null;
  status: Account['status'];
  role_ids: string[];
  roles: AccountRole[];
  warehouse_ids: string[];
  warehouse_names: string[];
}

function request<T>(promise: Promise<unknown>) {
  return promise as Promise<T>;
}

function rpc<T>(name: string, body: Record<string, unknown>) {
  return request<T>(supabaseApi.post(`/rpc/${name}`, body));
}

export async function loadAccounts(search = ''): Promise<Account[]> {
  assertSupabaseConfigured();
  const rows = await rpc<AccountRow[]>('list_qrcode_accounts', {
    p_search: search.trim() || null,
  });
  return rows.map((row) => ({
    userId: row.user_id,
    username: row.username,
    displayName: row.display_name,
    accountType: row.account_type ?? 'unmapped',
    epsEmployeeId: row.eps_employee_id,
    epsEmployeeName: row.eps_employee_name,
    epsDepartmentId: row.eps_department_id,
    epsDepartmentName: row.eps_department_name,
    epsTeamId: row.eps_team_id,
    epsTeamName: row.eps_team_name,
    externalOrganizationId: row.external_organization_id,
    externalOrganizationName: row.external_organization_name,
    status: row.status,
    roleIds: row.role_ids ?? [],
    roles: row.roles,
    warehouseIds: row.warehouse_ids ?? [],
    warehouseNames: row.warehouse_names ?? [],
  }));
}

export async function loadAccountFilterSummary(
  filters: { search?: string; organizationId?: string } = {},
  signal?: AbortSignal,
): Promise<AccountFilterSummary> {
  assertSupabaseConfigured();
  return request<AccountFilterSummary>(
    supabaseApi.post(
      '/rpc/get_qrcode_account_filter_summary',
      {
        p_filters: {
          search: filters.search?.trim() || null,
          organizationId: filters.organizationId || null,
        },
      },
      { signal },
    ),
  );
}

/** BE kết thúc phiên ngay khi nhân viên hoặc tài khoản ngừng hoạt động. */
export async function loadMyQrCodeAccount(): Promise<MyQrCodeAccount> {
  const me = await getEpsSession();
  return {
    userId: me.employeeId,
    username: me.userName,
    displayName: me.employeeName,
    accountType: 'eps',
    status: 'active',
    roles: me.roleDetails,
    epsEmployeeId: me.employeeId,
    epsEmployeeCode: me.employeeCode,
    epsEmployeeName: me.employeeName,
    epsEmploymentStatus: 'active',
    epsDepartmentName: me.departmentName,
    epsTeamName: me.teamName,
    externalOrganizationName: null,
  };
}

export async function loadFakeEpsDirectory(
  search = '',
): Promise<FakeEpsEmployee[]> {
  assertSupabaseConfigured();
  return rpc<FakeEpsEmployee[]>('list_fake_eps_directory', {
    p_search: search.trim() || null,
  });
}

const EXTERNAL_ORGANIZATIONS_QUERY = `
  query ExternalOrganizations(
    $first: Int
    $after: String
    $where: ExternalOrganizationFilterInput
  ) {
    externalOrganizations(first: $first, after: $after, where: $where) {
      nodes { id code name isActive }
      pageInfo { hasNextPage endCursor }
    }
  }
`;

export function loadExternalOrganizations(
  includeInactive = false,
): Promise<ExternalOrganization[]> {
  return loadAllEpsNodes<ExternalOrganization>(EXTERNAL_ORGANIZATIONS_QUERY, {
    where: includeInactive ? null : { isActive: { eq: true } },
  });
}

export async function loadExternalOrganizationFilterSummary(
  search = '',
  signal?: AbortSignal,
): Promise<ExternalOrganizationFilterSummary> {
  const { externalOrganizationFilterSummary } = await epsGraphql<{
    externalOrganizationFilterSummary: ExternalOrganizationFilterSummary;
  }>(
    `query ($search: String) {
      externalOrganizationFilterSummary(search: $search) {
        total active inactive
      }
    }`,
    { search: search.trim() || null },
    signal,
  );
  return externalOrganizationFilterSummary;
}

export async function loadAccountRoleOptions(): Promise<AccountRoleOption[]> {
  assertSupabaseConfigured();
  return rpc<AccountRoleOption[]>('list_account_role_options', {});
}

export async function loadAccountWarehouseOptions(): Promise<
  AccountWarehouseOption[]
> {
  assertSupabaseConfigured();
  return rpc<AccountWarehouseOption[]>('list_account_warehouse_options', {});
}

export async function saveAccountAccess(
  userId: string,
  values: AccountFormValues,
): Promise<void> {
  assertSupabaseConfigured();
  await rpc<void>('save_account_access', {
    p_user_id: userId,
    p_account_type: values.accountType,
    p_eps_employee_id:
      values.accountType === 'eps' ? values.epsEmployeeId : null,
    p_external_organization_id:
      values.accountType === 'external' ? values.externalOrganizationId : null,
    p_display_name: values.displayName.trim() || null,
    p_status: values.status,
    p_role_ids: values.roleIds,
    p_warehouse_ids: values.warehouseIds,
  });
}

export async function createAccount(values: AccountFormValues): Promise<void> {
  assertSupabaseConfigured();
  await request<void>(
    supabaseFunctionApi.post('/account-management', {
      action: 'create',
      accountType: values.accountType,
      epsEmployeeId: values.accountType === 'eps' ? values.epsEmployeeId : null,
      externalOrganizationId:
        values.accountType === 'external'
          ? values.externalOrganizationId
          : null,
      displayName: values.displayName,
      username: values.username,
      password: values.password,
      status: values.status,
      roleIds: values.roleIds,
      warehouseIds: values.warehouseIds,
    }),
  );
}

export async function saveExternalOrganization(
  id: string | null,
  { isActive, ...values }: ExternalOrganizationFormValues,
): Promise<void> {
  if (id) {
    await patchEps(`/external-organizations/${id}`, { ...values, isActive });
    return;
  }

  const organization = await epsApi.post<{ id: string }>(
    '/external-organizations',
    values,
  );
  // BE luôn tạo đơn vị đang hoạt động.
  if (!isActive) {
    await patchEps(`/external-organizations/${organization.id}`, { isActive });
  }
}
