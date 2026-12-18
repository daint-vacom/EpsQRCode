import type { MaterialGroup } from '@/project/material-groups/model/material-group';
import type { Material } from '@/project/materials/model/material';
import {
  getMaterialCodeLabelFallback,
  normalizeMaterialAssetType,
  type MaterialAssetType,
} from '@/project/materials/model/material-asset-type';
import { getMaterialQrUrl } from '@/project/materials/utils/material-qr';
import { formatDate } from '@/lib/date';
import type {
  LbxFieldMapping,
  MaterialLabelBindingTarget,
  MaterialLabelTemplate,
} from '../model/material-label-template';

export const MATERIAL_LABEL_NOTE_BINDING = 'print.labelNote' as const;

export const BROTHER_TAPE_WIDTHS_MM = [3.5, 6, 9, 12, 18, 24, 36] as const;

export const MATERIAL_LABEL_BINDING_OPTIONS: ReadonlyArray<{
  key: MaterialLabelBindingTarget;
  messageId: string;
  compatibleKinds: ReadonlyArray<'text' | 'qrcode' | 'barcode'>;
}> = [
  {
    key: 'static',
    messageId: 'project.materialLabels.bindings.static',
    compatibleKinds: ['text', 'qrcode', 'barcode'],
  },
  {
    key: 'qrUrl',
    messageId: 'project.materialLabels.materialFields.qrCode',
    compatibleKinds: ['qrcode', 'barcode', 'text'],
  },
  {
    key: 'code',
    messageId: 'project.materialLabels.materialFields.code',
    compatibleKinds: ['text', 'qrcode', 'barcode'],
  },
  {
    key: 'codeLabel',
    messageId: 'project.materialLabels.materialFields.codeLabel',
    compatibleKinds: ['text'],
  },
  {
    key: 'name',
    messageId: 'project.materialLabels.materialFields.name',
    compatibleKinds: ['text'],
  },
  {
    key: 'modelName',
    messageId: 'project.materialLabels.materialFields.modelName',
    compatibleKinds: ['text'],
  },
  {
    key: 'serialNumber',
    messageId: 'project.materialLabels.materialFields.serialNumber',
    compatibleKinds: ['text', 'barcode', 'qrcode'],
  },
  {
    key: 'ownerName',
    messageId: 'project.materialLabels.materialFields.ownerName',
    compatibleKinds: ['text'],
  },
  {
    key: 'ownerCode',
    messageId: 'project.materialLabels.materialFields.ownerCode',
    compatibleKinds: ['text', 'barcode'],
  },
  {
    key: 'placedIntoServiceDate',
    messageId: 'project.materialLabels.materialFields.placedIntoServiceDate',
    compatibleKinds: ['text'],
  },
  {
    key: 'expiryDate',
    messageId: 'project.materialLabels.materialFields.expiryDate',
    compatibleKinds: ['text'],
  },
  {
    key: 'manufacturedDate',
    messageId: 'project.materialLabels.materialFields.manufacturedDate',
    compatibleKinds: ['text'],
  },
  {
    key: MATERIAL_LABEL_NOTE_BINDING,
    messageId: 'project.materialLabels.print.labelNoteBinding',
    compatibleKinds: ['text'],
  },
];

export function getMaterialBindingValue(
  material: Material,
  binding: Exclude<MaterialLabelBindingTarget, 'static'>,
  labelNote = '',
): string {
  switch (binding) {
    case 'code':
      return material.code;
    case 'codeLabel':
      return getMaterialCodeLabelFallback(material.assetType);
    case 'name':
      return material.nameOverride?.trim() || material.modelSnapshot.name;
    case 'modelName':
      return material.modelSnapshot.name;
    case 'serialNumber':
      return material.serialNumber ?? '';
    case 'ownerName':
      return material.ownerSnapshot.name;
    case 'ownerCode':
      return material.ownerSnapshot.code;
    case 'placedIntoServiceDate':
      return formatDate(material.placedIntoServiceDate);
    case 'expiryDate':
      return formatDate(material.expiryDate);
    case 'manufacturedDate':
      return formatDate(material.manufacturedDate);
    case 'qrUrl':
      return getMaterialQrUrl(material.id);
    case MATERIAL_LABEL_NOTE_BINDING:
      return labelNote;
  }
}

export function templateHasLabelNoteBinding(
  template: MaterialLabelTemplate | null | undefined,
): boolean {
  const mappings = template?.lbxSchema?.mappings ?? [];
  return mappings.some(
    (mapping) => mapping.binding === MATERIAL_LABEL_NOTE_BINDING,
  );
}

export function getTemplateBoundFieldMessageIds(
  template: MaterialLabelTemplate | null | undefined,
): string[] {
  const mappings = template?.lbxSchema?.mappings ?? [];
  const seen = new Set<string>();
  const messageIds: string[] = [];

  for (const mapping of mappings) {
    if (mapping.binding === 'static' || seen.has(mapping.binding)) continue;
    const option = MATERIAL_LABEL_BINDING_OPTIONS.find(
      (candidate) => candidate.key === mapping.binding,
    );
    if (option) {
      seen.add(mapping.binding);
      messageIds.push(option.messageId);
    }
  }

  return messageIds;
}

