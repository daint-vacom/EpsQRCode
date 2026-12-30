import {
  epsGraphql,
  loadEpsPage,
  toEpsFilter,
} from '@/features/eps/api/eps-api-client';
import type {
  SafetyInspectionDashboardExtras,
  SafetyInspectionReportExportItem,
  SafetyInspectionReportExportPage,
  SafetyInspectionReportFilters,
  SafetyInspectionReportResult,
} from '../model/safety-inspection-report';

const REPORT_QUERY = `
  query SafetyInspectionReport($startDate: LocalDate!, $endDate: LocalDate!, $groupId: UUID, $modelId: UUID, $epsDepartmentId: UUID, $epsTeamId: UUID, $epsEmployeeId: UUID) {
    safetyInspectionReport(
      startDate: $startDate, endDate: $endDate, groupId: $groupId, modelId: $modelId,
      epsDepartmentId: $epsDepartmentId, epsTeamId: $epsTeamId, epsEmployeeId: $epsEmployeeId
    ) {
      organizationBreakdown totalMaterials completedMaterials dueMaterials
      inProgressMaterials notInspectedMaterials
      items {
        groupId groupCode groupName modelId modelCode modelName modelUnit
        unitId unitCode unitName unitShortName unitSourceType
        materialCount completedMaterialCount dueMaterialCount
      }
      models { groupId groupCode groupName modelId modelCode modelName modelUnit }
      units { unitId unitCode unitName unitShortName unitSourceType }
      organizationCounts {
        unitId unitCode unitName unitShortName unitSourceType materialCount
        completedMaterialCount inProgressMaterialCount
        notInspectedMaterialCount nearestDueDate
      }
      teamCounts {
        teamId teamCode teamName teamShortName unitId unitName unitShortName
        materialCount completedMaterialCount inProgressMaterialCount
        notInspectedMaterialCount nearestDueDate
      }
    }
  }
`;

const EXPORT_QUERY = `
  query SafetyInspectionReportExport($startDate: LocalDate!, $endDate: LocalDate!, $groupId: UUID, $modelId: UUID, $epsDepartmentId: UUID, $epsTeamId: UUID, $epsEmployeeId: UUID, $first: Int, $skip: Int) {
    safetyInspectionReportExport(
      startDate: $startDate, endDate: $endDate, groupId: $groupId, modelId: $modelId,
      epsDepartmentId: $epsDepartmentId, epsTeamId: $epsTeamId, epsEmployeeId: $epsEmployeeId,
      first: $first, skip: $skip
    ) {
      totalCount
      nodes {
        id groupId groupCode groupName modelId modelCode modelName modelUnit
        materialCode materialName description serialNumber manufacturer note
        specificationOverrides specificationOverrideLabels
        modelSpecifications { id name dataType isList values valueLabels }
        ownerSnapshot {
          departmentName departmentCode teamName teamCode employeeName employeeCode
        }
        unitId unitCode unitName unitShortName isCompleted isDue isInProgress
        inspectedAt inspectionTypeName inspectorName overallResult overallNote
        nextDueDate
      }
    }
  }
`;

const EXTRAS_QUERY = `
  query SafetyInspectionDashboardExtras($startDate: LocalDate!, $endDate: LocalDate!, $groupId: UUID, $modelId: UUID, $epsDepartmentId: UUID, $epsTeamId: UUID, $epsEmployeeId: UUID, $year: Int) {
    safetyInspectionDashboardExtras(
      startDate: $startDate, endDate: $endDate, groupId: $groupId, modelId: $modelId,
      epsDepartmentId: $epsDepartmentId, epsTeamId: $epsTeamId, epsEmployeeId: $epsEmployeeId,
      year: $year
    ) {
      passedMaterials failedMaterials overdueMaterials upcoming30DaysMaterials
      monthlyPlan { month completed inProgress notInspected }
      inspectionTypeBreakdown {
        typeId typeName totalCount completedCount passedCount failedCount
        overdueCount
      }
      groupBreakdown {
        groupId groupCode groupName totalCount completedCount overdueCount
      }
      urgentSchedules {
        materialId materialCode materialName inspectionTypeId
        inspectionTypeName unitShortName dueDate daysDelta activeInspectionId
      }
    }
  }
`;

export async function loadSafetyInspectionReport(
  filters: SafetyInspectionReportFilters,
  signal?: AbortSignal,
): Promise<SafetyInspectionReportResult> {
  const { safetyInspectionReport } = await epsGraphql<{
    safetyInspectionReport: SafetyInspectionReportResult;
  }>(REPORT_QUERY, toEpsFilter(filters), signal);
  return safetyInspectionReport;
}

export function loadSafetyInspectionReportExportPage(
  filters: SafetyInspectionReportFilters,
  page: number,
  pageSize: number,
  signal?: AbortSignal,
): Promise<SafetyInspectionReportExportPage> {
  return loadEpsPage<SafetyInspectionReportExportItem>(
    EXPORT_QUERY,
    toEpsFilter(filters),
    { page, pageSize },
    signal,
  );
}

export async function loadSafetyInspectionDashboardExtras(
  filters: SafetyInspectionReportFilters & { year: number },
  signal?: AbortSignal,
): Promise<SafetyInspectionDashboardExtras> {
  const { safetyInspectionDashboardExtras } = await epsGraphql<{
    safetyInspectionDashboardExtras: SafetyInspectionDashboardExtras;
  }>(EXTRAS_QUERY, toEpsFilter(filters), signal);
  return safetyInspectionDashboardExtras;
}
