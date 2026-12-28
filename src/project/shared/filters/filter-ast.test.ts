import { describe, expect, it } from 'vitest';
import {
  buildColumnFilterAst,
  countActiveColumnFilters,
  mergeFilterGroups,
  sanitizeFilterGroupForQuery,
  type ColumnFilterBindings,
} from './filter-ast';

describe('column filter AST helpers', () => {
  const bindings = {
    identity: {
      kind: 'search',
      field: ['code', 'displayName', 'serialNumber'],
    },
    code: {
      kind: 'search',
      field: 'code',
    },
    availability: {
      kind: 'selectSearch',
      field: 'isActive',
      valueType: 'boolean',
    },
    group: {
      kind: 'multiSelect',
      field: 'groupId',
      includeDescendants: true,
    },
    price: {
      kind: 'numberRange',
      field: 'effectiveUnitPrice',
    },
    placedDate: {
      kind: 'dateRange',
      field: 'placedIntoServiceDate',
    },
    custody: {
      kind: 'custom',
      toRule: (value, ruleId) => {
        if (!Array.isArray(value) || value.length === 0) return null;
        return {
          id: ruleId,
          conjunction: 'or',
          rules: [
            {
              id: `${ruleId}:loaned`,
              conjunction: 'and',
              rules: [
                {
                  id: `${ruleId}:loaned:status`,
                  field: 'status',
                  op: 'eq',
                  value: 'loaned',
                },
                {
                  id: `${ruleId}:loaned:party`,
                  field: 'borrowerPartyId',
                  op: 'in',
                  value,
                },
              ],
            },
            {
              id: `${ruleId}:owned`,
              conjunction: 'and',
              rules: [
                {
                  id: `${ruleId}:owned:status`,
                  field: 'status',
                  op: 'neq',
                  value: 'loaned',
                },
                {
                  id: `${ruleId}:owned:party`,
                  field: 'ownerPartyId',
                  op: 'in',
                  value,
                },
              ],
            },
          ],
        };
      },
    },
  } satisfies ColumnFilterBindings;

  it('compiles empty values to an empty AND group', () => {
    const ast = buildColumnFilterAst(bindings, {
      identity: '   ',
      availability: '',
      group: [],
      price: ['', ''],
      placedDate: [null, null],
      custody: [],
    });

    expect(ast.conjunction).toBe('and');
    expect(ast.rules).toEqual([]);
    expect(
      countActiveColumnFilters(bindings, {
        identity: '   ',
        availability: '',
        group: [],
      }),
    ).toBe(0);
  });

  it('maps search, selectSearch, multiSelect, numberRange, dateRange, and custom rules', () => {
    const ast = buildColumnFilterAst(bindings, {
      identity: ' TB-01 ',
      code: 'AB',
      availability: 'false',
      group: ['grp-1', ' '],
      price: ['100', '500'],
      placedDate: ['2026-01-01', ''],
      custody: ['party-1'],
    });

    expect(
      countActiveColumnFilters(bindings, {
        identity: ' TB-01 ',
        code: 'AB',
        availability: 'false',
        group: ['grp-1', ' '],
        price: ['100', '500'],
        placedDate: ['2026-01-01', ''],
        custody: ['party-1'],
      }),
    ).toBe(7);

    expect(sanitizeFilterGroupForQuery(ast)).toEqual({
      conjunction: 'and',
      rules: [
        {
          conjunction: 'or',
          rules: [
            { field: 'code', op: 'contains', value: 'TB-01' },
            { field: 'displayName', op: 'contains', value: 'TB-01' },
            { field: 'serialNumber', op: 'contains', value: 'TB-01' },
          ],
        },
        { field: 'code', op: 'contains', value: 'AB' },
        { field: 'isActive', op: 'eq', value: false },
        {
          field: 'groupId',
          op: 'in',
          value: ['grp-1'],
          includeDescendants: true,
        },
        { field: 'effectiveUnitPrice', op: 'between', value: [100, 500] },
        { field: 'placedIntoServiceDate', op: 'gte', value: '2026-01-01' },
        {
          conjunction: 'or',
          rules: [
            {
              conjunction: 'and',
              rules: [
                { field: 'status', op: 'eq', value: 'loaned' },
                { field: 'borrowerPartyId', op: 'in', value: ['party-1'] },
              ],
            },
            {
              conjunction: 'and',
              rules: [
                { field: 'status', op: 'neq', value: 'loaned' },
                { field: 'ownerPartyId', op: 'in', value: ['party-1'] },
              ],
            },
          ],
        },
      ],
    });
  });

  it('supports single-ended numberRange (lte) and DateRangeValue / NumberRangeValue objects', () => {
    const ast = buildColumnFilterAst(bindings, { price: ['', '2500'] });
    expect(sanitizeFilterGroupForQuery(ast)).toEqual({
      conjunction: 'and',
      rules: [{ field: 'effectiveUnitPrice', op: 'lte', value: 2500 }],
    });

    const objectAst = buildColumnFilterAst(bindings, {
      price: { min: 100, max: 500 },
      placedDate: { from: '2026-01-01', to: '2026-12-31' },
    });
    expect(sanitizeFilterGroupForQuery(objectAst)).toEqual({
      conjunction: 'and',
      rules: [
        { field: 'effectiveUnitPrice', op: 'between', value: [100, 500] },
        {
          field: 'placedIntoServiceDate',
          op: 'between',
          value: ['2026-01-01', '2026-12-31'],
        },
      ],
    });
  });

  it('flattens top-level AND groups when merging and keeps OR groups intact', () => {
    const columnAst = buildColumnFilterAst(bindings, {
      availability: 'true',
      custody: ['party-1'],
    });
    const advancedAnd = {
      id: 'adv-and',
      conjunction: 'and' as const,
      rules: [
        { id: 'r1', field: 'condition', op: 'eq' as const, value: 'good' },
      ],
    };
    const advancedOr = {
      id: 'adv-or',
      conjunction: 'or' as const,
      rules: [
        {
          id: 'r2',
          field: 'assetType',
          op: 'eq' as const,
          value: 'fixed_asset',
        },
        {
          id: 'r3',
          field: 'assetType',
          op: 'eq' as const,
          value: 'unassigned',
        },
      ],
    };

    const merged = mergeFilterGroups(columnAst, advancedAnd, advancedOr);
    expect(merged.conjunction).toBe('and');
    expect(merged.rules).toHaveLength(4);
    expect(merged.rules[0]).toMatchObject({
      field: 'isActive',
      op: 'eq',
      value: true,
    });
    expect(merged.rules[1]).toMatchObject({
      id: 'col:custody',
      conjunction: 'or',
    });
    expect(merged.rules[2]).toMatchObject({
      field: 'condition',
      op: 'eq',
      value: 'good',
    });
    expect(merged.rules[3]).toMatchObject({ id: 'adv-or', conjunction: 'or' });
  });
});
