import { describe, expect, it } from 'vitest';
import {
  buildReportQueryPayload,
  countFilterLeafRules,
  createDefaultReportQuery,
  formatReportMeasureValue,
  fromSavedFilters,
  sanitizeFilterGroupForQuery,
  toSavedFilters,
} from './pivot-report';

describe('pivot-report model helpers', () => {
  it('sanitizes incomplete Notion filter rows and preserves nested groups', () => {
    const result = sanitizeFilterGroupForQuery({
      id: 'root',
      conjunction: 'and',
      rules: [
        { id: 'r1', field: 'code', op: 'contains', value: '   ' },
        { id: 'r2', field: 'isActive', op: 'eq', value: true },
        { id: 'r3', field: 'serialNumber', op: 'isEmpty' },
        {
          id: 'g1',
          conjunction: 'or',
          rules: [
            { id: 'r4', field: 'condition', op: 'eq', value: 'damaged' },
            { id: 'r5', field: 'groupId', op: 'in', value: [] },
          ],
        },
        {
          id: 'g2',
          conjunction: 'or',
          rules: [{ id: 'r6', field: 'modelId', op: 'in', value: [] }],
        },
      ],
    });

    expect(result).toEqual({
      conjunction: 'and',
      rules: [
        { field: 'isActive', op: 'eq', value: true },
        { field: 'serialNumber', op: 'isEmpty' },
        {
          conjunction: 'or',
          rules: [{ field: 'condition', op: 'eq', value: 'damaged' }],
        },
      ],
    });
  });

  it('counts leaf rules across nested groups', () => {
    expect(
      countFilterLeafRules({
        id: 'root',
        conjunction: 'and',
        rules: [
          { id: '1', field: 'code', op: 'contains', value: 'TB' },
          {
            id: 'g',
            conjunction: 'or',
            rules: [
              { id: '2', field: 'condition', op: 'eq', value: 'damaged' },
              { id: '3', field: 'status', op: 'eq', value: 'loaned' },
            ],
          },
        ],
      }),
    ).toBe(3);
  });

  it('strips mode-irrelevant fields when building API payload', () => {
    const query = createDefaultReportQuery('materials');
    const pivotPayload = buildReportQueryPayload({ ...query, mode: 'pivot' });
    expect(pivotPayload.columns).toEqual([]);
    expect(pivotPayload.columnDimension).toEqual({ field: 'assetType' });

    const groupPayload = buildReportQueryPayload({ ...query, mode: 'group' });
    expect(groupPayload.columnDimension).toBeNull();
    expect(groupPayload.rowDimensions).toEqual([{ field: 'orgDepartmentId' }]);

    const detailPayload = buildReportQueryPayload({ ...query, mode: 'detail' });
    expect(detailPayload.rowDimensions).toEqual([]);
    expect(detailPayload.measures).toEqual([]);
    expect(detailPayload.columnDimension).toBeNull();
    expect((detailPayload.columns as string[]).length).toBeGreaterThan(0);
  });

  it('round-trips saved view filters', () => {
    const original = createDefaultReportQuery('materials');
    original.mode = 'group';
    original.measures = ['materialCount', 'damagedCount'];
    const restored = fromSavedFilters(toSavedFilters(original));
    expect(restored.mode).toBe('group');
    expect(restored.measures).toEqual(['materialCount', 'damagedCount']);
    expect(restored.pagination.page).toBe(1);
  });

  it('formats numbers and currency values safely', () => {
    expect(formatReportMeasureValue(null, 'number')).toBe('—');
    expect(formatReportMeasureValue(1250, 'number')).toContain('1');
    expect(formatReportMeasureValue(1000000, 'currency')).toContain('đ');
  });
});
