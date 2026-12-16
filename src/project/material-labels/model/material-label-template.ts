import type { MaterialAssetType } from '@/project/materials/model/material-asset-type';

export interface MaterialLabelTemplateDesign {
  version: number;
  [key: string]: unknown;
}

export interface MaterialLabelTemplate {
  id: string;
  name: string;
  description: string | null;
  widthMm: number;
  heightMm: number;
  design: MaterialLabelTemplateDesign;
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
  design: MaterialLabelTemplateDesign;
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
