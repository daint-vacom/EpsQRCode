import type { Material } from '@/project/materials/model/material';
import type { SpreadsheetWorkbook } from '@/lib/spreadsheets/xlsx';
import {
  canStartMaterialSafetyInspection,
  type MaterialSafetyInspectionType,
  type SafetyInspectionFormValues,
  type SafetyInspectionGroupResult,
  type SafetyInspectionResult,
} from '../model/safety-inspection';
import {
  analyzeSafetyInspectionWorkbook,
  isTruthyCheckmark,
  normalizeInspectionSpreadsheetText,
  parseInspectionSpreadsheetDate,
  parseOverallResultText,
  readCellRawAndText,
  type SafetyInspectionFormLayout,
  type SafetyInspectionTabularLayout,
} from './safety-inspection-spreadsheet-common';

export interface ParsedSafetyInspectionChecklistItem {
  row: number;
  stt: string;
  content: string;
  passed: boolean | null;
  note: string;
  hasConflict: boolean;
}

export interface ParsedSafetyInspectionEntry {
  id: string;
  sourceId: string;
  fileName: string;
  sheetName: string;
  excelRow: number;
  layoutKind: 'form' | 'tabular';
  materialIdentifier: string;
  serialNumber: string;
  swl: string;
  manufacturerModel: string;
  manufactureExpiryDate: string;
  inspectionId: string;
  inspectionTypeName: string;
  inspectedAt: Date | null;
  inspectedAtRaw: string;
  inspectorName: string;
  ownerName: string;
  conclusionResult: SafetyInspectionResult | null;
  overallNote: string;
  checklistItems: ParsedSafetyInspectionChecklistItem[];
}

export interface SafetyInspectionSpreadsheetSource {
  id: string;
  file: File;
  status: 'reading' | 'success' | 'error';
  workbook: SpreadsheetWorkbook | null;
  entries: ParsedSafetyInspectionEntry[];
  globalErrors: string[];
}

export interface SafetyInspectionImportPreviewRow {
  id: string;
  sourceId: string;
  fileName: string;
  sheetName: string;
  excelRow: number;
  materialIdentifier: string;
  materialId: string | null;
  materialCode: string;
  materialName: string;
  serialNumber: string;
  inspectionTypeId: string | null;
  inspectionTypeName: string;
  inspectedAt: Date | null;
  inspectorName: string;
  evaluatedCount: number;
  totalCriteriaCount: number;
  passedCount: number;
  failedCount: number;
  overallResult: SafetyInspectionResult | null;
  overallNote: string;
  checklistResult: SafetyInspectionGroupResult[];
  isValid: boolean;
  error: string;
  warning: string;
}

export interface SafetyInspectionImportOutcome {
  rowId: string;
  fileName: string;
  sheetName: string;
  materialCode: string;
  materialName: string;
  status: 'success' | 'error';
  inspectionId?: string;
  message: string;
}

