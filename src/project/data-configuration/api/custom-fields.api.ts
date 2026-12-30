import { epsApi, epsGraphql } from '@/features/eps/api/eps-api-client';
import type { CustomFieldEditorRow } from '../forms/custom-fields-editor';
import type {
  CustomField,
  CustomFieldEntityType,
  CustomFieldOptionInput,
} from '../model/custom-field';

export async function loadCustomFields(
  entityType: CustomFieldEntityType,
): Promise<CustomField[]> {
  const { customFields } = await epsGraphql<{
    customFields: (Omit<CustomField, 'options' | 'createdAt' | 'updatedAt'> & {
      options: CustomFieldOptionInput[];
      createdDate: string;
      updatedDate: string;
    })[];
  }>(
    `query ($entityType: String!) {
      customFields(entityType: $entityType) {
        id entityType key label fieldType isRequired isActive sortOrder
        options { value label }
        createdDate updatedDate
      }
    }`,
    { entityType },
  );
  return customFields.map(({ createdDate, updatedDate, ...field }) => ({
    ...field,
    // BE chỉ lưu value và label; trang nhân viên còn đọc id và isActive.
    options: field.options.map((option, index) => ({
      ...option,
      id: option.value,
      sortOrder: index,
      isActive: true,
    })),
    createdAt: new Date(createdDate),
    updatedAt: new Date(updatedDate),
  }));
}

export async function saveCustomFields(
  entityType: CustomFieldEntityType,
  fields: CustomFieldEditorRow[],
): Promise<void> {
  await epsApi.put(`/custom-fields/${entityType}`, { fields });
}
