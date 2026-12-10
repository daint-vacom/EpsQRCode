import type { Locale } from '@/i18n/config';
import {
  format as formatDateFns,
  formatDistanceToNow,
  isValid,
} from 'date-fns';
import { vi } from 'date-fns/locale/vi';
import { getValidationLocale } from './validation';

export type DateInput = Date | string | number | null | undefined;

const ISO_TIMESTAMP_RE =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/;
const TIMESTAMP_FIELD_RE = /(?:_at|At)$/;
const OPAQUE_TIMESTAMP_FIELDS = new Set([
  'modelUpdatedAt',
  'expectedModelUpdatedAt',
  'metadata',
  'settings',
  'config',
  'user_metadata',
  'app_metadata',
  'userMetadata',
  'appMetadata',
  'checklist',
  'checklist_result',
  'checklistResult',
  'attachments',
  'from_state',
  'to_state',
  'fromState',
  'toState',
  'beforeState',
  'afterState',
]);

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (!value || typeof value !== 'object') return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

/** Convert typed ISO timestamp fields from an API payload into Date values. */
export function parseApiTimestamps(
  value: unknown,
  fieldName?: string,
): unknown {
  if (fieldName && OPAQUE_TIMESTAMP_FIELDS.has(fieldName)) {
    return value;
  }

  if (
    typeof value === 'string' &&
    fieldName &&
    TIMESTAMP_FIELD_RE.test(fieldName) &&
    ISO_TIMESTAMP_RE.test(value)
  ) {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? value : date;
  }

  if (Array.isArray(value)) {
    return value.map((item) => parseApiTimestamps(item));
  }

  if (isPlainObject(value)) {
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [
        key,
        parseApiTimestamps(item, key),
      ]),
    );
  }

  return value;
}

/** Serialize Date values in an API payload once, leaving date-only strings intact. */
export function serializeApiDates(value: unknown): unknown {
  if (value instanceof Date) return value.toISOString();

  if (Array.isArray(value)) {
    return value.map((item) => serializeApiDates(item));
  }

  if (isPlainObject(value)) {
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [
        key,
        serializeApiDates(item),
      ]),
    );
  }

  return value;
}

const DATE_LOCALES: Partial<Record<Locale, typeof vi>> = {
  vi,
};

function getDateLocale(): typeof vi {
  return DATE_LOCALES[getValidationLocale()] ?? vi;
}

function toValidDate(value: DateInput): Date | null {
  if (value === null || value === undefined) return null;

  const date =
    value instanceof Date ? new Date(value.getTime()) : new Date(value);
  return isValid(date) ? date : null;
}

function formatWithPattern(value: DateInput, pattern: string): string {
  const date = toValidDate(value);
  if (!date) return '';

  try {
    return formatDateFns(date, pattern, { locale: getDateLocale() });
  } catch {
    return '';
  }
}

export function formatRelative(value: DateInput): string {
  const date = toValidDate(value);
  if (!date) return '';

  try {
    return formatDistanceToNow(date, {
      addSuffix: true,
      locale: getDateLocale(),
    });
  } catch {
    return '';
  }
}

export function formatDate(value: DateInput): string {
  return formatWithPattern(value, 'dd/MM/yyyy');
}

export function formatDateTime(value: DateInput): string {
  return formatWithPattern(value, 'dd/MM/yyyy HH:mm');
}

export function formatTime(value: DateInput): string {
  return formatWithPattern(value, 'HH:mm');
}
