/**
 * Mẫu thiết bị ("iPhone 17 Pro") — template gom nhiều thiết bị thật cùng loại.
 * Mock-first, example-only.
 */
import type {
  ListSelectionMode,
  SpecDataType,
  SpecOption,
  SpecValue,
} from './spec-definition';

export type ExampleMaterialModelSpecSource = 'catalog' | 'custom';

/** Cách giá trị thông số ứng xử khi tạo/sửa thiết bị thật từ mẫu. */
export type MaterialValueMode = 'locked' | 'editable';

export const MATERIAL_VALUE_MODE_LABELS: Record<MaterialValueMode, string> = {
  locked: 'Khóa theo mẫu',
  editable: 'Thiết bị nhập riêng',
};

export interface CustomSpecDefinition {
  code: string;
  name: string;
  dataType: SpecDataType;
  unit?: string;
  options?: SpecOption[];
  defaultSelectionMode?: ListSelectionMode;
  defaultValue?: SpecValue;
  description?: string;
}

export const EXAMPLE_MATERIAL_MODEL_SPEC_SOURCE_LABELS: Record<
  ExampleMaterialModelSpecSource,
  string
> = {
  catalog: 'Từ danh mục',
  custom: 'Riêng của mẫu',
};

export interface ExampleMaterialModelSpec {
  /** ID thông số trong phạm vi mẫu; catalog specs thường dùng chính specDefinitionId. */
  id: string;
  source: ExampleMaterialModelSpecSource;
  specDefinitionId?: string;
  customDefinition?: CustomSpecDefinition;
  labelOverride?: string;
  partKey?: string;
  selectionModeOverride?: ListSelectionMode;
  valueSetIdOverride?: string;
  optionSource?: ExampleMaterialModelSpecOptionSource;
  materialValueMode: MaterialValueMode;
  /** Giá trị khóa theo mẫu hoặc giá trị mặc định khi thiết bị được nhập riêng. */
  defaultValue?: SpecValue;
  isRequired: boolean;
  sortOrder: number;
}

export type ExampleMaterialModelSpecOptionSource =
  { mode: 'inherit' } | { mode: 'subset'; optionIds: string[] };

export interface ExampleMaterialModel {
  id: string;
  code: string;
  name: string;
  isActive?: boolean;
  createdAt?: string;
  updatedAt?: string;
  description?: string;
  /** Xuất xứ. */
  origin?: string;
  groupId: string;
  imageUrls: string[];
  specs: ExampleMaterialModelSpec[];
  /** "Quản lý an toàn" — bật thì gắn bảng kiểm định. */
  isSafetyManaged?: boolean;
  /** FK -> InspectionTable, chỉ khi isSafetyManaged. */
  inspectionTableId?: string;
}
