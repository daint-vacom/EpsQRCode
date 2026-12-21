import type { MaterialAssetType } from '@/project/materials/model/material-asset-type';

export const MATERIAL_LABEL_TEMPLATE_MANAGE_PERMISSIONS = [
  'material_catalog:material_group:manage',
  'material_catalog:material_model:manage',
] as const;

export type LbxObjectKind = 'text' | 'qrcode' | 'barcode' | 'image' | 'shape';

export type MaterialLabelBindingTarget =
  | 'code'
  | 'codeLabel'
  | 'name'
  | 'modelName'
  | 'serialNumber'
  | 'ownerName'
  | 'ownerCode'
  | 'placedIntoServiceDate'
  | 'expiryDate'
  | 'manufacturedDate'
  | 'qrUrl'
  | 'print.labelNote'
  | 'static';

export interface LbxTableGrid {
  xStopsMm: number[];
  yStopsMm: number[];
  borderStyle?: 'solid' | 'none';
}

export interface LbxTemplateObject {
  objectName: string;
  kind: LbxObjectKind;
  sampleText?: string;
  protocol?: string;
  barcodeIndex?: number;
  xMm: number;
  yMm: number;
  widthMm: number;
  heightMm: number;
  angle?: number;
  fontName?: string;
  fontSizePt?: number;
  bold?: boolean;
  italic?: boolean;
  alignment?: 'left' | 'center' | 'right';
  verticalAlignment?: 'top' | 'middle' | 'bottom';
  tableRow?: number;
  tableCol?: number;
  tableGrid?: LbxTableGrid;
  imageEntryPath?: string;
  imageDataUrl?: string;
  strokeWidthMm?: number;
  strokeColor?: string;
  fillColor?: string;
}

export interface LbxFieldMapping {
  objectName: string;
  objectKind: LbxObjectKind;
  binding: MaterialLabelBindingTarget;
}

export interface MaterialLabelLbxSchema {
  version: number;
  paperWidthMm: number;
  paperHeightMm: number;
  orientation?: 'landscape' | 'portrait';
  objects: LbxTemplateObject[];
  mappings: LbxFieldMapping[];
}

export interface MaterialLabelTemplate {
  id: string;
  name: string;
  description: string | null;
  widthMm: number;
  heightMm: number;
  tapeWidthMm: number | null;
  lbxStoragePath: string | null;
  lbxFileName: string | null;
  lbxFileHash: string | null;
  lbxFileSize: number | null;
  lbxSchema: MaterialLabelLbxSchema;
  isDefault: boolean;
  isActive: boolean;
  recommendedAssetTypes?: MaterialAssetType[];
  defaultAssetTypes?: MaterialAssetType[];
  recommendedGroupIds?: string[];
  defaultGroupIds?: string[];
  createdAt: Date;
  updatedAt: Date;
}

export interface MaterialLabelTemplateInput {
  id: string | null;
  name: string;
  description: string;
  widthMm: number;
  heightMm: number;
  tapeWidthMm: number | null;
  lbxStoragePath: string | null;
  lbxFileName: string | null;
  lbxFileHash: string | null;
  lbxFileSize: number | null;
  lbxSchema: MaterialLabelLbxSchema;
  isDefault: boolean;
  isActive: boolean;
  recommendedAssetTypes?: MaterialAssetType[];
  defaultAssetTypes?: MaterialAssetType[];
  recommendedGroupIds?: string[];
  defaultGroupIds?: string[];
}

export interface MaterialLabelTemplatePreference {
  materialId: string;
  templateId: string | null;
  lastPrintedAt: Date;
}

export interface MaterialLabelPrintSnapshot {
  materialId: string;
  templateId: string | null;
  templateSnapshot: MaterialLabelTemplate | null;
  previewSvg: string | null;
  lastPrintedAt: Date;
}

export interface MaterialLabelTemplateRow extends MaterialLabelTemplate {
  sizeLabel: string;
  statusLabel: string;
  defaultLabel: string;
}

export interface MaterialLabelTemplateFilterSummary {
  total: number;
  active: number;
  inactive: number;
  default: number;
  notDefault: number;
}

export type LabelCutMode = 'half-cut-chain' | 'auto-cut' | 'chain-only';

export type PrintBatchItemStatus =
  'pending' | 'printing' | 'printed' | 'failed';
