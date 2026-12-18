import type { MaterialGroup } from '@/project/material-groups/model/material-group';
import type { Material } from '@/project/materials/model/material';
import { describe, expect, it } from 'vitest';
import type { MaterialLabelTemplate } from '../model/material-label-template';
import {
  getMaterialBindingValue,
  resolveLabelTemplateRecommendation,
} from './material-label-design';

function makeMaterial(
  id: string,
  groupId: string | null,
  assetType: Material['assetType'] = null,
): Material {
  return {
    id,
    code: `VT-${id}`,
    assetType,
    modelId: 'model-1',
    modelSnapshot: {
      id: 'model-1',
      code: 'MVT-1',
      name: 'Máy đo',
      groupId,
      description: '',
      externalCodes: [],
      linkedCodes: [],
      manufacturer: '',
      unit: 'Cái',
      unitPriceDefault: null,
      requiresInspection: false,
      inspectionIntervalValue: 1,
      inspectionIntervalUnit: 'month',
      skipInitialInspection: false,
      useGroupSafetyInspectionChecklist: false,
      specifications: [],
      images: [],
      capturedAt: new Date(),
    },
    modelImage: null,
    modelImages: [],
    useModelImages: true,
    placedIntoServiceDate: null,
    manufacturedDate: null,
    expiryDate: null,
    capitalSourceId: null,
    capitalSourceName: null,
    unitPriceOverride: null,
    modelSafetyInspectionConfig: {
      requiresInspection: false,
      inspectionIntervalValue: 1,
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
    serialNumber: null,
    linkedCodes: [],
    ownerPartyId: null,
    ownerSnapshot: {
      kind: 'eps',
      type: 'department',
      partyId: null,
      catalogPartyId: null,
      departmentId: null,
      departmentCode: null,
      departmentName: null,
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
      code: 'P1',
      name: 'Phòng 1',
      representativeName: '',
      phone: '',
      email: '',
      capturedAt: new Date(),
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
    createdAt: new Date(),
    updatedAt: new Date(),
    publicSpecificationSettings: {},
  };
}

function makeGroup(
  id: string,
  parentId: string | null,
  recommendedLabelTemplateIds: string[] = [],
  defaultLabelTemplateId: string | null = null,
): MaterialGroup {
  return {
    id,
    code: id,
    name: id,
    parentId,
    description: '',
    specifications: [],
    recommendedLabelTemplateIds,
    defaultLabelTemplateId,
    isActive: true,
    createdAt: new Date(),
    updatedAt: new Date(),
  };
}

function makeTemplate(
  id: string,
  overrides: Partial<MaterialLabelTemplate> = {},
): MaterialLabelTemplate {
  return {
    id,
    name: id,
    description: null,
    widthMm: 60,
    heightMm: 35,
    design: { version: 1, objects: [] },
    isDefault: false,
    isActive: true,
    recommendedAssetTypes: [],
    defaultAssetTypes: [],
    recommendedGroupIds: [],
    defaultGroupIds: [],
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  };
}

describe('material-label-design assetType and recommendation', () => {
  it('resolves dynamic codeLabel binding by assetType', () => {
    expect(
      getMaterialBindingValue(
        makeMaterial('1', null, 'fixed_asset'),
        'codeLabel',
      ),
    ).toBe('Mã TSCĐ');
    expect(
      getMaterialBindingValue(
        makeMaterial('2', null, 'tool_equipment'),
        'codeLabel',
      ),
    ).toBe('Mã CCDC');
    expect(
      getMaterialBindingValue(makeMaterial('3', null, null), 'codeLabel'),
    ).toBe('Mã thiết bị');
  });

  it('inherits group recommendations and narrows by material assetType', () => {
    const groups = [
      makeGroup('root', null, ['tpl-tscd', 'tpl-ccdc'], 'tpl-tscd'),
      makeGroup('child', 'root'),
    ];
    const templates = [
      makeTemplate('tpl-global', { isDefault: true }),
      makeTemplate('tpl-tscd', {
        recommendedAssetTypes: ['fixed_asset'],
        defaultAssetTypes: ['fixed_asset'],
      }),
      makeTemplate('tpl-ccdc', {
        recommendedAssetTypes: ['tool_equipment'],
        defaultAssetTypes: ['tool_equipment'],
      }),
    ];

    const forTscd = resolveLabelTemplateRecommendation(
      [makeMaterial('m1', 'child', 'fixed_asset')],
      groups,
      templates,
    );
    expect([...forTscd.recommendedTemplateIds]).toEqual(['tpl-tscd']);
    expect(forTscd.defaultTemplateId).toBe('tpl-tscd');

    const forCcdc = resolveLabelTemplateRecommendation(
      [makeMaterial('m2', 'child', 'tool_equipment')],
      groups,
      templates,
    );
    expect([...forCcdc.recommendedTemplateIds]).toEqual(['tpl-ccdc']);
    expect(forCcdc.defaultTemplateId).toBe('tpl-ccdc');
  });

  it('falls back to assetType default when group has no recommendation', () => {
    const templates = [
      makeTemplate('tpl-global', { isDefault: true }),
      makeTemplate('tpl-ccdc', {
        recommendedAssetTypes: ['tool_equipment'],
        defaultAssetTypes: ['tool_equipment'],
      }),
    ];

    const result = resolveLabelTemplateRecommendation(
      [makeMaterial('m1', 'unknown-group', 'tool_equipment')],
      [],
      templates,
    );
    expect(result.defaultTemplateId).toBe('tpl-ccdc');
  });
});