function parseFormSheet(
  sourceId: string,
  fileName: string,
  workbook: SpreadsheetWorkbook,
  layout: SafetyInspectionFormLayout,
): ParsedSafetyInspectionEntry | null {
  const worksheet = workbook.getWorksheet(layout.worksheetName);
  if (!worksheet) return null;

  const readHeader = (key: keyof SafetyInspectionFormLayout['headers']) => {
    const meta = layout.headers[key];
    if (!meta) return { raw: null as unknown, text: '' };
    return readCellRawAndText(worksheet, meta.row, meta.valueColumn);
  };

  const materialIdentifier = readHeader('materialIdentifier').text;
  const serialNumber = readHeader('serialNumber').text;
  const swl = readHeader('swl').text;
  const manufacturerModel = readHeader('manufacturerModel').text;
  const manufactureExpiryDate = readHeader('manufactureExpiryDate').text;
  const inspectionId = readHeader('inspectionId').text;
  const inspectionTypeName = readHeader('inspectionTypeName').text;
  const inspectedAtCell = readHeader('inspectedAt');
  const inspectedAt = parseInspectionSpreadsheetDate(inspectedAtCell.raw);
  const inspectorName = readHeader('inspectorName').text;
  const ownerName = readHeader('ownerName').text;

  const checklistItems: ParsedSafetyInspectionChecklistItem[] = [];
  let hasAnyChecklistMark = false;
  let hasAnyCustomNote = false;

  for (const rowMeta of layout.checklistRows) {
    const passedText = layout.passedColumn
      ? readCellRawAndText(worksheet, rowMeta.row, layout.passedColumn).text
      : '';
    const failedText = layout.failedColumn
      ? readCellRawAndText(worksheet, rowMeta.row, layout.failedColumn).text
      : '';
    const resultText = layout.resultColumn
      ? readCellRawAndText(worksheet, rowMeta.row, layout.resultColumn).text
      : '';
    const noteText = layout.noteColumn
      ? readCellRawAndText(worksheet, rowMeta.row, layout.noteColumn).text
      : '';

    const isPassed = isTruthyCheckmark(passedText);
    const isFailed = isTruthyCheckmark(failedText);
    const hasConflict = isPassed && isFailed;
    let passed: boolean | null = null;
    if (!hasConflict) {
      if (isPassed) passed = true;
      else if (isFailed) passed = false;
      else if (resultText) {
        const parsedRes = parseOverallResultText(resultText);
        if (parsedRes === 'passed') passed = true;
        else if (parsedRes === 'failed') passed = false;
      }
    }

    if (passed !== null || hasConflict) hasAnyChecklistMark = true;
    const isBoilerplateTemplateNote =
      normalizeInspectionSpreadsheetText(noteText) ===
      'day da chiu thu roi khong dua tro lai su dung';
    if (noteText && !isBoilerplateTemplateNote) {
      hasAnyCustomNote = true;
    }

    checklistItems.push({
      row: rowMeta.row,
      stt: rowMeta.stt,
      content: rowMeta.content,
      passed,
      note: isBoilerplateTemplateNote ? '' : noteText,
      hasConflict,
    });
  }

  let conclusionResult: SafetyInspectionResult | null = null;
  let overallNote = '';
  if (layout.conclusionRow) {
    const cText = readCellRawAndText(
      worksheet,
      layout.conclusionRow.row,
      layout.conclusionRow.valueColumn,
    ).text;
    const bodyText = layout.conclusionRow.bodyRow
      ? readCellRawAndText(
          worksheet,
          layout.conclusionRow.bodyRow,
          layout.conclusionRow.bodyColumn,
        ).text
      : '';
    conclusionResult =
      parseOverallResultText(cText) ?? parseOverallResultText(bodyText);
    overallNote = bodyText || (conclusionResult ? '' : cText);
  }

  const isBlankTemplateSheet =
    !materialIdentifier &&
    !serialNumber &&
    !inspectorName &&
    !inspectedAtCell.text &&
    !hasAnyChecklistMark &&
    !hasAnyCustomNote &&
    !conclusionResult &&
    !overallNote;

  if (isBlankTemplateSheet) {
    return null;
  }

  return {
    id: `${sourceId}:${layout.worksheetName}:form`,
    sourceId,
    fileName,
    sheetName: layout.worksheetName,
    excelRow: layout.headers.materialIdentifier?.row ?? 3,
    layoutKind: 'form',
    materialIdentifier,
    serialNumber,
    swl,
    manufacturerModel,
    manufactureExpiryDate,
    inspectionId,
    inspectionTypeName,
    inspectedAt,
    inspectedAtRaw: inspectedAtCell.text,
    inspectorName,
    ownerName,
    conclusionResult,
    overallNote,
    checklistItems,
  };
}

function parseTabularSheet(
  sourceId: string,
  fileName: string,
  workbook: SpreadsheetWorkbook,
  layout: SafetyInspectionTabularLayout,
): ParsedSafetyInspectionEntry[] {
  const worksheet = workbook.getWorksheet(layout.worksheetName);
  if (!worksheet) return [];
  const entries: ParsedSafetyInspectionEntry[] = [];

  for (let row = layout.dataStartRow; row <= worksheet.rowCount; row += 1) {
    const readCol = (key: string) => {
      const col = layout.columnByFieldKey[key];
      return col
        ? readCellRawAndText(worksheet, row, col)
        : { raw: null, text: '' };
    };
    const materialCode = readCol('inspection.materialCode').text;
    const materialName = readCol('inspection.materialName').text;
    const serialNumber = readCol('inspection.serialNumber').text;
    const inspectionTypeName = readCol('inspection.inspectionTypeName').text;
    const inspectedAtCell = readCol('inspection.inspectedAt');
    const inspectorName = readCol('inspection.inspectorName').text;
    const ownerName = readCol('inspection.ownerName').text;
    const overallResultText = readCol('inspection.overallResult').text;
    const overallNote = readCol('inspection.overallNote').text;

    if (
      !materialCode &&
      !materialName &&
      !serialNumber &&
      !inspectorName &&
      !overallResultText
    ) {
      continue;
    }

    entries.push({
      id: `${sourceId}:${layout.worksheetName}:${row}`,
      sourceId,
      fileName,
      sheetName: layout.worksheetName,
      excelRow: row,
      layoutKind: 'tabular',
      materialIdentifier: materialCode || materialName,
      serialNumber,
      swl: '',
      manufacturerModel: '',
      manufactureExpiryDate: '',
      inspectionId: readCol('inspection.id').text,
      inspectionTypeName,
      inspectedAt: parseInspectionSpreadsheetDate(inspectedAtCell.raw),
      inspectedAtRaw: inspectedAtCell.text,
      inspectorName,
      ownerName,
      conclusionResult: parseOverallResultText(overallResultText),
      overallNote,
      checklistItems: [],
    });
  }
  return entries;
}

