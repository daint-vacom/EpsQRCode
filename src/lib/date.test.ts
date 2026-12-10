import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  formatDate,
  formatDateTime,
  formatRelative,
  formatTime,
  parseApiTimestamps,
  serializeApiDates,
} from './date';
import { setValidationLocale } from './validation';

describe('date helpers', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-06-17T10:00:00+07:00'));
    setValidationLocale('vi');
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('formats relative time with the active Vietnamese locale', () => {
    expect(formatRelative('2026-06-17T09:59:00+07:00')).toBe('1 phút trước');
  });

  it('formats date and time values with Vietnamese formats', () => {
    const value = '2026-06-17T09:05:00+07:00';

    expect(formatDate(value)).toBe('17/06/2026');
    expect(formatDateTime(value)).toBe('17/06/2026 09:05');
    expect(formatTime(value)).toBe('09:05');
  });

  it('returns an empty string for invalid or missing input', () => {
    expect(formatDate(null)).toBe('');
    expect(formatDate(undefined)).toBe('');
    expect(formatDateTime('not-a-date')).toBe('');
    expect(formatRelative(Number.NaN)).toBe('');
  });

  it('parses timestamp fields while preserving date-only values and revision tokens', () => {
    const revision = '2026-06-17T09:05:00.123456+07:00';
    const parsed = parseApiTimestamps({
      inspected_at: '2026-06-17T02:05:00.123Z',
      createdAt: '2026-06-17T02:05:00.123Z',
      due_date: '2026-06-17',
      note: '2026-06-17T02:05:00.123Z',
      modelUpdatedAt: revision,
      metadata: { createdAt: '2026-06-17T02:05:00.123Z' },
      checklist_result: [{ inspectedAt: '2026-06-17T02:05:00.123Z' }],
      model_snapshot: { capturedAt: '2026-06-17T02:05:00.123Z' },
      from_state: { updatedAt: '2026-06-17T02:05:00.123Z' },
    }) as Record<string, unknown>;

    expect(parsed.inspected_at).toBeInstanceOf(Date);
    expect(parsed.createdAt).toBeInstanceOf(Date);
    expect(parsed.due_date).toBe('2026-06-17');
    expect(parsed.note).toBe('2026-06-17T02:05:00.123Z');
    expect(parsed.modelUpdatedAt).toBe(revision);
    expect((parsed.metadata as Record<string, unknown>).createdAt).toBe(
      '2026-06-17T02:05:00.123Z',
    );
    expect(
      (parsed.checklist_result as Array<Record<string, unknown>>)[0]
        .inspectedAt,
    ).toBe('2026-06-17T02:05:00.123Z');
    expect(
      (parsed.model_snapshot as Record<string, unknown>).capturedAt,
    ).toBeInstanceOf(Date);
    expect((parsed.from_state as Record<string, unknown>).updatedAt).toBe(
      '2026-06-17T02:05:00.123Z',
    );
  });

  it('serializes Date values recursively without changing date-only strings', () => {
    const serialized = serializeApiDates({
      body: [{ inspectedAt: new Date('2026-06-17T02:05:00.123Z') }],
      dueDate: '2026-06-17',
    }) as { body: Array<{ inspectedAt: string }>; dueDate: string };

    expect(serialized.body[0].inspectedAt).toBe('2026-06-17T02:05:00.123Z');
    expect(serialized.dueDate).toBe('2026-06-17');
  });
});