export interface ResolvedPrintPayloadFields {
  textFields: Record<string, string>;
  barcodeFields: Record<string, string>;
}

export function resolvePrintPayloadFields(
  mappings: readonly LbxFieldMapping[],
  material: Material,
  labelNote = '',
): ResolvedPrintPayloadFields {
  const textFields: Record<string, string> = {};
  const barcodeFields: Record<string, string> = {};

  for (const mapping of mappings) {
    if (mapping.binding === 'static') continue;
    const value = getMaterialBindingValue(material, mapping.binding, labelNote);
    if (mapping.objectKind === 'qrcode' || mapping.objectKind === 'barcode') {
      barcodeFields[mapping.objectName] = value;
    } else if (mapping.objectKind === 'text') {
      textFields[mapping.objectName] = value;
    }
  }

  return { textFields, barcodeFields };
}

export function createSamplePreviewMaterial(
  sampleMaterialId = '00000000-0000-4000-8000-000000000001',
): Material {
  const now = new Date();
  return {
    id: sampleMaterialId,
    code: 'EPS-TB-00128',
    assetType: 'fixed_asset',
    modelId: 'sample-model',
    modelSnapshot: {
      id: 'sample-model',
      code: 'FLUKE-87V',
      name: 'Đồng hồ vạn năng Fluke 87V',
      groupId: null,
      description: '',
      externalCodes: [],
      linkedCodes: [],
      manufacturer: 'Fluke',
      unit: 'Cái',
      unitPriceDefault: null,
      requiresInspection: false,
      inspectionIntervalValue: 12,
      inspectionIntervalUnit: 'month',
      skipInitialInspection: false,
      useGroupSafetyInspectionChecklist: false,
      specifications: [],
      images: [],
      capturedAt: now,
    },
    modelImage: null,
    modelImages: [],
    useModelImages: true,
    placedIntoServiceDate: '2026-01-01',
    manufacturedDate: '2025-10-15',
    expiryDate: '2026-06-01',
    capitalSourceId: null,
    capitalSourceName: null,
    unitPriceOverride: null,
    modelSafetyInspectionConfig: {
      requiresInspection: false,
      inspectionIntervalValue: 12,
      inspectionIntervalUnit: 'month',
      skipInitialInspection: false,
      safetyInspectionChecklist: [],
    },
    inspectionSettingsOverrideEnabled: false,
    requiresInspectionOverride: null,
    inspectionIntervalValueOverride: null,
    inspectionIntervalUnitOverride: null,
    safetyInspectionChecklistOverrideEnabled: false,
    safetyInspectionChecklistOverride: null,
    nameOverride: null,
    descriptionOverride: null,
    images: [],
    specificationOverrides: {},
    specificationOverrideLabels: {},
    serialNumber: 'SN-2026-87V-042',
    linkedCodes: [],
    ownerPartyId: null,
    ownerSnapshot: {
      kind: 'eps',
      type: 'department',
      partyId: null,
      catalogPartyId: null,
      departmentId: null,
      departmentCode: 'PXSC-01',
      departmentName: 'Phân xưởng Sửa chữa Điện',
      teamId: null,
      teamCode: null,
      teamName: null,
      employeeId: null,
      employeeCode: null,
      employeeName: null,
      sourceType: null,
      sourceId: null,
      departmentSourceId: null,
      teamSourceId: null,
      employeeSourceId: null,
      externalOrganizationId: null,
      warehouseId: null,
      scopePartyId: null,
      code: 'PXSC-01',
      name: 'Phân xưởng Sửa chữa Điện',
      representativeName: '',
      phone: '',
      email: '',
      capturedAt: now,
    },
    borrowerPartyId: null,
    borrowerSnapshot: null,
    condition: 'good',
    note: null,
    status: 'available',
    isActive: true,
    reservedHandoverId: null,
    reservationStatus: null,
    activeLoanHandoverId: null,
    version: 1,
    createdAt: now,
    updatedAt: now,
    publicSpecificationSettings: {},
  };
}

function getEffectiveGroupForLabelTemplates(
  groupsById: ReadonlyMap<string, MaterialGroup>,
  groupId: string | null | undefined,
): MaterialGroup | null {
  let current = groupId ? groupsById.get(groupId) : undefined;
  const visited = new Set<string>();
  while (current && !visited.has(current.id)) {
    visited.add(current.id);
    if (
      (current.recommendedLabelTemplateIds?.length ?? 0) > 0 ||
      Boolean(current.defaultLabelTemplateId)
    ) {
      return current;
    }
    current = current.parentId ? groupsById.get(current.parentId) : undefined;
  }
  return null;
}

function isTemplateCompatibleWithAssetType(
  template: MaterialLabelTemplate,
  assetType: MaterialAssetType | null,
): boolean {
  if (!assetType) return true;
  const scoped = template.recommendedAssetTypes ?? [];
  return scoped.length === 0 || scoped.includes(assetType);
}

