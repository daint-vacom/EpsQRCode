export interface SafetyInspectionReportFilters {
  startDate: string;
  endDate: string;
  groupId?: string;
  modelId?: string;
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
  unitSourceType: 'eps_department' | 'eps_team';
  materialCount: number;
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
  unitSourceType: 'eps_department' | 'eps_team';
}

export interface SafetyInspectionReportResult {
  items: SafetyInspectionReportItem[];
  models: SafetyInspectionReportModel[];
  units: SafetyInspectionReportUnit[];
  totalMaterials: number;
}

export interface SafetyInspectionReportChartPoint {
  modelId: string;
  modelCode: string;
  modelName: string;
  materialCount: number;
}
