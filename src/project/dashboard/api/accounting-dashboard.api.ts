import { epsGraphql, toEpsFilter } from '@/features/eps/api/eps-api-client';
import type {
  AccountingDashboardFilters,
  AccountingDashboardSummary,
} from '../model/accounting-dashboard';

const DASHBOARD_QUERY = `
  query AccountingDashboardSummary($startDate: LocalDate!, $endDate: LocalDate!, $assetType: String, $capitalSourceId: UUID, $epsDepartmentId: UUID) {
    accountingDashboardSummary(
      startDate: $startDate, endDate: $endDate, assetType: $assetType,
      capitalSourceId: $capitalSourceId, epsDepartmentId: $epsDepartmentId
    ) {
      permissions { canViewMaterials canViewReceipts }
      valuation {
        activeMaterialCount inactiveMaterialCount damagedMaterialCount
        pricedMaterialCount missingPriceMaterialCount totalOriginalValue
        fixedAssetCount fixedAssetValue toolEquipmentCount toolEquipmentValue
        unassignedAssetCount unassignedAssetValue damagedOriginalValue
        inactiveOriginalValue
      }
      receiptsInPeriod {
        receiptCount totalItems totalValue allocatedItems pendingAllocationItems
      }
      monthlyReceipts {
        month fixedAssetCount toolEquipmentCount unassignedCount totalValue
      }
      capitalSourceBreakdown {
        capitalSourceId code name materialCount totalValue
      }
      organizationBreakdown {
        orgKey orgKind name shortName fixedAssetCount toolEquipmentCount
        unassignedCount damagedCount totalValue qrScannedCount
      }
      groupBreakdown { groupId groupCode groupName materialCount totalValue }
      ageBuckets { bucket materialCount totalValue }
      warehouseStock {
        warehouseId warehouseCode warehouseName materialCount totalValue
      }
      pendingAllocationReceipts {
        id code status warehouseName receivedOn totalItems receivedItems
        pendingAllocationItems
      }
      dataQuality {
        totalActive qrPrintedCount qrScannedCount missingAssetTypeCount
        missingUnitPriceCount missingCapitalSourceCount
        missingPlacedIntoServiceDateCount missingLinkedCodeCount
      }
    }
  }
`;

export async function loadAccountingDashboardSummary(
  filters: AccountingDashboardFilters,
  signal?: AbortSignal,
): Promise<AccountingDashboardSummary> {
  const { accountingDashboardSummary } = await epsGraphql<{
    accountingDashboardSummary: AccountingDashboardSummary;
  }>(DASHBOARD_QUERY, toEpsFilter(filters), signal);
  return accountingDashboardSummary;
}