export function resolveLabelTemplateRecommendation(
  materials: readonly Material[],
  groups: readonly MaterialGroup[],
  activeTemplates: readonly MaterialLabelTemplate[],
  preferredTemplateByMaterialId?: ReadonlyMap<string, string | null>,
): {
  recommendedTemplateIds: Set<string>;
  defaultTemplateId: string;
} {
  const activeIds = new Set(activeTemplates.map((template) => template.id));
  const groupsById = new Map(groups.map((group) => [group.id, group]));
  const distinctAssetTypes = new Set(
    materials.map((material) => normalizeMaterialAssetType(material.assetType)),
  );
  const commonAssetType =
    distinctAssetTypes.size === 1 ? ([...distinctAssetTypes][0] ?? null) : null;

  const effectiveGroups: MaterialGroup[] = [];
  const seenGroupIds = new Set<string>();
  for (const material of materials) {
    const effectiveGroup = getEffectiveGroupForLabelTemplates(
      groupsById,
      material.modelSnapshot.groupId,
    );
    if (effectiveGroup && !seenGroupIds.has(effectiveGroup.id)) {
      seenGroupIds.add(effectiveGroup.id);
      effectiveGroups.push(effectiveGroup);
    }
  }

  const recommendedTemplateIds = new Set<string>();
  for (const group of effectiveGroups) {
    for (const templateId of group.recommendedLabelTemplateIds ?? []) {
      if (!activeIds.has(templateId)) continue;
      const template = activeTemplates.find((item) => item.id === templateId);
      if (
        template &&
        isTemplateCompatibleWithAssetType(template, commonAssetType)
      ) {
        recommendedTemplateIds.add(templateId);
      }
    }
  }

  if (commonAssetType) {
    for (const template of activeTemplates) {
      if (
        (template.recommendedAssetTypes ?? []).includes(commonAssetType) &&
        (effectiveGroups.length === 0 ||
          recommendedTemplateIds.size === 0 ||
          recommendedTemplateIds.has(template.id))
      ) {
        recommendedTemplateIds.add(template.id);
      }
    }
  }

  if (preferredTemplateByMaterialId && materials.length > 0) {
    const previousIds = materials.map((material) =>
      preferredTemplateByMaterialId.get(material.id),
    );
    const firstId = previousIds[0];
    if (
      firstId &&
      activeIds.has(firstId) &&
      previousIds.every((id) => id === firstId)
    ) {
      return { recommendedTemplateIds, defaultTemplateId: firstId };
    }
  }

  const groupDefaults = effectiveGroups
    .map((group) => group.defaultLabelTemplateId)
    .filter((id): id is string => Boolean(id && activeIds.has(id)));
  const uniqueGroupDefaults = [...new Set(groupDefaults)];
  if (uniqueGroupDefaults.length === 1) {
    const candidate = activeTemplates.find(
      (item) => item.id === uniqueGroupDefaults[0],
    );
    if (
      candidate &&
      isTemplateCompatibleWithAssetType(candidate, commonAssetType)
    ) {
      return { recommendedTemplateIds, defaultTemplateId: candidate.id };
    }
  }

  if (commonAssetType) {
    const groupRecommendedTemplates = activeTemplates.filter((template) =>
      effectiveGroups.some((group) =>
        (group.recommendedLabelTemplateIds ?? []).includes(template.id),
      ),
    );
    const groupTypeDefault = groupRecommendedTemplates.find((template) =>
      (template.defaultAssetTypes ?? []).includes(commonAssetType),
    );
    if (groupTypeDefault) {
      return {
        recommendedTemplateIds,
        defaultTemplateId: groupTypeDefault.id,
      };
    }
    const groupTypeScoped = groupRecommendedTemplates.find((template) =>
      (template.recommendedAssetTypes ?? []).includes(commonAssetType),
    );
    if (groupTypeScoped) {
      return {
        recommendedTemplateIds,
        defaultTemplateId: groupTypeScoped.id,
      };
    }

    const globalTypeDefault = activeTemplates.find((template) =>
      (template.defaultAssetTypes ?? []).includes(commonAssetType),
    );
    if (globalTypeDefault) {
      return {
        recommendedTemplateIds,
        defaultTemplateId: globalTypeDefault.id,
      };
    }
    const globalTypeScoped = activeTemplates.find((template) =>
      (template.recommendedAssetTypes ?? []).includes(commonAssetType),
    );
    if (globalTypeScoped) {
      return {
        recommendedTemplateIds,
        defaultTemplateId: globalTypeScoped.id,
      };
    }
  }

  if (uniqueGroupDefaults.length === 1) {
    return {
      recommendedTemplateIds,
      defaultTemplateId: uniqueGroupDefaults[0],
    };
  }
  const firstRecommended = activeTemplates.find((template) =>
    recommendedTemplateIds.has(template.id),
  );
  if (firstRecommended) {
    return {
      recommendedTemplateIds,
      defaultTemplateId: firstRecommended.id,
    };
  }

  const fallbackId =
    activeTemplates.find((template) => template.isDefault)?.id ??
    activeTemplates[0]?.id ??
    '';
  return { recommendedTemplateIds, defaultTemplateId: fallbackId };
}
