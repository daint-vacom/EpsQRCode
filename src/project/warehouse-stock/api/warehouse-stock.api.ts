import { epsGraphql, toEpsFilter } from '@/features/eps/api/eps-api-client';
import type {
  WarehouseStockSummary,
  WarehouseStockSummaryFilters,
} from '../model/warehouse-stock';

export async function loadWarehouseStockSummary(
  filters: WarehouseStockSummaryFilters,
  signal?: AbortSignal,
): Promise<WarehouseStockSummary> {
  const { warehouseStockSummary } = await epsGraphql<{
    warehouseStockSummary: WarehouseStockSummary;
  }>(
    `query WarehouseStockSummary($filter: WarehouseStockSummaryFilters) {
      warehouseStockSummary(filter: $filter) {
        total warehouses groupTotal groupCounts
      }
    }`,
    { filter: toEpsFilter(filters) },
    signal,
  );
  return warehouseStockSummary;
}
