import { loadSpreadsheetTemplate } from '@/project/spreadsheets/api/spreadsheet-templates.api';
import {
  MAX_SPREADSHEET_ROWS,
  SpreadsheetError,
  type SpreadsheetWorksheet,
} from '@/lib/spreadsheets/xlsx';
import { loadSafetyInspectionReportExportPage } from '../api/safety-inspection-report.api';
import type {
  SafetyInspectionReportExportItem,
  SafetyInspectionReportFilters,
  SafetyInspectionReportResult,
} from '../model/safety-inspection-report';
import {
  writeSafetyInspectionReportWorkbook,
  type SafetyInspectionSheetOutput,
  type SafetyInspectionSummaryOutput,
} from './safety-inspection-report-xlsx';

const EXPORT_PAGE_SIZE = 200;
const STATIC_SHEET_NAMES = new Set([
  'thong ke',
  'summary',
  'tong hop',
  'thong so',
  'cau hinh',
  'configuration',
  'config',
]);
const FIXED_EXPORT_HEADERS = [
  'TT',
  'Mã thiết bị',
  'Tên thiết bị',
  'Mã mẫu',
  'Tên mẫu',
  'Mô tả',
  'Nhà sản xuất',
  'Số chế tạo',
  'Đơn vị sử dụng',
  'Tổ nhóm',
  'Nhân viên',
  'Trạng thái kiểm định',
  'Ngày kiểm định gần nhất',
  'Loại kiểm định',
  'Kết quả kiểm định',
  'Hiệu lực đến',
  'Người kiểm định',
  'Ghi chú',
  'Đơn vị tính',
];

interface HeaderCell {
  column: number;
  label: string;
  specificationId?: string;
}

function normalizeText(value: string) {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLocaleLowerCase('vi')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function cellText(cell: ReturnType<SpreadsheetWorksheet['getCell']>) {
  if (cell.text?.trim()) return cell.text.trim();
  if (typeof cell.value === 'string' || typeof cell.value === 'number') {
    return String(cell.value).trim();
  }
  return '';
}

function sheetTextCells(worksheet: SpreadsheetWorksheet, rowNumber: number) {
  const cells: HeaderCell[] = [];
  worksheet.getRow(rowNumber).eachCell?.((cell, column) => {
    const label = cellText(cell);
    if (label) cells.push({ column, label });
  });
  return cells;
}

function findHeaderRow(worksheet: SpreadsheetWorksheet) {
  let bestRow = 0;
  let bestScore = 0;
  const searchLimit = Math.min(Math.max(worksheet.rowCount, 6), 20);
  for (let rowNumber = 1; rowNumber <= searchLimit; rowNumber += 1) {
    const cells = sheetTextCells(worksheet, rowNumber);
    const score = cells.length;
    if (score > bestScore) {
      bestRow = rowNumber;
      bestScore = score;
    }
  }
  return bestRow || 4;
}

function dateCellValue(value: Date | string | null | undefined) {
  if (!value) return null;
  const dateOnlyMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value));
  if (dateOnlyMatch) {
    return new Date(
      Date.UTC(
        Number(dateOnlyMatch[1]),
        Number(dateOnlyMatch[2]) - 1,
        Number(dateOnlyMatch[3]),
      ),
    );
  }
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return null;
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(parsed);
  const year = Number(parts.find((part) => part.type === 'year')?.value);
  const month = Number(parts.find((part) => part.type === 'month')?.value);
  const day = Number(parts.find((part) => part.type === 'day')?.value);
  return year && month && day ? new Date(Date.UTC(year, month - 1, day)) : null;
}

function summaryDateValue(value: string) {
  const dateOnlyMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (dateOnlyMatch) {
    return `${dateOnlyMatch[3]}/${dateOnlyMatch[2]}/${dateOnlyMatch[1]}`;
  }
  const parsed = dateCellValue(value);
  if (!parsed) return '';
  return `${String(parsed.getUTCDate()).padStart(2, '0')}/${String(
    parsed.getUTCMonth() + 1,
  ).padStart(2, '0')}/${parsed.getUTCFullYear()}`;
}

function getSpecificationValue(
  item: SafetyInspectionReportExportItem,
  specificationId: string,
) {
  const specification = item.modelSpecifications.find(
    (candidate) => candidate.id === specificationId,
  );
  if (!specification) return '';
  const overrides = item.specificationOverrides[specificationId];
  const values = overrides ?? specification.values ?? [];
  if (values.length === 0) return '';
  const labels = item.specificationOverrideLabels[specificationId];
  const colorLabels = labels?.length
    ? labels
    : specification.valueLabels?.length
      ? specification.valueLabels
      : values;
  const displayValues =
    specification.dataType === 'color' ? colorLabels : values;
  return displayValues.join('; ');
}

