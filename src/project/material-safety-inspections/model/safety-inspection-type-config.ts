import type { SafetyInspectionChecklistGroup } from './safety-inspection-checklist';

export type SafetyInspectionConfigScope = 'group' | 'model' | 'material';
export type SafetyInspectionIntervalUnit = 'day' | 'month' | 'quarter';

export interface SafetyInspectionTypeConfigDirect {
  catalogTypeId: string | null;
  nameOverride: string | null;
  checklist: SafetyInspectionChecklistGroup[] | null;
  intervalValue: number | null;
  intervalUnit: SafetyInspectionIntervalUnit | null;
  enabled: boolean | null;
  startsOn: string | null;
}

export interface SafetyInspectionTypeConfigView {
  typeId: string;
  catalogTypeId: string;
  typeName: string;
  checklist: SafetyInspectionChecklistGroup[] | null;
  intervalValue: number | null;
  intervalUnit: SafetyInspectionIntervalUnit | null;
  enabled: boolean;
  startsOn: string | null;
  sourceKind: SafetyInspectionConfigScope;
  sourceId: string;
  hasParent: boolean;
  directConfig: SafetyInspectionTypeConfigDirect | null;
}

export interface SaveSafetyInspectionTypeConfigInput {
  scopeKind: SafetyInspectionConfigScope;
  scopeId: string;
  typeId: string;
  /** Marks a staged receipt config whose identity may be created on apply. */
  isNew?: boolean;
  removed?: boolean;
  catalogTypeId: string | null;
  typeName: string;
  checklist: SafetyInspectionChecklistGroup[] | null;
  intervalValue: number | null;
  intervalUnit: SafetyInspectionIntervalUnit | null;
  enabled: boolean | null;
  startsOn: string | null;
}