export function parseSafetyInspectionWorkbook(
  sourceId: string,
  fileName: string,
  workbook: SpreadsheetWorkbook,
): { entries: ParsedSafetyInspectionEntry[]; errors: string[] } {
  const layouts = analyzeSafetyInspectionWorkbook(workbook);
  if (layouts.length === 0) {
    return {
      entries: [],
      errors: [
        'Không nhận diện được trang tính phiếu kiểm định hợp lệ trong tệp Excel.',
      ],
    };
  }

  const entries: ParsedSafetyInspectionEntry[] = [];
  for (const layout of layouts) {
    if (layout.kind === 'form') {
      const entry = parseFormSheet(sourceId, fileName, workbook, layout);
      if (entry) entries.push(entry);
    } else {
      entries.push(...parseTabularSheet(sourceId, fileName, workbook, layout));
    }
  }

  if (entries.length === 0) {
    return {
      entries: [],
      errors: [
        'Các sheet trong tệp Excel hiện đang để trống, chưa có phiếu kiểm định nào được điền.',
      ],
    };
  }

  return { entries, errors: [] };
}

export function matchMaterialForInspectionEntry(
  entry: ParsedSafetyInspectionEntry,
  materials: Material[],
): Material | null {
  const identifier = entry.materialIdentifier.trim();
  const serial = entry.serialNumber.trim();
  const idLower = identifier.toLowerCase();
  const serialLower = serial.toLowerCase();

  if (idLower) {
    const exactCode = materials.find((m) => m.code.toLowerCase() === idLower);
    if (exactCode) return exactCode;

    // Extract candidate code from formats like "TB-001 - Ma ní 5T" or "Ma ní 5T (TB-001)"
    const candidateTokens = [
      identifier.split(/\s+[-·]\s+/)[0]?.trim(),
      /\(([^()]+)\)\s*$/.exec(identifier)?.[1]?.trim(),
    ].filter((token): token is string => Boolean(token));

    for (const token of candidateTokens) {
      const byToken = materials.find(
        (m) => m.code.toLowerCase() === token.toLowerCase(),
      );
      if (byToken) return byToken;
    }
  }

  if (serialLower) {
    const bySerial = materials.filter(
      (m) => m.serialNumber?.trim().toLowerCase() === serialLower,
    );
    if (bySerial.length === 1) return bySerial[0]!;
  }

  if (idLower) {
    const normId = normalizeInspectionSpreadsheetText(identifier);
    const byName = materials.filter((m) => {
      const effectiveName = normalizeInspectionSpreadsheetText(
        m.nameOverride?.trim() || m.modelSnapshot.name,
      );
      return effectiveName && effectiveName === normId;
    });
    if (byName.length === 1) return byName[0]!;

    const bySerialFallback = materials.filter(
      (m) => m.serialNumber?.trim().toLowerCase() === idLower,
    );
    if (bySerialFallback.length === 1) return bySerialFallback[0]!;
  }

  return null;
}