function getInspectionStatus(item: SafetyInspectionReportExportItem) {
  if (item.isCompleted) return 'Đã kiểm định';
  if (item.isInProgress) return 'Đang kiểm định';
  if (item.isDue) return 'Đến hạn';
  return 'Không phát sinh';
}

function getResultLabel(result: string | null) {
  if (result === 'passed') return 'Đạt';
  if (result === 'failed') return 'Không đạt';
  return result ?? '';
}

function getValueForHeader(
  item: SafetyInspectionReportExportItem,
  label: string,
  index: number,
  specificationId?: string,
) {
  if (specificationId) {
    return getSpecificationValue(item, specificationId);
  }
  const header = normalizeText(label);
  if (['tt', 'stt', 'so thu tu'].includes(header)) return index;
  if (
    ['trang thai kiem dinh', 'tinh trang kiem dinh', 'trang thai'].includes(
      header,
    )
  ) {
    return getInspectionStatus(item);
  }
  if (['ma so quan ly', 'ma thiet bi', 'ma vat tu'].includes(header))
    return item.materialCode;
  if (['ten thiet bi', 'ten vat tu'].includes(header)) return item.materialName;
  if (['mo ta', 'mo ta thiet bi'].includes(header)) return item.description;
  if (header === 'dac trung ky thuat') {
    const specs = item.modelSpecifications
      .map((specification) => {
        const value = getSpecificationValue(item, specification.id);
        return value ? `${specification.name}: ${value}` : '';
      })
      .filter(Boolean)
      .join('; ');
    return [item.description, specs].filter(Boolean).join('; ');
  }
  if (['nhom thiet bi', 'nhom vat tu', 'ten nhom'].includes(header))
    return item.groupName;
  if (['ma nhom thiet bi', 'ma nhom vat tu', 'ma nhom'].includes(header))
    return item.groupCode;
  if (
    [
      'mau thiet bi',
      'ten mau thiet bi',
      'mau vat tu',
      'ten mau vat tu',
      'ten mau',
    ].includes(header)
  ) {
    return item.modelName;
  }
  if (['ma mau thiet bi', 'ma mau vat tu', 'ma mau'].includes(header))
    return item.modelCode;
  if (header === 'nha san xuat') return item.manufacturer;
  if (header === 'ma hieu') return item.modelCode;
  if (['so che tao', 'so seri', 'serial'].includes(header))
    return item.serialNumber ?? null;
  if (
    [
      'ngay kd',
      'ngay kd gan nhat',
      'ngay kiem dinh gan nhat',
      'ngay kiem dinh',
    ].includes(header)
  ) {
    return dateCellValue(item.inspectedAt);
  }
  if (['loai kiem dinh', 'hinh thuc kiem dinh'].includes(header)) {
    return item.inspectionTypeName ?? null;
  }
  if (['ket qua', 'ket qua kiem dinh'].includes(header)) {
    return getResultLabel(item.overallResult);
  }
  if (['hieu luc', 'hieu luc den', 'ngay het han'].includes(header)) {
    return dateCellValue(item.nextDueDate);
  }
  if (['nam kd', 'nam kiem dinh'].includes(header)) {
    return dateCellValue(item.inspectedAt)?.getUTCFullYear() ?? null;
  }
  if (['nam kd tiep theo', 'nam kiem dinh tiep theo'].includes(header)) {
    return item.nextDueDate ? Number(item.nextDueDate.slice(0, 4)) : null;
  }
  if (['don vi su dung', 'don vi'].includes(header)) return item.unitName;
  if (['to quan ly', 'to nhom'].includes(header)) {
    return item.ownerSnapshot?.teamName ?? null;
  }
  if (['nhan vien', 'nguoi quan ly'].includes(header)) {
    return item.ownerSnapshot?.employeeName ?? null;
  }
  if (header === 'nguoi kiem dinh') return item.inspectorName ?? null;
  if (['ghi chu', 'nhan xet'].includes(header)) {
    return item.overallNote ?? item.note ?? null;
  }
  if (header === 'don vi tinh') return item.modelUnit ?? null;

  const specification = item.modelSpecifications.find(
    (candidate) => normalizeText(candidate.name) === header,
  );
  return specification ? getSpecificationValue(item, specification.id) : null;
}

