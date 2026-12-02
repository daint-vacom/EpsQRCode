import { z } from 'zod';
import {
  safetyInspectionChecklistSchema,
  type SafetyInspectionChecklistGroup,
} from './safety-inspection-checklist';
import type { SafetyInspectionIntervalUnit } from './safety-inspection-type-config';

export const SAFETY_INSPECTION_CHECKLIST_TEMPLATE_VIEW_PERMISSIONS = [
  'materials:material:view',
  'materials:material:manage',
  'material_catalog:material_group:view',
  'material_catalog:material_group:manage',
  'material_catalog:material_model:view',
  'material_catalog:material_model:manage',
  'materials:receipt:view',
  'materials:receipt:manage',
] as const;

export const SAFETY_INSPECTION_CHECKLIST_TEMPLATE_MANAGE_PERMISSIONS = [
  'materials:material:manage',
  'material_catalog:material_group:manage',
  'material_catalog:material_model:manage',
  'materials:receipt:manage',
] as const;

export const safetyInspectionChecklistTemplateFormSchema = z.object({
  name: z.string().trim().min(1, 'Vui lòng nhập tên mẫu kiểm định.'),
  inspectionTypeId: z.string().uuid('Vui lòng chọn loại kiểm định.'),
  intervalValue: z.number().int().min(1, 'Thời hạn phải là số nguyên dương.'),
  intervalUnit: z.enum(['day', 'month', 'quarter']),
  checklist: safetyInspectionChecklistSchema.min(
    1,
    'Vui lòng thêm ít nhất một nhóm nội dung kiểm định.',
  ),
});

export interface SafetyInspectionChecklistTemplate {
  id: string;
  name: string;
  inspectionTypeId: string | null;
  inspectionTypeName: string | null;
  inspectionTypeArchivedAt: string | null;
  intervalValue: number | null;
  intervalUnit: SafetyInspectionIntervalUnit | null;
  checklist: SafetyInspectionChecklistGroup[];
  updatedAt: string;
}

export interface SafetyInspectionChecklistTemplateInput {
  id: string | null;
  name: string;
  inspectionTypeId: string;
  intervalValue: number;
  intervalUnit: SafetyInspectionIntervalUnit;
  checklist: SafetyInspectionChecklistGroup[];
}

export type SafetyInspectionChecklistTemplateRow = Omit<
  SafetyInspectionChecklistTemplate,
  'checklist'
> & {
  groupCount: number;
  criterionCount: number;
};

export type SafetyInspectionChecklistTemplateSelectionRow =
  SafetyInspectionChecklistTemplateRow;
