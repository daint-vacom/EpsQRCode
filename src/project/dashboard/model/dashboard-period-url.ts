import {
  isReportPeriodKey,
  resolveReportPeriod,
  type ReportPeriodKey,
} from '@/project/reports/model/report-period';

export const DASHBOARD_PERIOD_SEARCH_PARAMS = {
  period: 'dashboardPeriod',
  year: 'dashboardYear',
  startDate: 'dashboardStartDate',
  endDate: 'dashboardEndDate',
} as const;

export interface DashboardPeriodUrlState {
  selectedPeriod: ReportPeriodKey | undefined;
  selectedPeriodYear: number;
  startDate: string;
  endDate: string;
}

function isIsoDate(value: string | null): value is string {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;

  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(0);
  date.setUTCFullYear(year, month - 1, day);

  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

function parseYear(value: string | null, fallback: number) {
  const year = Number(value);
  return Number.isInteger(year) && year >= 1 && year <= 9998 ? year : fallback;
}

export function getCurrentVietnamYear(): number {
  const currentRange = resolveReportPeriod('current-year');
  return Number(currentRange.from.slice(0, 4));
}

export function readDashboardPeriodUrlState(
  searchParams: URLSearchParams,
  currentYear: number = getCurrentVietnamYear(),
): DashboardPeriodUrlState {
  const keys = DASHBOARD_PERIOD_SEARCH_PARAMS;
  const rawPeriod = searchParams.get(keys.period);
  const rawStartDate = searchParams.get(keys.startDate);
  const rawEndDate = searchParams.get(keys.endDate);
  const parsedPeriod = isReportPeriodKey(rawPeriod) ? rawPeriod : undefined;
  const hasDateRange = isIsoDate(rawStartDate) || isIsoDate(rawEndDate);
  const selectedPeriod =
    parsedPeriod ?? (!hasDateRange ? 'current-year' : undefined);
  const startDateYear = isIsoDate(rawStartDate)
    ? Number(rawStartDate.slice(0, 4))
    : currentYear;
  const selectedPeriodYear = parseYear(
    searchParams.get(keys.year),
    startDateYear,
  );
  const resolvedPeriod = selectedPeriod
    ? resolveReportPeriod(selectedPeriod, selectedPeriodYear)
    : undefined;
  const defaultRange = resolveReportPeriod('current-year', currentYear);

  return {
    selectedPeriod,
    selectedPeriodYear,
    startDate:
      resolvedPeriod?.from ??
      (isIsoDate(rawStartDate) ? rawStartDate : defaultRange.from),
    endDate:
      resolvedPeriod?.to ??
      (isIsoDate(rawEndDate) ? rawEndDate : defaultRange.to),
  };
}

export function formatDashboardMonthLabel(month: string): string {
  const [year, numericMonth] = month.split('-');
  if (!year || !numericMonth) return month;
  return `T${Number(numericMonth)}/${year.slice(-2)}`;
}
