import {
  EPS_MAX_PAGE_SIZE,
  epsApi,
  epsGraphql,
  loadAllEpsNodes,
  loadEpsPage,
  patchEps,
} from '@/features/eps/api/eps-api-client';
import { getEpsSession } from '@/features/eps/api/eps-auth.api';
import type {
  Account,
  AccountFilterSummary,
  AccountFormValues,
  AccountRoleOption,
  AccountWarehouseOption,
  ExternalOrganization,
  ExternalOrganizationFilterSummary,
  ExternalOrganizationFormValues,
  MyQrCodeAccount,
} from '../model/account';

type AccountNode = {
  employeeId: string;
  userName: string;
  employeeName: string;
  departmentId: string | null;
  departmentName: string | null;
  teamId: string | null;
  teamName: string | null;
  status: Account['status'];
  roles: (Account['roles'][number] & { id: string })[];
  warehouses: { id: string; name: string }[];
};

const ACCOUNTS_QUERY = `
  query QrCodeAccounts($filter: QrCodeAccountFilters, $first: Int, $skip: Int) {
    qrCodeAccounts(filter: $filter, first: $first, skip: $skip) {
      totalCount
      nodes {
        employeeId userName employeeName
        departmentId departmentName teamId teamName status
        roles { id name color }
        warehouses { id name }
      }
    }
  }
`;

export async function loadAccountPage(
  search: string,
  page: number,
  pageSize: number,
  signal?: AbortSignal,
): Promise<{ items: Account[]; total: number }> {
  const { items, total } = await loadEpsPage<AccountNode>(
    ACCOUNTS_QUERY,
    { filter: { search: search.trim() || null } },
    { page, pageSize },
    signal,
  );
  return {
    total,
    items: items.map((node) => ({
      userId: node.employeeId,
      username: node.userName,
      displayName: node.employeeName,
      epsDepartmentId: node.departmentId,
      epsDepartmentName: node.departmentName,
      epsTeamId: node.teamId,
      epsTeamName: node.teamName,
      status: node.status,
      roleIds: node.roles.map((role) => role.id),
      roles: node.roles,
      warehouseIds: node.warehouses.map((warehouse) => warehouse.id),
      warehouseNames: node.warehouses.map((warehouse) => warehouse.name),
    })),
  };
}

/** Trang tài khoản lọc tại chỗ nên tải hết danh sách. */
export async function loadAccounts(search = ''): Promise<Account[]> {
  const accounts: Account[] = [];
  for (let page = 1; ; page += 1) {
    const { items, total } = await loadAccountPage(
      search,
      page,
      EPS_MAX_PAGE_SIZE,
    );
    accounts.push(...items);
    if (items.length === 0 || accounts.length >= total) return accounts;
  }
}

export async function loadAccountFilterSummary(
  filters: { search?: string; organizationId?: string } = {},
  signal?: AbortSignal,
): Promise<AccountFilterSummary> {
  const { qrCodeAccountFilterSummary } = await epsGraphql<{
    qrCodeAccountFilterSummary: AccountFilterSummary;
  }>(
    `query ($filter: QrCodeAccountFilters) {
      qrCodeAccountFilterSummary(filter: $filter) {
        total active suspended deactivated
      }
    }`,
    {
      filter: {
        search: filters.search?.trim() || null,
        organizationId: filters.organizationId || null,
      },
    },
    signal,
  );
  return qrCodeAccountFilterSummary;
}

/** BE kết thúc phiên ngay khi nhân viên hoặc tài khoản ngừng hoạt động. */
export async function loadMyQrCodeAccount(): Promise<MyQrCodeAccount> {
  const me = await getEpsSession();
  return {
    username: me.userName,
    displayName: me.employeeName,
    status: 'active',
    roles: me.roleDetails,
    epsEmployeeCode: me.employeeCode,
    epsDepartmentName: me.departmentName,
    epsTeamName: me.teamName,
  };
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
  const { accountRoleOptions } = await epsGraphql<{
    accountRoleOptions: AccountRoleOption[];
  }>('{ accountRoleOptions { id code name isSystem } }');
  return accountRoleOptions;
}

export async function loadAccountWarehouseOptions(): Promise<
  AccountWarehouseOption[]
> {
  const { accountWarehouseOptions } = await epsGraphql<{
    accountWarehouseOptions: AccountWarehouseOption[];
  }>('{ accountWarehouseOptions { id code name address } }');
  return accountWarehouseOptions;
}

export async function saveAccountAccess(
  employeeId: string,
  values: AccountFormValues,
): Promise<void> {
  await epsApi.put(`/accounts/${employeeId}/access`, values);
}

export class ExternalOrganizationPartialSaveError extends Error {
  readonly organizationId: string;
  readonly causeError: unknown;

  constructor(organizationId: string, causeError: unknown) {
    super(
      'Đơn vị ngoài đã được tạo ở trạng thái hoạt động nhưng chưa chuyển sang ngừng hoạt động. Vui lòng mở bản ghi vừa tạo để cập nhật lại.',
    );
    this.name = 'ExternalOrganizationPartialSaveError';
    this.organizationId = organizationId;
    this.causeError = causeError;
  }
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
    try {
      await patchEps(`/external-organizations/${organization.id}`, {
        isActive,
      });
    } catch (error) {
      throw new ExternalOrganizationPartialSaveError(organization.id, error);
    }
  }
}