async function loadAllExportRows(filters: SafetyInspectionReportFilters) {
  const items: SafetyInspectionReportExportItem[] = [];
  let total = 0;
  for (let pageNumber = 1; ; pageNumber += 1) {
    const result = await loadSafetyInspectionReportExportPage(
      filters,
      pageNumber,
      EXPORT_PAGE_SIZE,
    );
    if (pageNumber === 1) {
      total = result.total;
      if (total > MAX_SPREADSHEET_ROWS - 8) {
        throw new SpreadsheetError('common.spreadsheets.errors.rowLimit');
      }
    } else if (result.total !== total) {
      throw new SpreadsheetError(
        'reports.safetyInspection.errors.exportMismatch',
      );
    }
    if (!result.items.length && items.length < total) {
      throw new SpreadsheetError(
        'reports.safetyInspection.errors.exportMismatch',
      );
    }
    items.push(...result.items);
    if (items.length >= total) break;
  }
  if (items.length !== total) {
    throw new SpreadsheetError(
      'reports.safetyInspection.errors.exportMismatch',
    );
  }
  if (new Set(items.map((item) => item.id)).size !== items.length) {
    throw new SpreadsheetError(
      'reports.safetyInspection.errors.exportMismatch',
    );
  }
  return items;
}

function ensureMatchesSummary(
  items: SafetyInspectionReportExportItem[],
  summary: SafetyInspectionReportResult,
) {
  const actual = {
    totalMaterials: items.length,
    completedMaterials: items.filter((item) => item.isCompleted).length,
    dueMaterials: items.filter((item) => item.isDue).length,
    inProgressMaterials: items.filter(
      (item) => item.isInProgress && !item.isCompleted,
    ).length,
    notInspectedMaterials: items.filter(
      (item) => item.isDue && !item.isInProgress && !item.isCompleted,
    ).length,
  };
  if (
    Object.entries(actual).some(
      ([key, value]) =>
        value !== summary[key as keyof SafetyInspectionReportResult],
    )
  ) {
    throw new SpreadsheetError(
      'reports.safetyInspection.errors.exportMismatch',
    );
  }
}

function findSummarySheet(workbookSheets: SpreadsheetWorksheet[]) {
  return workbookSheets.find((worksheet) =>
    ['thong ke', 'summary', 'tong hop'].includes(normalizeText(worksheet.name)),
  );
}

function getDataSheets(
  workbookSheets: SpreadsheetWorksheet[],
  summarySheet: SpreadsheetWorksheet,
) {
  return workbookSheets.filter(
    (worksheet) =>
      worksheet !== summarySheet &&
      !STATIC_SHEET_NAMES.has(normalizeText(worksheet.name)),
  );
}

function sortExportItems(items: SafetyInspectionReportExportItem[]) {
  return [...items].sort(
    (left, right) =>
      left.groupName.localeCompare(right.groupName, 'vi') ||
      left.modelName.localeCompare(right.modelName, 'vi') ||
      left.materialCode.localeCompare(right.materialCode, 'vi'),
  );
}

type ExportModelSpecification =
  SafetyInspectionReportExportItem['modelSpecifications'][number];

interface ExportModelGroup {
  modelId: string;
  modelCode: string;
  modelName: string;
  modelUnit: string | null;
  items: SafetyInspectionReportExportItem[];
}

function sheetNameScore(
  modelName: string,
  modelCode: string,
  sheetName: string,
) {
  const normalizedSheet = normalizeText(sheetName);
  const normalizedName = normalizeText(modelName);
  const normalizedCode = normalizeText(modelCode);
  if (
    normalizedSheet === normalizedName ||
    normalizedSheet === normalizedCode
  ) {
    return 1000;
  }
  if (
    normalizedName.length >= 4 &&
    (normalizedName.includes(normalizedSheet) ||
      normalizedSheet.includes(normalizedName))
  ) {
    return Math.min(normalizedName.length, normalizedSheet.length);
  }
  if (
    normalizedCode.length >= 4 &&
    (normalizedCode.includes(normalizedSheet) ||
      normalizedSheet.includes(normalizedCode))
  ) {
    return Math.min(normalizedCode.length, normalizedSheet.length);
  }
  return 0;
}

