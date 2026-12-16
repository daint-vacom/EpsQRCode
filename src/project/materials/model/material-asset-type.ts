export const MATERIAL_ASSET_TYPES = ['fixed_asset', 'tool_equipment'] as const;

export type MaterialAssetType = (typeof MATERIAL_ASSET_TYPES)[number];

export const MATERIAL_ASSET_TYPE_FILTER_VALUES = [
  ...MATERIAL_ASSET_TYPES,
  'unassigned',
] as const;

export type MaterialAssetTypeFilterValue =
  (typeof MATERIAL_ASSET_TYPE_FILTER_VALUES)[number];

export function normalizeMaterialAssetType(
  value: unknown,
): MaterialAssetType | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (trimmed === 'fixed_asset' || trimmed === 'tool_equipment') {
    return trimmed;
  }
  return null;
}

export function getMaterialAssetTypeMessageId(
  assetType: MaterialAssetType | null | undefined,
): string {
  switch (assetType) {
    case 'fixed_asset':
      return 'project.materials.assetType.fixedAsset';
    case 'tool_equipment':
      return 'project.materials.assetType.toolEquipment';
    default:
      return 'project.materials.assetType.unassigned';
  }
}

export function getMaterialAssetTypeShortMessageId(
  assetType: MaterialAssetType | null | undefined,
): string {
  switch (assetType) {
    case 'fixed_asset':
      return 'project.materials.assetType.fixedAssetShort';
    case 'tool_equipment':
      return 'project.materials.assetType.toolEquipmentShort';
    default:
      return 'project.materials.assetType.unassigned';
  }
}

export function getMaterialCodeLabelMessageId(
  assetType: MaterialAssetType | null | undefined,
): string {
  switch (assetType) {
    case 'fixed_asset':
      return 'project.materials.fields.codeFixedAsset';
    case 'tool_equipment':
      return 'project.materials.fields.codeToolEquipment';
    default:
      return 'project.materials.fields.code';
  }
}

export function getMaterialCodeLabelFallback(
  assetType: MaterialAssetType | null | undefined,
): string {
  switch (assetType) {
    case 'fixed_asset':
      return 'Mã TSCĐ';
    case 'tool_equipment':
      return 'Mã CCDC';
    default:
      return 'Mã thiết bị';
  }
}
