import {
  SPREADSHEET_FIELD_MARKER,
  type SpreadsheetWorkbook,
  type SpreadsheetWorksheet,
} from '@/lib/spreadsheets/xlsx';

export type SafetyInspectionHeaderFieldKey =
  | 'materialIdentifier'
  | 'serialNumber'
  | 'swl'
  | 'staticTestLoad'
  | 'dynamicTestLoad'
  | 'manufacturerModel'
  | 'manufactureExpiryDate'
  | 'inspectionId'
  | 'inspectionTypeName'
  | 'inspectedAt'
  | 'inspectorName'
  | 'ownerName';

export interface SafetyInspectionFormHeaderCell {
  key: SafetyInspectionHeaderFieldKey;
  row: number;
  labelColumn: number;
  valueColumn: number;
  hasFormula: boolean;
}

export interface SafetyInspectionFormChecklistRow {
  row: number;
  stt: string;
  content: string;
  detail: string;
  groupName: string;
  defaultNote: string;
}

export interface SafetyInspectionFormImageSlot {
  row: number;
  fromCol: number;
  toCol: number;
  caption: string;
}

export interface SafetyInspectionFormLayout {
  kind: 'form';
  worksheetName: string;
  title: string;
  headers: Partial<
    Record<SafetyInspectionHeaderFieldKey, SafetyInspectionFormHeaderCell>
  >;
  tableHeaderRow: number;
  sttColumn: number;
  criterionColumn: number;
  detailColumn: number | null;
  passedColumn: number | null;
  failedColumn: number | null;
  resultColumn: number | null;
  noteColumn: number | null;
  groupTemplateRow: number | null;
  criterionTemplateRows: number[];
  checklistBodyEndRow: number;
  checklistRows: SafetyInspectionFormChecklistRow[];
  imageSlots: SafetyInspectionFormImageSlot[];
  conclusionRow: {
    row: number;
    valueColumn: number;
    bodyRow: number | null;
    bodyColumn: number;
  } | null;
}

export interface SafetyInspectionTabularLayout {
  kind: 'tabular';
  worksheetName: string;
  headerRow: number;
  markerRow?: number;
  dataStartRow: number;
  columnByFieldKey: Record<string, number>;
}

export type SafetyInspectionSheetLayout =
  | SafetyInspectionFormLayout
  | SafetyInspectionTabularLayout;

const IGNORED_SHEET_NAMES = new Set([
  'huong dan',
  'truong du lieu',
  'cau hinh',
  'cau hinh gom nhom',
  'config',
  'configuration',
]);

const HEADER_LABEL_RULES: Array<{
  key: SafetyInspectionHeaderFieldKey;
  matches: string[];
}> = [
  {
    key: 'materialIdentifier',
    matches: [
      'ten thiet bi ma nhan dang',
      'ma thiet bi',
      'ten thiet bi',
      'ma nhan dang',
    ],
  },
  {
    key: 'serialNumber',
    matches: ['so che tao so seri', 'so che tao', 'so seri', 'serial'],
  },
  {
    key: 'swl',
    matches: [
      'swl t',
      'swl',
      'tai trong lam viec',
      'tai trong lam viec an toan',
    ],
  },
  {
    key: 'staticTestLoad',
    matches: ['tai thu tinh t', 'tai thu tinh'],
  },
  {
    key: 'dynamicTestLoad',
    matches: ['tai thu dong t', 'tai thu dong'],
  },
  {
    key: 'manufacturerModel',
    matches: ['nha san xuat model', 'nha san xuat'],
  },
  {
    key: 'manufactureExpiryDate',
    matches: ['ngay san xuat han su dung', 'ngay san xuat', 'han su dung'],
  },
  {
    key: 'inspectionId',
    matches: ['ma phieu', 'ma phieu kiem dinh', 'id phieu'],
  },
  {
    key: 'inspectionTypeName',
    matches: [
      'loai kiem dinh',
      'loai kiem tra',
      'hinh thuc kiem dinh',
      'hinh thuc kiem tra',
    ],
  },
  {
    key: 'inspectedAt',
    matches: ['ngay kiem tra', 'ngay kiem dinh'],
  },
  {
    key: 'inspectorName',
    matches: ['nguoi kiem tra', 'nguoi kiem dinh', 'nguoi thuc hien'],
  },
  {
    key: 'ownerName',
    matches: ['don vi su dung', 'don vi quan ly'],
  },
];

export function normalizeInspectionSpreadsheetText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLocaleLowerCase('vi')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function isIgnoredSafetyInspectionSheet(sheetName: string): boolean {
  const normalized = normalizeInspectionSpreadsheetText(
    sheetName.replace(/\s*-\s*hide\s*$/i, ''),
  );
  return IGNORED_SHEET_NAMES.has(normalized);
}

