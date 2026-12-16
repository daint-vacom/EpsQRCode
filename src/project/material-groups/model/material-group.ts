import {
  materialModelSpecificationSchema,
  type MaterialModelSpecification,
} from '@/project/material-models/model/material-model';
import {
  safetyInspectionChecklistSchema,
  type SafetyInspectionChecklistGroup,
} from '@/project/material-safety-inspections/model/safety-inspection-checklist';
import { z } from 'zod';

export const ROOT_MATERIAL_GROUP_PARENT = '__root__';

export const materialGroupFormSchema = z.object({
  code: z.string().trim(),
  codeMode: z.enum(['auto', 'manual']),
  name: z.string().trim().min(1, 'Vui lòng nhập tên nhóm.'),
  parentId: z.string(),
  description: z.string().trim(),
  specifications: z.array(materialModelSpecificationSchema),
  safetyInspectionChecklist: safetyInspectionChecklistSchema,
  recommendedLabelTemplateIds: z.array(z.string().uuid()).optional(),
  defaultLabelTemplateId: z.string().uuid().nullable().optional(),
});

export type MaterialGroupFormValues = z.infer<typeof materialGroupFormSchema>;

export interface MaterialGroupLabelTemplateLink {
  groupId: string;
  templateId: string;
  isDefault: boolean;
}

export interface MaterialGroup {
  id: string;
  code: string;
  name: string;
  parentId: string | null;
  description: string;
  specifications: MaterialModelSpecification[];
  safetyInspectionChecklist?: SafetyInspectionChecklistGroup[];
  recommendedLabelTemplateIds?: string[];
  defaultLabelTemplateId?: string | null;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface MaterialGroupFilterSummary {
  total: number;
  active: number;
  inactive: number;
}

export interface MaterialGroupRow {
  id: string;
  code: string;
  name: string;
  parent_id: string | null;
  description: string | null;
  specifications: MaterialModelSpecification[];
  safety_inspection_checklist?: SafetyInspectionChecklistGroup[] | null;
  is_active: boolean;
  created_at: Date;
  updated_at: Date;
}

export function mapMaterialGroupRow(row: MaterialGroupRow): MaterialGroup {
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    parentId: row.parent_id,
    description: row.description ?? '',
    specifications: row.specifications,
    safetyInspectionChecklist: row.safety_inspection_checklist ?? [],
    isActive: row.is_active,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}
