import {
  isReportPeriodKey,
  resolveReportPeriod,
  type ReportPeriodKey,
} from './report-period';

export const SAFETY_INSPECTION_REPORT_SEARCH_PARAMS = {
  period: 'inspectionPeriod',
  year: 'inspectionYear',
  startDate: 'inspectionStartDate',
  endDate: 'inspectionEndDate',
  groupId: 'inspectionGroupId',
  modelId: 'inspectionModelId',
  departmentId: 'inspectionDepartmentId',
  teamId: 'inspectionTeamId',
  employeeId: 'inspectionEmployeeId',
  employeeCode: 'inspectionEmployeeCode',
  organizationView: 'inspectionView',
} as const;

export interface SafetyInspectionReportUrlState {
  selectedPeriod: ReportPeriodKey | undefined;
  selectedPeriodYear: number;
  startDate: string;
  endDate: string;
  groupId: string;
  modelId: string;
  epsDepartmentId: string;
  epsTeamId: string;
  epsEmployeeId: string;
  epsEmployeeCode: string;
  organizationView: 'chart' | 'details';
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

export function readSafetyInspectionReportUrlState(
  searchParams: URLSearchParams,
  currentYear: number,
): SafetyInspectionReportUrlState {
  const queryKeys = SAFETY_INSPECTION_REPORT_SEARCH_PARAMS;
  const rawPeriod = searchParams.get(queryKeys.period);
  const rawStartDate = searchParams.get(queryKeys.startDate);
  const rawEndDate = searchParams.get(queryKeys.endDate);
  const parsedPeriod = isReportPeriodKey(rawPeriod) ? rawPeriod : undefined;
  const hasDateRange = isIsoDate(rawStartDate) || isIsoDate(rawEndDate);
  const selectedPeriod =
    parsedPeriod ?? (!hasDateRange ? 'current-year' : undefined);
  const startDateYear = isIsoDate(rawStartDate)
    ? Number(rawStartDate.slice(0, 4))
    : currentYear;
  const selectedPeriodYear = parseYear(
    searchParams.get(queryKeys.year),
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
    groupId: searchParams.get(queryKeys.groupId) ?? '',
    modelId: searchParams.get(queryKeys.modelId) ?? '',
    epsDepartmentId: searchParams.get(queryKeys.departmentId) ?? '',
    epsTeamId: searchParams.get(queryKeys.teamId) ?? '',
    epsEmployeeId: searchParams.get(queryKeys.employeeId) ?? '',
    epsEmployeeCode: searchParams.get(queryKeys.employeeCode) ?? '',
    organizationView:
      searchParams.get(queryKeys.organizationView) === 'details'
        ? 'details'
        : 'chart',
  };
}
