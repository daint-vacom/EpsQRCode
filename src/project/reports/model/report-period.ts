type MonthNumber = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12;
type QuarterNumber = 1 | 2 | 3 | 4;

export type ReportPeriodKey =
  | `month-${MonthNumber}`
  | `quarter-${QuarterNumber}`
  | 'current-year';

export type ReportPeriodOption =
  | { key: `month-${MonthNumber}`; kind: 'month'; value: MonthNumber }
  | { key: `quarter-${QuarterNumber}`; kind: 'quarter'; value: QuarterNumber }
  | { key: 'current-year'; kind: 'year' };

const MONTH_NUMBERS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] as const;
const QUARTER_NUMBERS = [1, 2, 3, 4] as const;

export const REPORT_PERIOD_OPTIONS: ReadonlyArray<ReportPeriodOption> = [
  ...MONTH_NUMBERS.map(
    (month): ReportPeriodOption => ({
      key: `month-${month}`,
      kind: 'month',
      value: month,
    }),
  ),
  ...QUARTER_NUMBERS.map(
    (quarter): ReportPeriodOption => ({
      key: `quarter-${quarter}`,
      kind: 'quarter',
      value: quarter,
    }),
  ),
  { key: 'current-year', kind: 'year' },
];

export function isReportPeriodKey(value: unknown): value is ReportPeriodKey {
  return REPORT_PERIOD_OPTIONS.some((option) => option.key === value);
}

function getCurrentVietnameseYear(referenceDate: Date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
  }).formatToParts(referenceDate);

  return Number(parts.find((part) => part.type === 'year')?.value);
}

function formatIsoDate(year: number, month: number, day: number) {
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function getLastDayOfMonth(year: number, month: number) {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export function resolveReportPeriod(
  key: ReportPeriodKey,
  referenceYear: number = getCurrentVietnameseYear(),
) {
  const year = referenceYear;
  let firstMonth = 1;
  let lastMonth = 12;

  if (key.startsWith('month-')) {
    firstMonth = Number(key.slice('month-'.length));
    lastMonth = firstMonth;
  } else if (key.startsWith('quarter-')) {
    const quarter = Number(key.slice('quarter-'.length));
    firstMonth = (quarter - 1) * 3 + 1;
    lastMonth = firstMonth + 2;
  }

  return {
    from: formatIsoDate(year, firstMonth, 1),
    to: formatIsoDate(year, lastMonth, getLastDayOfMonth(year, lastMonth)),
  };
}