function resolveInspectionType(
  entry: ParsedSafetyInspectionEntry,
  availableTypes: MaterialSafetyInspectionType[],
  defaultInspectionTypeId?: string,
): { type: MaterialSafetyInspectionType | null; error: string } {
  const startable = availableTypes.filter(canStartMaterialSafetyInspection);
  if (startable.length === 0) {
    return {
      type: null,
      error:
        'Thiết bị chưa được kích hoạt loại kiểm định hoặc chưa có checklist kiểm định.',
    };
  }

  const rawType = entry.inspectionTypeName.trim();
  const normType = normalizeInspectionSpreadsheetText(rawType);
  if (normType) {
    const exact = startable.find(
      (t) => normalizeInspectionSpreadsheetText(t.typeName) === normType,
    );
    if (exact) return { type: exact, error: '' };

    const partial = startable.find((t) => {
      const target = normalizeInspectionSpreadsheetText(t.typeName);
      return target.includes(normType) || normType.includes(target);
    });
    if (partial) return { type: partial, error: '' };
  }

  if (defaultInspectionTypeId) {
    const byDefault = startable.find(
      (t) => t.typeId === defaultInspectionTypeId,
    );
    if (byDefault) return { type: byDefault, error: '' };
  }

  if (startable.length === 1) {
    return { type: startable[0]!, error: '' };
  }

  return {
    type: null,
    error: rawType
      ? `Không khớp được loại kiểm tra "${rawType}" với cấu hình thiết bị.`
      : 'Thiết bị có nhiều loại kiểm định; vui lòng điền Loại kiểm tra hoặc chọn loại mặc định.',
  };
}

