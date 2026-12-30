import {
  epsApi,
  epsGraphql,
  getEpsUpdatedAt,
  loadAllEpsNodes,
  patchEps,
  type EpsRecord,
} from '@/features/eps/api/eps-api-client';
import type {
  Warehouse,
  WarehouseAccountOption,
  WarehouseFilterSummary,
  WarehouseFormValues,
} from '../model/warehouse';

type EpsWarehouse = Omit<EpsRecord<Warehouse>, 'accountUserIds' | 'address'> & {
  address: string | null;
  accountUserIds?: string[];
};

// BE báo lỗi cả query nếu người chỉ xem hỏi `accountUserIds`.
const WAREHOUSES_QUERY = `
  query Warehouses(
    $first: Int
    $after: String
    $where: WarehouseFilterInput
    $canManage: Boolean!
  ) {
    warehouses(first: $first, after: $after, where: $where) {
      nodes {
        id
        code
        name
        address
        accountUserIds @include(if: $canManage)
        isActive
        createdAt
        updatedAt
      }
      pageInfo { hasNextPage endCursor }
    }
  }
`;

const ACCOUNT_OPTIONS_QUERY = `
  query WarehouseAccountOptions($first: Int, $after: String) {
    warehouseAccountOptions(first: $first, after: $after) {
      nodes { id username displayName }
      pageInfo { hasNextPage endCursor }
    }
  }
`;

export async function loadWarehouses(
  includeInactive: boolean,
  canManage: boolean,
  signal?: AbortSignal,
): Promise<Warehouse[]> {
  const nodes = await loadAllEpsNodes<EpsWarehouse>(
    WAREHOUSES_QUERY,
    {
      where: includeInactive ? null : { isActive: { eq: true } },
      canManage,
    },
    signal,
  );
  return nodes.map((warehouse) => ({
    ...warehouse,
    address: warehouse.address ?? '',
    accountUserIds: warehouse.accountUserIds ?? [],
    updatedAt: getEpsUpdatedAt(warehouse),
  }));
}

export async function loadWarehouseFilterSummary(
  search = '',
  signal?: AbortSignal,
): Promise<WarehouseFilterSummary> {
  const { materialWarehouseFilterSummary } = await epsGraphql<{
    materialWarehouseFilterSummary: WarehouseFilterSummary;
  }>(
    `query ($search: String) {
      materialWarehouseFilterSummary(search: $search) { total active inactive }
    }`,
    { search: search.trim() || null },
    signal,
  );
  return materialWarehouseFilterSummary;
}

export async function saveWarehouse(
  id: string | null,
  { isActive, ...values }: WarehouseFormValues,
): Promise<string> {
  if (id) {
    await patchEps(`/warehouses/${id}`, { ...values, isActive });
    return id;
  }

  const warehouse = await epsApi.post<{ id: string }>('/warehouses', values);
  // BE luôn tạo kho đang hoạt động.
  if (!isActive) await patchEps(`/warehouses/${warehouse.id}`, { isActive });
  return warehouse.id;
}

export function loadWarehouseAccountOptions(
  signal?: AbortSignal,
): Promise<WarehouseAccountOption[]> {
  return loadAllEpsNodes<WarehouseAccountOption>(
    ACCOUNT_OPTIONS_QUERY,
    {},
    signal,
  );
}
