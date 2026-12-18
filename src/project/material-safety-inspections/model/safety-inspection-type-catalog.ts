import { z } from 'zod';

export const safetyInspectionTypeCatalogFormSchema = z.object({
  code: z
    .string()
    .trim()
    .min(1, 'Vui lòng nhập mã kiểm định.')
    .regex(
      /^[A-Za-z0-9][A-Za-z0-9._-]*$/,
      'Mã kiểm định chỉ gồm chữ cái không dấu, số, dấu chấm hoặc gạch nối (ví dụ: KDAT).',
    ),
  name: z.string().trim().min(1, 'Vui lòng nhập tên loại kiểm định.'),
});

export interface SafetyInspectionTypeCatalogItem {
  id: string;
  code: string;
  name: string;
  archivedAt: Date | null;
  isSystem: boolean;
}

export interface SafetyInspectionTypeCatalogInput {
  id: string | null;
  code: string;
  name: string;
}