function safeSheetName(value: string, usedNames: Set<string>) {
  const baseName =
    value
      .replace(/[\\/?:*\[\]]/g, ' ')
      .replace(/^'+|'+$/g, '')
      .trim()
      .slice(0, 31) || 'Mẫu thiết bị';
  let candidate = baseName;
  let suffix = 2;
  while (usedNames.has(normalizeText(candidate))) {
    const tail = ` (${suffix})`;
    candidate = `${baseName.slice(0, 31 - tail.length)}${tail}`;
    suffix += 1;
  }
  usedNames.add(normalizeText(candidate));
  return candidate;
}

function groupExportItemsByModel(
  items: SafetyInspectionReportExportItem[],
  reportModels: SafetyInspectionReportResult['models'],
) {
  const itemsByModel = new Map<string, SafetyInspectionReportExportItem[]>();
  for (const item of items) {
    const groupItems = itemsByModel.get(item.modelId) ?? [];
    groupItems.push(item);
    itemsByModel.set(item.modelId, groupItems);
  }

  const models = new Map<string, ExportModelGroup>();
  for (const model of reportModels) {
    models.set(model.modelId, {
      modelId: model.modelId,
      modelCode: model.modelCode,
      modelName: model.modelName,
      modelUnit: model.modelUnit,
      items: itemsByModel.get(model.modelId) ?? [],
    });
  }
  for (const [modelId, modelItems] of itemsByModel) {
    if (models.has(modelId)) continue;
    const item = modelItems[0];
    models.set(modelId, {
      modelId,
      modelCode: item.modelCode,
      modelName: item.modelName,
      modelUnit: item.modelUnit,
      items: modelItems,
    });
  }

  return [...models.values()]
    .map((model) => ({ ...model, items: sortExportItems(model.items) }))
    .sort((left, right) => left.modelName.localeCompare(right.modelName, 'vi'));
}

function collectModelSpecifications(items: SafetyInspectionReportExportItem[]) {
  const specifications = new Map<string, ExportModelSpecification>();
  for (const item of items) {
    for (const specification of item.modelSpecifications) {
      if (!specifications.has(specification.id)) {
        specifications.set(specification.id, specification);
      }
    }
  }
  return [...specifications.values()];
}

function getItemCounts(items: SafetyInspectionReportExportItem[]) {
  return {
    total: items.length,
    completed: items.filter((item) => item.isCompleted).length,
    due: items.filter((item) => item.isDue).length,
    inProgress: items.filter((item) => item.isInProgress && !item.isCompleted)
      .length,
    notInspected: items.filter(
      (item) => item.isDue && !item.isInProgress && !item.isCompleted,
    ).length,
  };
}

function createSummaryOutput(
  filters: SafetyInspectionReportFilters,
  items: SafetyInspectionReportExportItem[],
  modelGroups: ExportModelGroup[],
): SafetyInspectionSummaryOutput {
  const modelHeaders = [
    'Mẫu thiết bị',
    'Mã mẫu',
    'Tổng thiết bị',
    'Đã kiểm định',
    'Đến hạn',
    'Đang kiểm định',
    'Chưa kiểm định',
    'Đơn vị tính',
  ].map((label, index) => ({ column: index + 1, label }));
  const modelRows = modelGroups.map((model) => {
    const counts = getItemCounts(model.items);
    return new Map<number, unknown>([
      [1, model.modelName],
      [2, model.modelCode],
      [3, counts.total],
      [4, counts.completed],
      [5, counts.due],
      [6, counts.inProgress],
      [7, counts.notInspected],
      [8, model.modelUnit ?? ''],
    ]);
  });
  const totalCounts = getItemCounts(items);
  const modelTotals = new Map<number, unknown>([
    [1, 'Tổng'],
    [2, ''],
    [3, totalCounts.total],
    [4, totalCounts.completed],
    [5, totalCounts.due],
    [6, totalCounts.inProgress],
    [7, totalCounts.notInspected],
    [8, ''],
  ]);
  const periodHeaders = [
    'Kỳ báo cáo',
    'Từ ngày',
    'Đến ngày',
    'Tổng thiết bị',
    'Đã kiểm định',
    'Đến hạn',
    'Đang kiểm định',
    'Chưa kiểm định',
  ].map((label, index) => ({ column: index + 1, label }));
  const periodValues = new Map<number, unknown>([
    [1, 'Tổng'],
    [2, summaryDateValue(filters.startDate)],
    [3, summaryDateValue(filters.endDate)],
    [4, totalCounts.total],
    [5, totalCounts.completed],
    [6, totalCounts.due],
    [7, totalCounts.inProgress],
    [8, totalCounts.notInspected],
  ]);
  return { modelHeaders, modelRows, modelTotals, periodHeaders, periodValues };
}