export function unwrapCellValue(raw: unknown): unknown {
  if (raw === null || raw === undefined) return null;
  if (raw instanceof Date) return raw;
  if (typeof raw === 'object') {
    const record = raw as Record<string, unknown>;
    if ('result' in record) return unwrapCellValue(record.result);
    if ('richText' in record && Array.isArray(record.richText)) {
      return record.richText
        .map((part) =>
          part && typeof part === 'object' && 'text' in part
            ? String((part as { text?: unknown }).text ?? '')
            : '',
        )
        .join('');
    }
    if ('text' in record && typeof record.text === 'string') {
      return record.text;
    }
  }
  return raw;
}

export function readCellRawAndText(
  worksheet: SpreadsheetWorksheet,
  row: number,
  column: number,
): { raw: unknown; text: string; hasFormula: boolean } {
  const cell = worksheet.getCell(row, column) as {
    value: unknown;
    text?: string;
  };
  const hasFormula = Boolean(
    cell.value &&
    typeof cell.value === 'object' &&
    'formula' in (cell.value as Record<string, unknown>),
  );
  const raw = unwrapCellValue(cell.value);
  if (raw === null || raw === undefined) {
    return { raw: null, text: '', hasFormula };
  }
  if (raw instanceof Date) {
    return { raw, text: formatDateDdMmYyyy(raw), hasFormula };
  }
  if (typeof raw === 'string') {
    return { raw, text: raw.trim(), hasFormula };
  }
  if (typeof raw === 'number') {
    return { raw, text: String(raw), hasFormula };
  }
  if (typeof raw === 'boolean') {
    return { raw, text: raw ? 'true' : 'false', hasFormula };
  }
  try {
    const text = typeof cell.text === 'string' ? cell.text.trim() : '';
    return { raw, text, hasFormula };
  } catch {
    return { raw, text: '', hasFormula };
  }
}

export function formatDateDdMmYyyy(date: Date): string {
  const day = String(date.getUTCDate()).padStart(2, '0');
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const year = date.getUTCFullYear();
  return `${day}/${month}/${year}`;
}

export function formatIsoDateDdMmYyyy(
  isoDate: string | null | undefined,
): string {
  if (!isoDate) return '';
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(isoDate.trim());
  if (!match) return isoDate.trim();
  return `${match[3]}/${match[2]}/${match[1]}`;
}

export function parseInspectionSpreadsheetDate(raw: unknown): Date | null {
  const value = unwrapCellValue(raw);
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return new Date(
      value.getUTCFullYear(),
      value.getUTCMonth(),
      value.getUTCDate(),
      9,
      0,
      0,
      0,
    );
  }
  if (typeof value === 'number' && Number.isFinite(value) && value > 20_000) {
    const utcMs = (value - 25_569) * 86_400_000;
    const d = new Date(utcMs);
    if (!Number.isNaN(d.getTime())) {
      return new Date(
        d.getUTCFullYear(),
        d.getUTCMonth(),
        d.getUTCDate(),
        9,
        0,
        0,
        0,
      );
    }
  }
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed) return null;

  const dmyMatch =
    /^(\d{1,2})[./-](\d{1,2})[./-](\d{4})(?:\s+(\d{1,2}):(\d{1,2}))?$/.exec(
      trimmed,
    );
  if (dmyMatch) {
    const day = Number(dmyMatch[1]);
    const month = Number(dmyMatch[2]);
    const year = Number(dmyMatch[3]);
    const hour = dmyMatch[4] ? Number(dmyMatch[4]) : 9;
    const minute = dmyMatch[5] ? Number(dmyMatch[5]) : 0;
    const parsed = new Date(year, month - 1, day, hour, minute, 0, 0);
    if (
      !Number.isNaN(parsed.getTime()) &&
      parsed.getFullYear() === year &&
      parsed.getMonth() === month - 1 &&
      parsed.getDate() === day
    ) {
      return parsed;
    }
  }

  const ymdMatch =
    /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T\s](\d{1,2}):(\d{1,2}))?/.exec(trimmed);
  if (ymdMatch) {
    const year = Number(ymdMatch[1]);
    const month = Number(ymdMatch[2]);
    const day = Number(ymdMatch[3]);
    const hour = ymdMatch[4] ? Number(ymdMatch[4]) : 9;
    const minute = ymdMatch[5] ? Number(ymdMatch[5]) : 0;
    const parsed = new Date(year, month - 1, day, hour, minute, 0, 0);
    if (
      !Number.isNaN(parsed.getTime()) &&
      parsed.getFullYear() === year &&
      parsed.getMonth() === month - 1 &&
      parsed.getDate() === day
    ) {
      return parsed;
    }
  }

  return null;
}

