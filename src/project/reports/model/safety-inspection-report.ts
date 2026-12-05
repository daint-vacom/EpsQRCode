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

export interface SafetyInspectionReportResult {
  items: SafetyInspectionReportItem[];
  models: SafetyInspectionReportModel[];
  units: SafetyInspectionReportUnit[];
  totalMaterials: number;
  completedMaterials: number;
  dueMaterials: number;
  inProgressMaterials: number;
  notInspectedMaterials: number;
}

export interface SafetyInspectionReportStatusChartPoint {
  name: string;
  value: number;
  fill: string;
}

export interface SafetyInspectionReportChartPoint {
  modelId: string;
  modelCode: string;
  modelName: string;
  materialCount: number;
  colorIndex: number;
  unitCounts: Record<string, number>;
}

export interface SafetyInspectionReportChartUnit {
  unitId: string;
  unitName: string;
  unitShortName: string | null;
  seriesKey: string;
}
