import { epsGraphql } from '@/features/eps/api/eps-api-client';
import type { EquipmentOverviewDashboardSummary } from '../model/equipment-overview-dashboard';

const GROWTH_FIELDS = `
  label year month epsCount warehouseCount externalCount otherCount totalCount
  newEpsCount newWarehouseCount newExternalCount newOtherCount newTotalCount
`;

const DASHBOARD_QUERY = `
  query EquipmentOverviewDashboard($year: Int) {
    equipmentOverviewDashboard(year: $year) {
      selectedYear currentYear availableYears
      totals {
        totalCount epsCount warehouseCount externalCount otherCount loanedCount
      }
      yearlyGrowth { ${GROWTH_FIELDS} }
      monthlyGrowth { ${GROWTH_FIELDS} }
      organizationBreakdown {
        orgKey orgKind departmentId name shortName totalCount goodCount
        damagedCount loanedCount dueInspectionCount
      }
      inspectionSummary {
        overdueCount dueTodayCount dueTotalCount upcoming30dCount inProgressCount
      }
      urgentInspections {
        materialId materialCode materialName inspectionTypeId
        inspectionTypeName dueDate daysDelta status ownerLabel
      }
      warehouseSummary {
        totalCount availableCount loanedCount damagedCount
        warehouses {
          warehouseId warehouseCode warehouseName totalCount availableCount
          loanedCount damagedCount
        }
      }
      damagedSummary {
        totalCount epsCount warehouseCount externalCount otherCount
        availableCount loanedCount
      }
    }
  }
`;

export async function loadEquipmentOverviewDashboard(
  year?: number,
  signal?: AbortSignal,
): Promise<EquipmentOverviewDashboardSummary> {
  const { equipmentOverviewDashboard } = await epsGraphql<{
    equipmentOverviewDashboard: EquipmentOverviewDashboardSummary;
  }>(DASHBOARD_QUERY, { year: year ?? null }, signal);
  return equipmentOverviewDashboard;
}