export function isTruthyCheckmark(text: string): boolean {
  const normalized = normalizeInspectionSpreadsheetText(text);
  if (!normalized) {
    return ['✓', '✔', '☑'].includes(text.trim());
  }
  return [
    'x',
    'v',
    '1',
    'true',
    'co',
    'dat',
    'ok',
    'pass',
    'passed',
    'yes',
  ].includes(normalized);
}

export function parseOverallResultText(
  text: string,
): 'passed' | 'failed' | null {
  const normalized = normalizeInspectionSpreadsheetText(text);
  if (!normalized) return null;
  if (
    normalized.includes('khong dat') ||
    normalized.includes('loai bo') ||
    normalized.includes('khong du dieu kien') ||
    normalized === 'fail' ||
    normalized === 'failed' ||
    normalized === 'ng'
  ) {
    return 'failed';
  }
  if (
    normalized === 'dat' ||
    normalized.startsWith('dat ') ||
    normalized.endsWith(' dat') ||
    normalized.includes('du dieu kien') ||
    normalized === 'pass' ||
    normalized === 'passed' ||
    normalized === 'ok'
  ) {
    return 'passed';
  }
  return null;
}

function getValueColumnAfterLabel(
  worksheet: SpreadsheetWorksheet,
  row: number,
  labelColumn: number,
  maxCols = 10,
): number {
  const labelCell = worksheet.getCell(row, labelColumn) as {
    master?: { address?: string };
  };
  const labelMaster = labelCell.master?.address;
  for (let col = labelColumn + 1; col <= maxCols; col += 1) {
    const candidate = worksheet.getCell(row, col) as {
      master?: { address?: string };
    };
    if (!labelMaster || candidate.master?.address !== labelMaster) {
      return col;
    }
  }
  return labelColumn + 1;
}

function findColumnSpanEnd(
  worksheet: SpreadsheetWorksheet,
  row: number,
  startCol: number,
  maxCols = 10,
): number {
  const startCell = worksheet.getCell(row, startCol) as {
    master?: { address?: string };
  };
  const master = startCell.master?.address;
  if (!master) return startCol;
  let endCol = startCol;
  for (let col = startCol + 1; col <= maxCols; col += 1) {
    const cell = worksheet.getCell(row, col) as {
      master?: { address?: string };
    };
    if (cell.master?.address === master) {
      endCol = col;
    } else {
      break;
    }
  }
  return endCol;
}

function matchHeaderFieldKey(
  normalizedLabel: string,
): SafetyInspectionHeaderFieldKey | null {
  if (!normalizedLabel) return null;
  for (const rule of HEADER_LABEL_RULES) {
    if (rule.matches.some((candidate) => normalizedLabel === candidate)) {
      return rule.key;
    }
  }
  for (const rule of HEADER_LABEL_RULES) {
    if (
      rule.matches.some(
        (candidate) =>
          candidate.length >= 6 && normalizedLabel.startsWith(candidate),
      )
    ) {
      return rule.key;
    }
  }
  return null;
}

function detectTabularLayout(
  worksheet: SpreadsheetWorksheet,
): SafetyInspectionTabularLayout | null {
  const limit = Math.min(worksheet.rowCount || 20, 20);
  for (let rowNumber = 1; rowNumber <= limit; rowNumber += 1) {
    const columnByFieldKey: Record<string, number> = {};
    let markerCount = 0;
    for (let col = 1; col <= 30; col += 1) {
      const { text } = readCellRawAndText(worksheet, rowNumber, col);
      if (text.startsWith(`${SPREADSHEET_FIELD_MARKER}inspection.`)) {
        const key = text.slice(SPREADSHEET_FIELD_MARKER.length).trim();
        columnByFieldKey[key] = col;
        markerCount += 1;
      }
    }
    if (markerCount > 0) {
      return {
        kind: 'tabular',
        worksheetName: worksheet.name,
        headerRow: Math.max(1, rowNumber - 1),
        markerRow: rowNumber,
        dataStartRow: rowNumber + 1,
        columnByFieldKey,
      };
    }
  }
  return null;
}

