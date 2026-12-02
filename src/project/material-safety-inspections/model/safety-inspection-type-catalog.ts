import { z } from 'zod';

export const safetyInspectionTypeCatalogFormSchema = z.object({
  name: z.string().trim().min(1, 'Vui lòng nhập tên loại kiểm định.'),
});

export interface SafetyInspectionTypeCatalogItem {
  id: string;
  name: string;
  archivedAt: string | null;
  isSystem: boolean;
}

export interface SafetyInspectionTypeCatalogInput {
  id: string | null;
  name: string;
}
