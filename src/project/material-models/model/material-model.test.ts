import { describe, expect, it } from 'vitest';
import {
  buildModelSpecificationsForSave,
  mergeMaterialModelSpecifications,
  splitModelSpecificationsByGroup,
  type MaterialModelSpecification,
} from './material-model';

const groupSpecs: MaterialModelSpecification[] = [
  {
    id: '11111111-1111-4111-8111-111111111111',
    name: 'Điện áp',
    dataType: 'text',
    isList: false,
    isPublic: true,
    values: ['220V'],
    valueLabels: [],
  },
  {
    id: '22222222-2222-4222-8222-222222222222',
    name: 'Cân nặng',
    dataType: 'weight',
    isList: false,
    isPublic: false,
    values: [],
    valueLabels: [],
  },
];

const ownModelSpec: MaterialModelSpecification = {
  id: '33333333-3333-4333-8333-333333333333',
  name: 'Công suất',
  dataType: 'text',
  isList: false,
  isPublic: true,
  values: ['5kW'],
  valueLabels: [],
};

describe('material model specification inheritance helpers', () => {
  it('merges group defaults and model overrides without duplicating group ids', () => {
    const modelSpecs: MaterialModelSpecification[] = [
      {
        ...groupSpecs[0],
        values: ['380V'],
        isPublic: false,
      },
      ownModelSpec,
    ];

    const merged = mergeMaterialModelSpecifications(groupSpecs, modelSpecs);

    expect(merged).toHaveLength(3);
    expect(merged[0]).toMatchObject({
      id: groupSpecs[0].id,
      name: 'Điện áp',
      values: ['380V'],
      isPublic: false,
    });
    expect(merged[1]).toEqual(groupSpecs[1]);
    expect(merged[2]).toEqual(ownModelSpec);
  });

  it('splits saved model specs into group overrides and model-only fields', () => {
    const savedModelSpecs: MaterialModelSpecification[] = [
      {
        ...groupSpecs[1],
        values: ['12 kg'],
      },
      ownModelSpec,
    ];

    const { groupOverrides, ownSpecifications } =
      splitModelSpecificationsByGroup(groupSpecs, savedModelSpecs);

    expect(groupOverrides).toEqual({
      [groupSpecs[1].id]: {
        values: ['12 kg'],
        valueLabels: [],
        isPublic: false,
      },
    });
    expect(ownSpecifications).toEqual([ownModelSpec]);
  });

  it('persists only overridden group specs alongside own specs when saving', () => {
    const toSave = buildModelSpecificationsForSave(
      groupSpecs,
      {
        [groupSpecs[0].id]: {
          values: ['220V'],
          valueLabels: [],
          isPublic: true,
        },
        [groupSpecs[1].id]: {
          values: ['12 kg'],
          valueLabels: [],
          isPublic: true,
        },
      },
      [ownModelSpec],
    );

    expect(toSave).toHaveLength(2);
    expect(toSave[0]).toMatchObject({
      id: groupSpecs[1].id,
      values: ['12 kg'],
      isPublic: true,
    });
    expect(toSave[1]).toEqual(ownModelSpec);
  });
});
