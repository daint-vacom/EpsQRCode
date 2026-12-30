import { z } from 'zod';

export const CUSTOM_FIELD_ENTITY_TYPES = ['employee'] as const;

export type CustomFieldEntityType = (typeof CUSTOM_FIELD_ENTITY_TYPES)[number];

export const CUSTOM_FIELD_ENTITY_META: Record<
  CustomFieldEntityType,
  { label: string }
> = {
  employee: {
    label: 'Nhân viên',
  },
};

export const CUSTOM_FIELD_TYPES = ['text', 'number', 'select'] as const;
export type CustomFieldType = (typeof CUSTOM_FIELD_TYPES)[number];

export const customFieldFormSchema = z.object({
  label: z.string().trim().min(1, 'Vui lòng nhập tên trường.'),
  key: z
    .string()
    .trim()
    .min(1, 'Vui lòng nhập mã trường.')
    .regex(
      /^[a-z][a-z0-9_]*$/,
      'Mã chỉ gồm chữ thường, số, dấu gạch dưới và bắt đầu bằng chữ cái.',
    ),
  fieldType: z.enum(CUSTOM_FIELD_TYPES),
  isRequired: z.boolean(),
  isActive: z.boolean(),
});

export type CustomFieldFormValues = z.infer<typeof customFieldFormSchema>;

export interface CustomFieldOptionInput {
  value: string;
  label: string;
}

export const emptyCustomFieldForm: CustomFieldFormValues = {
  label: '',
  key: '',
  fieldType: 'text',
  isRequired: false,
  isActive: true,
};

export const CUSTOM_FIELD_TYPE_LABELS: Record<CustomFieldType, string> = {
  text: 'Chữ',
  number: 'Số',
  select: 'Danh sách lựa chọn',
};

export interface CustomFieldOption extends CustomFieldOptionInput {
  id: string;
  sortOrder: number;
  isActive: boolean;
}

export interface CustomField {
  id: string;
  entityType: CustomFieldEntityType;
  key: string;
  label: string;
  fieldType: CustomFieldType;
  isRequired: boolean;
  isActive: boolean;
  sortOrder: number;
  options: CustomFieldOption[];
  createdAt: Date;
  updatedAt: Date;
}
