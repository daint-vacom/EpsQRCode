import type { MaterialAssetTypeFilterValue } from '@/project/materials/model/material-asset-type';

export interface AccountingDashboardFilters {
  startDate: string;
  endDate: string;
  assetType?: MaterialAssetTypeFilterValue;
  capitalSourceId?: string;
  epsDepartmentId?: string;
}

export interface AccountingDashboardPermissions {
  canViewMaterials: boolean;
  canViewReceipts: boolean;
}

export interface AccountingDashboardValuation {
  activeMaterialCount: number;
  inactiveMaterialCount: number;
  damagedMaterialCount: number;
  pricedMaterialCount: number;
  missingPriceMaterialCount: number;
  totalOriginalValue: number;
  fixedAssetCount: number;
  fixedAssetValue: number;
  toolEquipmentCount: number;
  toolEquipmentValue: number;
  unassignedAssetCount: number;
  unassignedAssetValue: number;
  damagedOriginalValue: number;
  inactiveOriginalValue: number;
  /** Reserved extension fields for future asset depreciation phase. */
  accumulatedDepreciation?: number;
  netBookValue?: number;
}

export interface AccountingDashboardReceiptsInPeriod {
  receiptCount: number;
  totalItems: number;
  totalValue: number;
  allocatedItems: number;
  pendingAllocationItems: number;
}

export interface AccountingDashboardMonthlyReceiptRawPoint {
  month: string;
  fixedAssetCount: number;
  toolEquipmentCount: number;
  unassignedCount: number;
  totalValue: number;
}

export interface AccountingDashboardMonthlyReceiptPoint extends AccountingDashboardMonthlyReceiptRawPoint {
  label: string;
}

export interface AccountingDashboardCapitalSourceItem {
  capitalSourceId: string | null;
  code: string | null;
  name: string;
  materialCount: number;
  totalValue: number;
}

export interface AccountingDashboardCapitalSourceChartPoint {
  name: string;
  value: number;
  fill: string;
}

export interface AccountingDashboardOrganizationItem {
  orgKey: string;
  orgKind: 'eps_department' | 'warehouse' | 'external' | 'other';
  name: string;
  shortName: string;
  fixedAssetCount: number;
  toolEquipmentCount: number;
  unassignedCount: number;
  damagedCount: number;
  totalValue: number;
  qrScannedCount: number;
}

export interface AccountingDashboardGroupItem {
  groupId: string;
  groupCode: string;
  groupName: string;
  materialCount: number;
  totalValue: number;
}

export type AccountingAssetAgeBucketKey =
  | 'lt_1y'
  | '1_3y'
  | '3_5y'
  | 'gt_5y'
  | 'missing_date';

export interface AccountingDashboardAgeBucketRawPoint {
  bucket: AccountingAssetAgeBucketKey;
  materialCount: number;
  totalValue: number;
}

export interface AccountingDashboardAgeBucketChartPoint extends AccountingDashboardAgeBucketRawPoint {
  label: string;
  value: number;
  fill: string;
}

export interface AccountingDashboardWarehouseStockItem {
  warehouseId: string;
  warehouseCode: string;
  warehouseName: string;
  materialCount: number;
  totalValue: number;
}

export interface AccountingDashboardPendingReceiptItem {
  id: string;
  code: string;
  status: 'draft' | 'handover';
  warehouseName: string;
  receivedOn: string;
  totalItems: number;
  receivedItems: number;
  pendingAllocationItems: number;
}

export interface AccountingDashboardDataQuality {
  totalActive: number;
  qrPrintedCount: number;
  qrScannedCount: number;
  missingAssetTypeCount: number;
  missingUnitPriceCount: number;
  missingCapitalSourceCount: number;
  missingPlacedIntoServiceDateCount: number;
  missingLinkedCodeCount: number;
}

export interface AccountingDashboardSummary {
  permissions: AccountingDashboardPermissions;
  valuation: AccountingDashboardValuation;
  receiptsInPeriod: AccountingDashboardReceiptsInPeriod | null;
  monthlyReceipts: AccountingDashboardMonthlyReceiptRawPoint[];
  capitalSourceBreakdown: AccountingDashboardCapitalSourceItem[];
  organizationBreakdown: AccountingDashboardOrganizationItem[];
  groupBreakdown: AccountingDashboardGroupItem[];
  ageBuckets: AccountingDashboardAgeBucketRawPoint[];
  warehouseStock: AccountingDashboardWarehouseStockItem[];
  pendingAllocationReceipts: AccountingDashboardPendingReceiptItem[];
  dataQuality: AccountingDashboardDataQuality;
}

export function formatCompactVnd(value: number): string {
  const abs = Math.abs(value);
  if (abs >= 1_000_000_000) {
    return `${(value / 1_000_000_000).toLocaleString('vi-VN', {
      maximumFractionDigits: 2,
    })} tỷ ₫`;
  }
  if (abs >= 1_000_000) {
    return `${(value / 1_000_000).toLocaleString('vi-VN', {
      maximumFractionDigits: 1,
    })} tr ₫`;
  }
  return `${Math.round(value).toLocaleString('vi-VN')} ₫`;
}

export function formatExactVnd(value: number): string {
  return `${Math.round(value).toLocaleString('vi-VN')} ₫`;
}