export function buildSafetyInspectionImportPreviewRows(input: {
  entries: ParsedSafetyInspectionEntry[];
  materials: Material[];
  inspectionTypesByMaterialId: Map<string, MaterialSafetyInspectionType[]>;
  defaultInspectionTypeId?: string;
  fallbackInspectorName: string;
  completeImmediately: boolean;
}): SafetyInspectionImportPreviewRow[] {
  const {
    entries,
    materials,
    inspectionTypesByMaterialId,
    defaultInspectionTypeId,
    fallbackInspectorName,
    completeImmediately,
  } = input;

  return entries.map((entry) => {
    const material = matchMaterialForInspectionEntry(entry, materials);
    const materialName =
      material?.nameOverride?.trim() || material?.modelSnapshot.name || '';
    const baseRow = {
      id: entry.id,
      sourceId: entry.sourceId,
      fileName: entry.fileName,
      sheetName: entry.sheetName,
      excelRow: entry.excelRow,
      materialIdentifier: entry.materialIdentifier,
      materialId: material?.id ?? null,
      materialCode: material?.code ?? '',
      materialName,
      serialNumber: entry.serialNumber || material?.serialNumber || '',
      inspectionTypeId: null as string | null,
      inspectionTypeName: entry.inspectionTypeName,
      inspectedAt: entry.inspectedAt,
      inspectorName: entry.inspectorName.trim() || fallbackInspectorName.trim(),
      evaluatedCount: 0,
      totalCriteriaCount: 0,
      passedCount: 0,
      failedCount: 0,
      overallResult: entry.conclusionResult,
      overallNote: entry.overallNote,
      checklistResult: [] as SafetyInspectionGroupResult[],
    };

    if (!material) {
      return {
        ...baseRow,
        isValid: false,
        error:
          'Không tìm thấy thiết bị khớp với mã nhận dạng hoặc số sê-ri trong hệ thống.',
        warning: '',
      };
    }

    if (!material.isActive) {
      return {
        ...baseRow,
        isValid: false,
        error: 'Thiết bị đang ở trạng thái ngừng hoạt động.',
        warning: '',
      };
    }

    const availableTypes = inspectionTypesByMaterialId.get(material.id) ?? [];
    const { type, error: typeError } = resolveInspectionType(
      entry,
      availableTypes,
      defaultInspectionTypeId,
    );
    if (!type) {
      return {
        ...baseRow,
        isValid: false,
        error: typeError,
        warning: '',
      };
    }

    const errors: string[] = [];
    const warnings: string[] = [];

    if (entry.inspectedAtRaw && !entry.inspectedAt) {
      errors.push(
        `Ngày kiểm tra "${entry.inspectedAtRaw}" không đúng định dạng (dd/MM/yyyy).`,
      );
    }
    const inspectedAt = entry.inspectedAt ?? new Date();
    const inspectorName =
      entry.inspectorName.trim() || fallbackInspectorName.trim();
    if (!inspectorName) {
      errors.push('Thiếu tên người kiểm tra.');
    }

    const conflictItem = entry.checklistItems.find((item) => item.hasConflict);
    if (conflictItem) {
      errors.push(
        `Hạng mục "${conflictItem.content}" đang chọn cả Đạt và Không đạt.`,
      );
    }

    // Map Excel checklist items onto target type checklist
    const dbFlatTotal = type.checklist.reduce(
      (sum, group) => sum + group.criteria.length,
      0,
    );
    const usedExcelIndices = new Set<number>();
    let flatIndex = 0;

    const checklistResult: SafetyInspectionGroupResult[] = type.checklist.map(
      (group) => ({
        id: group.id,
        name: group.name,
        criteria: group.criteria.map((criterion) => {
          const currentIndex = flatIndex;
          flatIndex += 1;

          const normTarget = normalizeInspectionSpreadsheetText(
            criterion.content,
          );
          let matchedIdx = entry.checklistItems.findIndex(
            (item, idx) =>
              !usedExcelIndices.has(idx) &&
              normalizeInspectionSpreadsheetText(item.content) === normTarget,
          );
          if (matchedIdx < 0) {
            matchedIdx = entry.checklistItems.findIndex((item, idx) => {
              if (usedExcelIndices.has(idx)) return false;
              const cand = normalizeInspectionSpreadsheetText(item.content);
              return (
                cand.length >= 6 &&
                (cand.includes(normTarget) || normTarget.includes(cand))
              );
            });
          }
          if (
            matchedIdx < 0 &&
            entry.checklistItems.length === dbFlatTotal &&
            !usedExcelIndices.has(currentIndex)
          ) {
            matchedIdx = currentIndex;
          }

          if (matchedIdx >= 0) {
            usedExcelIndices.add(matchedIdx);
            const matched = entry.checklistItems[matchedIdx]!;
            return {
              id: criterion.id,
              content: criterion.content,
              detail: criterion.detail ?? '',
              passed: matched.passed,
              note: matched.note,
            };
          }

          return {
            id: criterion.id,
            content: criterion.content,
            detail: criterion.detail ?? '',
            passed: null,
            note: '',
          };
        }),
      }),
    );

    const allCriteria = checklistResult.flatMap((g) => g.criteria);
    const evaluatedCount = allCriteria.filter((c) => c.passed !== null).length;
    const passedCount = allCriteria.filter((c) => c.passed === true).length;
    const failedCount = allCriteria.filter((c) => c.passed === false).length;

    if (
      entry.layoutKind === 'form' &&
      entry.checklistItems.length > 0 &&
      usedExcelIndices.size === 0
    ) {
      errors.push(
        'Nội dung checklist trong sheet Excel không khớp với checklist đang cấu hình cho thiết bị.',
      );
    } else if (
      entry.layoutKind === 'form' &&
      usedExcelIndices.size < entry.checklistItems.length
    ) {
      warnings.push(
        `Khớp ${usedExcelIndices.size}/${entry.checklistItems.length} hạng mục từ Excel.`,
      );
    }

    if (completeImmediately && evaluatedCount < dbFlatTotal) {
      errors.push(
        `Mới đánh giá ${evaluatedCount}/${dbFlatTotal} hạng mục; cần đánh giá đủ hoặc chuyển sang Lưu nháp.`,
      );
    }

    const inferredResult: SafetyInspectionResult | null =
      entry.conclusionResult ??
      (failedCount > 0
        ? 'failed'
        : evaluatedCount === dbFlatTotal && dbFlatTotal > 0
          ? 'passed'
          : null);

    if (completeImmediately && !inferredResult) {
      errors.push('Chưa xác định được kết luận Đạt / Không đạt.');
    }

    return {
      ...baseRow,
      inspectionTypeId: type.typeId,
      inspectionTypeName: type.typeName,
      inspectedAt,
      inspectorName,
      evaluatedCount,
      totalCriteriaCount: dbFlatTotal,
      passedCount,
      failedCount,
      overallResult: inferredResult,
      checklistResult,
      isValid: errors.length === 0,
      error: errors.join(' '),
      warning: warnings.join(' '),
    };
  });
}

export function toSafetyInspectionFormValues(
  row: SafetyInspectionImportPreviewRow,
): SafetyInspectionFormValues {
  return {
    inspectedAt: row.inspectedAt ?? new Date(),
    inspectorName: row.inspectorName,
    checklistResult: row.checklistResult,
    overallNote: row.overallNote,
    overallResult: row.overallResult ?? undefined,
  };
}