function buildOutputSheetHeaders(
  modelItems: SafetyInspectionReportExportItem[],
) {
  const headers = FIXED_EXPORT_HEADERS.map((label, index) => ({
    column: index + 1,
    label,
  }));
  const specifications = collectModelSpecifications(modelItems);
  const usedLabels = new Set(
    headers.map((header) => normalizeText(header.label)),
  );
  let column = headers.length + 1;
  for (const specification of specifications) {
    const baseLabel = specification.name;
    let label = baseLabel;
    let suffix = 1;
    while (usedLabels.has(normalizeText(label))) {
      suffix += 1;
      label =
        suffix === 2
          ? `${baseLabel} (Thông số)`
          : `${baseLabel} (Thông số ${suffix})`;
    }
    usedLabels.add(normalizeText(label));
    headers.push({ column, label, specificationId: specification.id });
    column += 1;
  }
  return headers;
}

export async function createSafetyInspectionReportExport(
  filters: SafetyInspectionReportFilters,
  summary: SafetyInspectionReportResult,
) {
  const template = await loadSpreadsheetTemplate('safetyInspectionReport');
  const items = await loadAllExportRows(filters);
  ensureMatchesSummary(items, summary);

  const workbook = template.workbook;
  const summarySheet = findSummarySheet(workbook.worksheets);
  if (!summarySheet) {
    throw new SpreadsheetError(
      'reports.safetyInspection.errors.templateInvalid',
    );
  }
  const dataSheets = getDataSheets(workbook.worksheets, summarySheet);
  const modelGroups = groupExportItemsByModel(items, summary.models);
  const usedSheetNames = new Set(
    workbook.worksheets.map((worksheet) => normalizeText(worksheet.name)),
  );
  const usedTemplateNames = new Set<string>();
  const outputSheets: SafetyInspectionSheetOutput[] = modelGroups.map(
    (model) => {
      const templateCandidates = dataSheets
        .filter(
          (worksheet) => !usedTemplateNames.has(normalizeText(worksheet.name)),
        )
        .map((worksheet) => ({
          worksheet,
          score: sheetNameScore(
            model.modelName,
            model.modelCode,
            worksheet.name,
          ),
        }))
        .sort((left, right) => right.score - left.score);
      const reusable = templateCandidates[0]?.worksheet;
      const sourceSheet = reusable ?? dataSheets[0];
      if (!sourceSheet) {
        throw new SpreadsheetError(
          'reports.safetyInspection.errors.templateInvalid',
        );
      }
      usedTemplateNames.add(normalizeText(sourceSheet.name));

      const exactMatch =
        normalizeText(sourceSheet.name) === normalizeText(model.modelName);
      const sheetName = exactMatch
        ? sourceSheet.name
        : safeSheetName(model.modelName, usedSheetNames);
      if (exactMatch) usedSheetNames.add(normalizeText(sheetName));
      const headerRow = findHeaderRow(sourceSheet);
      const headers = buildOutputSheetHeaders(model.items);

      return {
        sheetName,
        sourceSheetName:
          normalizeText(sheetName) === normalizeText(sourceSheet.name)
            ? undefined
            : sourceSheet.name,
        headerRow,
        dataStartRow: headerRow + 1,
        headers,
        rows: model.items.map((item, index) => {
          const values = new Map<number, unknown>();
          for (const header of headers) {
            const value = getValueForHeader(
              item,
              header.label,
              index + 1,
              header.specificationId,
            );
            if (value !== null && value !== undefined && value !== '') {
              values.set(header.column, value);
            }
          }
          return values;
        }),
      };
    },
  );
  const summaryOutput = createSummaryOutput(filters, items, modelGroups);

  try {
    const blob = await writeSafetyInspectionReportWorkbook(
      template.sourceBlob,
      summarySheet.name,
      outputSheets,
      summaryOutput,
      dataSheets.map((worksheet) => worksheet.name),
    );
    return {
      fileName: `bao-cao-kiem-dinh-thiet-bi-an-toan_${filters.startDate}_${filters.endDate}.xlsx`,
      blob,
    };
  } catch (error) {
    if (error instanceof SpreadsheetError) throw error;
    throw new SpreadsheetError(
      'reports.safetyInspection.errors.templateInvalid',
    );
  }
}
