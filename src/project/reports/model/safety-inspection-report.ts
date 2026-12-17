export interface SafetyInspectionReportFilters {
  startDate: string;
  endDate: string;
  groupId?: string;
  modelId?: string;
  epsDepartmentId?: string;
  epsTeamId?: string;
  epsEmployeeId?: string;
}

export interface SafetyInspectionReportItem {
  groupId: string;
  groupCode: string;
  groupName: string;
  modelId: string;
  modelCode: string;
  modelName: string;
  modelUnit: string | null;
  unitId: string;
  unitCode: string;
  unitName: string;
  unitShortName: string | null;
  unitSourceType: 'eps_department';
  materialCount: number;
  completedMaterialCount: number;
  dueMaterialCount: number;
}

export interface SafetyInspectionReportModel {
  groupId: string;
  groupCode: string;
  groupName: string;
  modelId: string;
  modelCode: string;
  modelName: string;
  modelUnit: string | null;
}

export interface SafetyInspectionReportUnit {
  unitId: string;
  unitCode: string;
  unitName: string;
  unitShortName: string | null;
  unitSourceType: 'eps_department';
}

export type SafetyInspectionReportOrganizationCount =
  | {
      unitId: string;
      unitCode: string;
      unitName: string;
      unitShortName: string | null;
      unitSourceType: 'eps_department';
      materialCount: number;
      completedMaterialCount: number;
      inProgressMaterialCount: number;
      notInspectedMaterialCount: number;
      nearestDueDate: string | null;
    }
  | {
      unitId: null;
      unitCode: null;
      unitName: null;
      unitShortName: null;
      unitSourceType: 'external';
      materialCount: number;
      completedMaterialCount: number;
      inProgressMaterialCount: number;
      notInspectedMaterialCount: number;
      nearestDueDate: string | null;
    };

export interface SafetyInspectionReportTeamCount {
  teamId: string | null;
  teamCode: string | null;
  teamName: string | null;
  teamShortName: string | null;
  unitId: string;
  unitName: string;
  unitShortName: string | null;
  materialCount: number;
  completedMaterialCount: number;
  inProgressMaterialCount: number;
  notInspectedMaterialCount: number;
  nearestDueDate: string | null;
}

export interface SafetyInspectionReportResult {
  items: SafetyInspectionReportItem[];
  models: SafetyInspectionReportModel[];
  units: SafetyInspectionReportUnit[];
  organizationCounts: SafetyInspectionReportOrganizationCount[];
  organizationBreakdown: 'unit' | 'team';
  teamCounts: SafetyInspectionReportTeamCount[];
  totalMaterials: number;
  completedMaterials: number;
  dueMaterials: number;
  inProgressMaterials: number;
  notInspectedMaterials: number;
}

export interface SafetyInspectionReportExportItem {
  id: string;
  groupId: string;
  groupCode: string;
  groupName: string;
  modelId: string;
  modelCode: string;
  modelName: string;
  modelUnit: string | null;
  materialCode: string;
  materialName: string;
  description: string;
  serialNumber: string | null;
  manufacturer: string;
  modelSpecifications: Array<{
    id: string;
    name: string;
    dataType?: string;
    isList?: boolean;
    values: string[];
    valueLabels?: string[];
  }>;
  specificationOverrides: Record<string, string[]>;
  specificationOverrideLabels: Record<string, string[]>;
  ownerSnapshot: {
    departmentName?: string | null;
    departmentCode?: string | null;
    teamName?: string | null;
    teamCode?: string | null;
    employeeName?: string | null;
    employeeCode?: string | null;
  } | null;
  note: string | null;
  unitId: string;
  unitCode: string;
  unitName: string;
  unitShortName: string | null;
  isCompleted: boolean;
  isDue: boolean;
  isInProgress: boolean;
  inspectedAt: Date | null;
  inspectionTypeName: string | null;
  inspectorName: string | null;
  overallResult: string | null;
  overallNote: string | null;
  nextDueDate: string | null;
}

export interface SafetyInspectionReportExportPage {
  items: SafetyInspectionReportExportItem[];
  total: number;
  page: number;
  pageSize: number;
}

export interface SafetyInspectionReportStatusChartPoint {
  name: string;
  value: number;
  fill: string;
}

export interface SafetyInspectionReportOrganizationChartPoint {
  unitId?: string | null;
  name: string;
  fullName: string;
  materialCount: number;
  nearestDueDate: string | null;
  completedMaterialCount: number;
  inProgressMaterialCount: number;
  notInspectedMaterialCount: number;
}

export interface SafetyInspectionDashboardMonthlyPoint {
  month: number;
  completed: number;
  inProgress: number;
  notInspected: number;
}

export interface SafetyInspectionDashboardTypeBreakdownItem {
  typeId: string;
  typeName: string;
  totalCount: number;
  completedCount: number;
  passedCount: number;
  failedCount: number;
  overdueCount: number;
}

export interface SafetyInspectionDashboardGroupBreakdownItem {
  groupId: string;
  groupCode: string;
  groupName: string;
  totalCount: number;
  completedCount: number;
  overdueCount: number;
}

export interface SafetyInspectionDashboardUrgentSchedule {
  materialId: string;
  materialCode: string;
  materialName: string;
  inspectionTypeId: string;
  inspectionTypeName: string;
  unitShortName: string;
  dueDate: string;
  daysDelta: number;
  activeInspectionId: string | null;
}

export interface SafetyInspectionDashboardExtras {
  passedMaterials: number;
  failedMaterials: number;
  overdueMaterials: number;
  upcoming30DaysMaterials: number;
  monthlyPlan: SafetyInspectionDashboardMonthlyPoint[];
  inspectionTypeBreakdown: SafetyInspectionDashboardTypeBreakdownItem[];
  groupBreakdown: SafetyInspectionDashboardGroupBreakdownItem[];
  urgentSchedules: SafetyInspectionDashboardUrgentSchedule[];
}