export function analyzeSafetyInspectionWorksheet(
  worksheet: SpreadsheetWorksheet,
): SafetyInspectionSheetLayout | null {
  if (isIgnoredSafetyInspectionSheet(worksheet.name)) {
    return null;
  }

  const tabular = detectTabularLayout(worksheet);
  if (tabular) return tabular;

  const rowCount = Math.min(Math.max(worksheet.rowCount, 1), 500);
  const title = readCellRawAndText(worksheet, 1, 1).text;

  // 1. Find checklist table header row
  let tableHeaderRow = 0;
  let sttColumn = 1;
  let criterionColumn = 2;
  let detailColumn: number | null = null;
  let passedColumn: number | null = null;
  let failedColumn: number | null = null;
  let resultColumn: number | null = null;
  let noteColumn: number | null = null;

  for (let row = 1; row <= Math.min(rowCount, 40); row += 1) {
    let foundCriterion = 0;
    let foundStt = 0;
    let foundDetail: number | null = null;
    let foundPassed: number | null = null;
    let foundFailed: number | null = null;
    let foundResult: number | null = null;
    let foundNote: number | null = null;

    for (let col = 1; col <= 12; col += 1) {
      const normalized = normalizeInspectionSpreadsheetText(
        readCellRawAndText(worksheet, row, col).text,
      );
      if (!normalized) continue;
      if (['stt', 'tt'].includes(normalized)) foundStt = col;
      else if (
        normalized.includes('hang muc kiem dinh') ||
        normalized.includes('hang muc kiem tra') ||
        normalized.includes('noi dung kiem tra') ||
        normalized === 'hang muc' ||
        normalized === 'noi dung'
      ) {
        foundCriterion = col;
      } else if (
        normalized.includes('noi dung chi tiet') ||
        normalized.includes('tieu chuan loai bo') ||
        normalized.includes('yeu cau')
      ) {
        foundDetail = col;
      } else if (normalized === 'dat') {
        foundPassed = col;
      } else if (normalized === 'khong dat') {
        foundFailed = col;
      } else if (['ket qua', 'danh gia'].includes(normalized)) {
        foundResult = col;
      } else if (normalized === 'ghi chu') {
        foundNote = col;
      }
    }

    if (
      foundCriterion > 0 &&
      (foundPassed !== null || foundFailed !== null || foundResult !== null)
    ) {
      tableHeaderRow = row;
      sttColumn = foundStt || 1;
      criterionColumn = foundCriterion;
      detailColumn = foundDetail;
      passedColumn = foundPassed;
      failedColumn = foundFailed;
      resultColumn = foundResult;
      noteColumn = foundNote;
      break;
    }
  }

  if (!tableHeaderRow) {
    return null;
  }

  // 2. Scan header info block above tableHeaderRow
  const headers: SafetyInspectionFormLayout['headers'] = {};
  for (let row = 1; row < tableHeaderRow; row += 1) {
    for (let col = 1; col <= 4; col += 1) {
      const { text } = readCellRawAndText(worksheet, row, col);
      const normalized = normalizeInspectionSpreadsheetText(text);
      const fieldKey = matchHeaderFieldKey(normalized);
      if (!fieldKey || headers[fieldKey]) continue;

      const valueColumn = getValueColumnAfterLabel(worksheet, row, col, 10);
      const valueState = readCellRawAndText(worksheet, row, valueColumn);
      headers[fieldKey] = {
        key: fieldKey,
        row,
        labelColumn: col,
        valueColumn,
        hasFormula: valueState.hasFormula,
      };
      break;
    }
  }

  // 3. Scan checklist rows, group banner rows, HÌNH ẢNH THIẾT BỊ, and KẾT LUẬN
  let currentGroupName = 'Checklist';
  let groupTemplateRow: number | null = null;
  const criterionTemplateRows: number[] = [];
  let checklistBodyEndRow = tableHeaderRow;
  let conclusionRow: SafetyInspectionFormLayout['conclusionRow'] = null;
  const checklistRows: SafetyInspectionFormChecklistRow[] = [];
  const imageSlots: SafetyInspectionFormImageSlot[] = [];
  let inChecklist = true;
  let inImagesSection = false;

  for (let row = tableHeaderRow + 1; row <= rowCount; row += 1) {
    const firstColText = readCellRawAndText(worksheet, row, 1).text;
    const normalizedFirst = normalizeInspectionSpreadsheetText(firstColText);
    const criterionText = readCellRawAndText(
      worksheet,
      row,
      criterionColumn,
    ).text;
    const normalizedCriterion =
      normalizeInspectionSpreadsheetText(criterionText);
    const detailText = detailColumn
      ? readCellRawAndText(worksheet, row, detailColumn).text
      : '';
    const noteText = noteColumn
      ? readCellRawAndText(worksheet, row, noteColumn).text
      : '';

    if (
      normalizedFirst.includes('hinh anh thiet bi') ||
      normalizedFirst.startsWith('phan c')
    ) {
      inChecklist = false;
      inImagesSection = true;
      continue;
    }

    if (normalizedFirst === 'ket luan') {
      inChecklist = false;
      inImagesSection = false;
      const valueColumn = getValueColumnAfterLabel(worksheet, row, 1, 8);
      const nextRowFirst = readCellRawAndText(worksheet, row + 1, 1).text;
      const bodyRow =
        row + 1 <= rowCount &&
        !normalizeInspectionSpreadsheetText(nextRowFirst).includes(
          'nguoi kiem tra',
        )
          ? row + 1
          : null;
      conclusionRow = {
        row,
        valueColumn,
        bodyRow,
        bodyColumn: 1,
      };
      continue;
    }

    if (normalizedFirst.includes('nguoi kiem tra')) {
      inChecklist = false;
      inImagesSection = false;
      break;
    }

    if (inImagesSection) {
      if (
        normalizedFirst === 'chen anh' ||
        firstColText.includes('(Chèn ảnh)')
      ) {
        const slots: SafetyInspectionFormImageSlot[] = [];
        let col = 1;
        while (col <= 6) {
          const endCol = findColumnSpanEnd(worksheet, row, col, 6);
          const caption = readCellRawAndText(worksheet, row + 1, col).text;
          slots.push({ row, fromCol: col, toCol: endCol, caption });
          col = endCol + 1;
        }
        imageSlots.push(...slots);
        inImagesSection = false;
      }
      continue;
    }

    if (!inChecklist) continue;

    if (normalizedFirst.startsWith('cho phep thu tai')) {
      checklistBodyEndRow = Math.max(checklistBodyEndRow, row);
      continue;
    }

    const col1Master = (
      worksheet.getCell(row, 1) as { master?: { address?: string } }
    ).master?.address;
    const colCriterionMaster = (
      worksheet.getCell(row, criterionColumn) as {
        master?: { address?: string };
      }
    ).master?.address;
    const colNextAfterCriterionMaster = (
      worksheet.getCell(row, criterionColumn + 1) as {
        master?: { address?: string };
      }
    ).master?.address;
    const isFullWidthBanner = Boolean(
      col1Master && colCriterionMaster && col1Master === colCriterionMaster,
    );
    const isGroupBodyMergedBanner = Boolean(
      colCriterionMaster &&
      colNextAfterCriterionMaster &&
      colCriterionMaster === colNextAfterCriterionMaster,
    );

    if (
      isFullWidthBanner ||
      isGroupBodyMergedBanner ||
      normalizedFirst.startsWith('phan ') ||
      normalizedFirst.startsWith('nhom ')
    ) {
      const bannerTitle = isGroupBodyMergedBanner
        ? criterionText || firstColText
        : firstColText || criterionText;
      if (bannerTitle) {
        currentGroupName = bannerTitle;
        if (groupTemplateRow === null) groupTemplateRow = row;
        checklistBodyEndRow = Math.max(checklistBodyEndRow, row);
      }
      continue;
    }

    if (!criterionText && !firstColText) continue;

    if (criterionText && !normalizedCriterion.startsWith('ghi chu')) {
      criterionTemplateRows.push(row);
      checklistBodyEndRow = Math.max(checklistBodyEndRow, row);
      checklistRows.push({
        row,
        stt: firstColText,
        content: criterionText,
        detail: detailText,
        groupName: currentGroupName,
        defaultNote: noteText,
      });
    }
  }

  return {
    kind: 'form',
    worksheetName: worksheet.name,
    title,
    headers,
    tableHeaderRow,
    sttColumn,
    criterionColumn,
    detailColumn,
    passedColumn,
    failedColumn,
    resultColumn,
    noteColumn,
    groupTemplateRow,
    criterionTemplateRows,
    checklistBodyEndRow,
    checklistRows,
    imageSlots,
    conclusionRow,
  };
}

export function analyzeSafetyInspectionWorkbook(
  workbook: SpreadsheetWorkbook,
): SafetyInspectionSheetLayout[] {
  const layouts: SafetyInspectionSheetLayout[] = [];
  for (const worksheet of workbook.worksheets) {
    if (worksheet.state === 'hidden' || worksheet.state === 'veryHidden') {
      continue;
    }
    const layout = analyzeSafetyInspectionWorksheet(worksheet);
    if (layout) layouts.push(layout);
  }
  return layouts;
}

export function sanitizeExcelSheetName(name: string): string {
  const cleaned = name
    .replace(/[\\/?*[\]:]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return (cleaned || 'Phieu kiem dinh').slice(0, 31);
}
