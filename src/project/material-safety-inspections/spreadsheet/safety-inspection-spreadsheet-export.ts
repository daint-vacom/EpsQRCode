import type { Material } from '@/project/materials/model/material';
import JSZip from 'jszip';
import type { SpreadsheetWorkbook } from '@/lib/spreadsheets/xlsx';
import type { SafetyInspection } from '../model/safety-inspection';
import {
  analyzeSafetyInspectionWorkbook,
  formatIsoDateDdMmYyyy,
  sanitizeExcelSheetName,
  type SafetyInspectionFormLayout,
  type SafetyInspectionTabularLayout,
} from './safety-inspection-spreadsheet-common';

const XLSX_MIME_TYPE =
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

export interface SafetyInspectionExportRecord {
  inspection: SafetyInspection;
  material: Material | null;
  groupName?: string | null;
}

export interface ExportSafetyInspectionsOptions {
  sourceBlob: Blob;
  workbook: SpreadsheetWorkbook;
  records: SafetyInspectionExportRecord[];
  embedImages?: boolean;
}

interface SheetPart {
  name: string;
  path: string;
  sheetId: string;
  relId: string;
}

function encodeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function decodeXml(value: string): string {
  return value
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&gt;/g, '>')
    .replace(/&lt;/g, '<')
    .replace(/&amp;/g, '&');
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function getAttr(attributes: string, name: string): string | undefined {
  const match = new RegExp(`(?:^|\\s)${escapeRegExp(name)}="([^"]*)"`).exec(
    attributes,
  );
  return match ? decodeXml(match[1]) : undefined;
}

function setAttr(tagOrAttrs: string, name: string, value: string): string {
  const pattern = new RegExp(`\\s${escapeRegExp(name)}="[^"]*"`);
  if (pattern.test(tagOrAttrs)) {
    return tagOrAttrs.replace(pattern, ` ${name}="${encodeXml(value)}"`);
  }
  if (/\/?\s*>$/.test(tagOrAttrs)) {
    return tagOrAttrs.replace(
      /\/?\s*>$/,
      (ending) => ` ${name}="${encodeXml(value)}"${ending}`,
    );
  }
  return `${tagOrAttrs} ${name}="${encodeXml(value)}"`;
}

function removeAttr(attributes: string, name: string): string {
  return attributes.replace(
    new RegExp(`\\s${escapeRegExp(name)}="[^"]*"`, 'g'),
    '',
  );
}

function colNumberToName(col: number): string {
  let n = col;
  let name = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    name = String.fromCharCode(65 + rem) + name;
    n = Math.floor((n - 1) / 26);
  }
  return name;
}

function parseCellRef(
  ref: string | undefined,
): { col: number; row: number } | null {
  if (!ref) return null;
  const match = /^\$?([A-Z]+)\$?(\d+)$/i.exec(ref);
  if (!match) return null;
  let col = 0;
  for (const ch of match[1].toUpperCase()) {
    col = col * 26 + ch.charCodeAt(0) - 64;
  }
  return { col, row: Number(match[2]) };
}

function excelSerial(date: Date): number {
  const localMidnight = Date.UTC(
    date.getFullYear(),
    date.getMonth(),
    date.getDate(),
  );
  return localMidnight / 86_400_000 + 25_569;
}

function xmlElements(xml: string, localName: string) {
  const escaped = escapeRegExp(localName);
  return [
    ...xml.matchAll(
      new RegExp(
        `<((?:[A-Za-z_][\\w.-]*:)?${escaped})\\b([^>]*?)(?:\\/>|>([\\s\\S]*?)<\\/\\1>)`,
        'g',
      ),
    ),
  ];
}

function normalizeZipPath(path: string): string {
  const parts: string[] = [];
  for (const seg of path.replace(/\\/g, '/').split('/')) {
    if (!seg || seg === '.') continue;
    if (seg === '..') parts.pop();
    else parts.push(segmentSafe(seg));
  }
  return parts.join('/');
}

function segmentSafe(seg: string): string {
  return seg;
}

function resolveZipTarget(basePath: string, target: string): string {
  if (target.startsWith('/')) return normalizeZipPath(target);
  const dir = basePath.slice(0, basePath.lastIndexOf('/') + 1);
  return normalizeZipPath(`${dir}${target}`);
}

function readSheetParts(workbookXml: string, relsXml: string): SheetPart[] {
  const targetByRelId = new Map<string, string>();
  for (const match of xmlElements(relsXml, 'Relationship')) {
    const id = getAttr(match[2], 'Id');
    const target = getAttr(match[2], 'Target');
    if (id && target) targetByRelId.set(id, target);
  }

  const sheets: SheetPart[] = [];
  for (const match of xmlElements(workbookXml, 'sheet')) {
    const name = getAttr(match[2], 'name');
    const sheetId = getAttr(match[2], 'sheetId') ?? '1';
    const relId = getAttr(match[2], 'r:id');
    const target = relId ? targetByRelId.get(relId) : undefined;
    if (!name || !relId || !target) continue;
    sheets.push({
      name,
      sheetId,
      relId,
      path: resolveZipTarget('xl/workbook.xml', target),
    });
  }
  return sheets;
}

function serializeCell(
  ref: string,
  value: unknown,
  styleAttr?: string,
  existingFormula?: string,
): string {
  const s = styleAttr ? ` s="${encodeXml(styleAttr)}"` : '';
  if (existingFormula) {
    return `<c r="${ref}"${s}><f>${existingFormula}</f></c>`;
  }
  if (value === null || value === undefined || value === '') {
    return styleAttr ? `<c r="${ref}"${s}/>` : `<c r="${ref}"/>`;
  }
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) {
      return styleAttr ? `<c r="${ref}"${s}/>` : `<c r="${ref}"/>`;
    }
    return `<c r="${ref}"${s}><v>${excelSerial(value)}</v></c>`;
  }
  if (typeof value === 'number' && Number.isFinite(value)) {
    return `<c r="${ref}"${s}><v>${value}</v></c>`;
  }
  if (typeof value === 'boolean') {
    return `<c r="${ref}"${s} t="b"><v>${value ? 1 : 0}</v></c>`;
  }
  const text = String(value);
  const preserve = /^\s|\s$|\n/.test(text) ? ' xml:space="preserve"' : '';
  return `<c r="${ref}"${s} t="inlineStr"><is><t${preserve}>${encodeXml(text)}</t></is></c>`;
}

function extractFormulaInner(cellXml: string): string | undefined {
  const match =
    /<(?:[A-Za-z_][\w.-]*:)?f\b[^>]*>([\s\S]*?)<\/(?:[A-Za-z_][\w.-]*:)?f>/.exec(
      cellXml,
    );
  return match?.[1];
}

function renderRowWithUpdates(
  rowXml: string,
  targetRowNum: number,
  updatesByCol: Map<number, { value: unknown; preserveFormula?: boolean }>,
  options?: { hidden?: boolean; height?: number; clearUnlisted?: boolean },
): string {
  const rowMatch =
    /^<((?:[A-Za-z_][\w.-]*:)?row)\b([^>]*?)(?:\/>|>([\s\S]*?)<\/\1>)$/.exec(
      rowXml,
    );
  if (!rowMatch) return rowXml;
  const tagName = rowMatch[1];
  let rowAttrs = setAttr(rowMatch[2], 'r', String(targetRowNum));
  if (options?.hidden) {
    rowAttrs = setAttr(rowAttrs, 'hidden', '1');
  }
  if (options?.height !== undefined) {
    rowAttrs = setAttr(rowAttrs, 'ht', String(options.height));
    rowAttrs = setAttr(rowAttrs, 'customHeight', '1');
  }

  const rowInner = rowMatch[3] ?? '';
  const cellByCol = new Map<number, string>();
  const pending = new Map(updatesByCol);

  for (const cellMatch of xmlElements(rowInner, 'c')) {
    const oldRef = getAttr(cellMatch[2], 'r');
    const parsed = parseCellRef(oldRef);
    if (!parsed) continue;
    const newRef = `${colNumberToName(parsed.col)}${targetRowNum}`;
    const styleAttr = getAttr(cellMatch[2], 's');
    const update = pending.get(parsed.col);
    if (update) {
      const existingFormula = update.preserveFormula
        ? extractFormulaInner(cellMatch[0])
        : undefined;
      cellByCol.set(
        parsed.col,
        serializeCell(newRef, update.value, styleAttr, existingFormula),
      );
      pending.delete(parsed.col);
    } else if (options?.clearUnlisted) {
      cellByCol.set(parsed.col, serializeCell(newRef, '', styleAttr));
    } else {
      const updatedCell = cellMatch[0].replace(/\br="[^"]*"/, `r="${newRef}"`);
      cellByCol.set(parsed.col, updatedCell);
    }
  }

  const fallbackStyleAttr =
    cellByCol.size === 0
      ? undefined
      : getAttr(xmlElements(rowInner, 'c')[0]?.[2] ?? '', 's');

  for (const [col, remaining] of pending.entries()) {
    const newRef = `${colNumberToName(col)}${targetRowNum}`;
    cellByCol.set(
      col,
      serializeCell(newRef, remaining.value, fallbackStyleAttr),
    );
  }

  const sortedCells = [...cellByCol.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([, xml]) => xml)
    .join('');

  return sortedCells
    ? `<${tagName}${rowAttrs}>${sortedCells}</${tagName}>`
    : `<${tagName}${rowAttrs}/>`;
}

function patchWorksheetCells(
  worksheetXml: string,
  updates: Map<string, { value: unknown; preserveFormula?: boolean }>,
  options?: { hiddenRows?: number[] },
): string {
  if (updates.size === 0 && !options?.hiddenRows?.length) return worksheetXml;

  const hiddenRowSet = new Set(options?.hiddenRows ?? []);
  const updatesByRow = new Map<
    number,
    Map<number, { value: unknown; preserveFormula?: boolean }>
  >();

  for (const [ref, payload] of updates.entries()) {
    const parsed = parseCellRef(ref);
    if (!parsed) continue;
    let rowMap = updatesByRow.get(parsed.row);
    if (!rowMap) {
      rowMap = new Map();
      updatesByRow.set(parsed.row, rowMap);
    }
    rowMap.set(parsed.col, payload);
  }

  return worksheetXml.replace(
    /(<((?:[A-Za-z_][\w.-]*:)?sheetData)\b[^>]*>)([\s\S]*?)(<\/\2>)/,
    (_m, open: string, _tag: string, body: string, close: string) => {
      const rowXmlByNum = new Map<number, string>();
      for (const rowMatch of xmlElements(body, 'row')) {
        const rowNum = Number(getAttr(rowMatch[2], 'r'));
        if (!Number.isInteger(rowNum) || rowNum <= 0) continue;
        const rowUpdates = updatesByRow.get(rowNum) ?? new Map();
        const isHidden = hiddenRowSet.has(rowNum);
        rowXmlByNum.set(
          rowNum,
          rowUpdates.size > 0 || isHidden
            ? renderRowWithUpdates(rowMatch[0], rowNum, rowUpdates, {
                hidden: isHidden,
              })
            : rowMatch[0],
        );
        updatesByRow.delete(rowNum);
      }

      for (const [rowNum, rowUpdates] of updatesByRow.entries()) {
        const cells = [...rowUpdates.entries()]
          .sort((a, b) => a[0] - b[0])
          .map(([col, item]) =>
            serializeCell(`${colNumberToName(col)}${rowNum}`, item.value),
          )
          .join('');
        const hiddenAttr = hiddenRowSet.has(rowNum) ? ' hidden="1"' : '';
        rowXmlByNum.set(
          rowNum,
          `<row r="${rowNum}"${hiddenAttr}>${cells}</row>`,
        );
      }

      const sortedRows = [...rowXmlByNum.entries()]
        .sort((a, b) => a[0] - b[0])
        .map(([, xml]) => xml)
        .join('');
      return `${open}${sortedRows}${close}`;
    },
  );
}

function appendXmlChild(
  xml: string,
  parentName: string,
  child: string,
): string {
  const expr = new RegExp(
    `(<(?:[A-Za-z_][\\w.-]*:)?${escapeRegExp(parentName)}\\b[^>]*>)([\\s\\S]*?)(</(?:[A-Za-z_][\\w.-]*:)?${escapeRegExp(parentName)}>)`,
  );
  return xml.replace(expr, (_m, open: string, body: string, close: string) => {
    return `${open}${body}${child}${close}`;
  });
}

function maxNumericPart(archive: JSZip, pattern: RegExp): number {
  return Object.keys(archive.files).reduce((max, p) => {
    const m = pattern.exec(p);
    return m ? Math.max(max, Number(m[1])) : max;
  }, 0);
}

function updateContentTypes(
  xml: string,
  overrides: Array<{ partName: string; contentType: string }>,
  defaults: Array<{ extension: string; contentType: string }> = [],
): string {
  let next = xml;
  for (const def of defaults) {
    const ext = escapeRegExp(def.extension);
    if (
      !new RegExp(`<Default\\b(?=[^>]*\\bExtension="${ext}")[^>]*/>`, 'i').test(
        next,
      )
    ) {
      next = appendXmlChild(
        next,
        'Types',
        `<Default Extension="${encodeXml(def.extension)}" ContentType="${encodeXml(def.contentType)}"/>`,
      );
    }
  }
  for (const item of overrides) {
    const part = escapeRegExp(item.partName);
    if (
      !new RegExp(`<Override\\b(?=[^>]*\\bPartName="${part}")[^>]*/>`).test(
        next,
      )
    ) {
      next = appendXmlChild(
        next,
        'Types',
        `<Override PartName="${encodeXml(item.partName)}" ContentType="${encodeXml(item.contentType)}"/>`,
      );
    }
  }
  return next;
}

async function cloneTemplateSheet(
  archive: JSZip,
  source: SheetPart,
  targetName: string,
  workbookXml: string,
  workbookRelsXml: string,
): Promise<{
  part: SheetPart;
  workbookXml: string;
  workbookRelsXml: string;
}> {
  const sourceFile = archive.file(source.path);
  if (!sourceFile) {
    throw new Error(`Không tìm thấy sheet mẫu "${source.name}".`);
  }
  const nextSheetNumber =
    maxNumericPart(archive, /^xl\/worksheets\/sheet(\d+)\.xml$/) + 1;
  const targetPath = `xl/worksheets/sheet${nextSheetNumber}.xml`;
  const targetFileName = `sheet${nextSheetNumber}.xml`;

  let worksheetXml = await sourceFile.async('string');
  worksheetXml = worksheetXml.replace(
    /<(?:[A-Za-z_][\w.-]*:)?(?:legacyDrawing|legacyDrawingHF|drawing)\b[^>]*(?:\/>|>[\s\S]*?<\/(?:[A-Za-z_][\w.-]*:)?(?:legacyDrawing|legacyDrawingHF|drawing)>)/g,
    '',
  );
  archive.file(targetPath, worksheetXml);

  const relIds = [...workbookRelsXml.matchAll(/\bId="rId(\d+)"/g)].map((m) =>
    Number(m[1]),
  );
  const nextRelId = `rId${Math.max(0, ...relIds) + 1}`;
  const sheetIds = [
    ...workbookXml.matchAll(/<sheet\b[^>]*\bsheetId="(\d+)"/g),
  ].map((m) => Number(m[1]));
  const nextSheetId = String(Math.max(0, ...sheetIds) + 1);

  const nextRelsXml = appendXmlChild(
    workbookRelsXml,
    'Relationships',
    `<Relationship Id="${nextRelId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/${targetFileName}"/>`,
  );
  const nextWorkbookXml = appendXmlChild(
    workbookXml,
    'sheets',
    `<sheet name="${encodeXml(targetName)}" sheetId="${nextSheetId}" r:id="${nextRelId}"/>`,
  );

  const ctFile = archive.file('[Content_Types].xml');
  if (ctFile) {
    const ctXml = await ctFile.async('string');
    archive.file(
      '[Content_Types].xml',
      updateContentTypes(ctXml, [
        {
          partName: `/${targetPath}`,
          contentType:
            'application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml',
        },
      ]),
    );
  }

  return {
    part: {
      name: targetName,
      path: targetPath,
      sheetId: nextSheetId,
      relId: nextRelId,
    },
    workbookXml: nextWorkbookXml,
    workbookRelsXml: nextRelsXml,
  };
}

function formatManufactureAndExpiry(material: Material | null): string {
  if (!material) return '';
  const mfg = formatIsoDateDdMmYyyy(material.manufacturedDate);
  const exp = formatIsoDateDdMmYyyy(material.expiryDate);
  if (mfg && exp) return `${mfg} - ${exp}`;
  if (mfg) return `NSX: ${mfg}`;
  if (exp) return `HSD: ${exp}`;
  return '';
}

function estimateCriterionRowHeight(
  content: string,
  detail: string,
  note: string,
): number {
  const contentLines = Math.max(1, Math.ceil(content.length / 30));
  const detailLines = Math.max(1, Math.ceil(detail.length / 40));
  const noteLines = Math.max(1, Math.ceil(note.length / 24));
  const explicitLines = Math.max(
    content.split(/\r?\n/).length,
    detail.split(/\r?\n/).length,
    note.split(/\r?\n/).length,
  );
  const lines = Math.max(contentLines, detailLines, noteLines, explicitLines);
  return Math.max(24, Math.min(180, lines * 15 + 8));
}

function buildFormHeaderUpdates(
  layout: SafetyInspectionFormLayout,
  record: SafetyInspectionExportRecord,
): Map<number, Map<number, { value: unknown; preserveFormula?: boolean }>> {
  const updatesByRow = new Map<
    number,
    Map<number, { value: unknown; preserveFormula?: boolean }>
  >();
  const { inspection, material } = record;
  const materialName =
    material?.nameOverride?.trim() || material?.modelSnapshot.name || '';
  const materialIdentifier = material
    ? materialName
      ? `${material.code} - ${materialName}`
      : material.code
    : '';
  const manufacturerModel = material
    ? [material.modelSnapshot.manufacturer, material.modelSnapshot.name]
        .filter(Boolean)
        .join(' / ')
    : '';
  const ownerName =
    material?.status === 'loaned'
      ? (material.borrowerSnapshot?.name ?? material.ownerSnapshot.name)
      : (material?.ownerSnapshot.name ?? '');

  const setHeader = (
    key: keyof SafetyInspectionFormLayout['headers'],
    value: unknown,
  ) => {
    const cell = layout.headers[key];
    if (!cell) return;
    let rowMap = updatesByRow.get(cell.row);
    if (!rowMap) {
      rowMap = new Map();
      updatesByRow.set(cell.row, rowMap);
    }
    rowMap.set(cell.valueColumn, {
      value,
      preserveFormula:
        cell.hasFormula &&
        (value === null || value === undefined || value === ''),
    });
  };

  if (materialName) {
    updatesByRow.set(
      1,
      new Map([
        [
          1,
          {
            value: `PHIẾU KIỂM TRA VÀ KIỂM ĐỊNH - ${materialName.toLocaleUpperCase('vi')}`,
          },
        ],
      ]),
    );
  }

  setHeader('materialIdentifier', materialIdentifier);
  setHeader('serialNumber', material?.serialNumber ?? '');
  setHeader('manufacturerModel', manufacturerModel);
  setHeader('manufactureExpiryDate', formatManufactureAndExpiry(material));
  setHeader('inspectionId', inspection.code);
  setHeader('inspectionTypeName', inspection.inspectionTypeName);
  setHeader('inspectedAt', inspection.inspectedAt);
  setHeader('inspectorName', inspection.inspectorName);
  setHeader('ownerName', ownerName);

  return updatesByRow;
}

function updateWorksheetDimension(
  xml: string,
  lastRow: number,
  lastCol: number,
): string {
  return xml.replace(
    /(<(?:[A-Za-z_][\w.-]*:)?dimension\b[^>]*\bref=")([^"]*)("[^>]*\/?\s*>)/,
    (_m, prefix: string, reference: string, suffix: string) => {
      const start = reference.split(':')[0] || 'A1';
      return `${prefix}${start}:${colNumberToName(lastCol)}${lastRow}${suffix}`;
    },
  );
}

function rewriteFormWorksheetXml(
  worksheetXml: string,
  layout: SafetyInspectionFormLayout,
  record: SafetyInspectionExportRecord,
): { xml: string; rowDelta: number } {
  const headerUpdatesByRow = buildFormHeaderUpdates(layout, record);
  const lastTableCol = Math.max(
    layout.sttColumn,
    layout.criterionColumn,
    layout.detailColumn ?? 0,
    layout.passedColumn ?? 0,
    layout.failedColumn ?? 0,
    layout.resultColumn ?? 0,
    layout.noteColumn ?? 0,
    6,
  );
  const lastTableColName = colNumberToName(lastTableCol);

  let rowDelta = 0;
  let generatedGroupMerges: string[] = [];
  let maxRowNumber = layout.tableHeaderRow;

  const withDynamicSheetData = worksheetXml.replace(
    /(<((?:[A-Za-z_][\w.-]*:)?sheetData)\b[^>]*>)([\s\S]*?)(<\/\2>)/,
    (_m, open: string, _tag: string, body: string, close: string) => {
      const originalRows = xmlElements(body, 'row');
      const headerRows: string[] = [];
      const bodyRowMap = new Map<number, string>();
      const footerRows: Array<{ oldRow: number; xml: string }> = [];

      for (const rowMatch of originalRows) {
        const rowNum = Number(getAttr(rowMatch[2], 'r'));
        if (!Number.isInteger(rowNum) || rowNum <= 0) continue;
        if (rowNum <= layout.tableHeaderRow) {
          const updates = headerUpdatesByRow.get(rowNum);
          headerRows.push(
            updates
              ? renderRowWithUpdates(rowMatch[0], rowNum, updates)
              : rowMatch[0],
          );
        } else if (rowNum <= layout.checklistBodyEndRow) {
          bodyRowMap.set(rowNum, rowMatch[0]);
        } else {
          footerRows.push({ oldRow: rowNum, xml: rowMatch[0] });
        }
      }

      const fallbackBodyRow =
        [...bodyRowMap.values()][0] ??
        `<row r="${layout.tableHeaderRow + 1}"><c r="A${layout.tableHeaderRow + 1}"/></row>`;
      const groupTemplateXml =
        (layout.groupTemplateRow
          ? bodyRowMap.get(layout.groupTemplateRow)
          : undefined) ?? fallbackBodyRow;
      const criterionTemplates = layout.criterionTemplateRows
        .map((r) => bodyRowMap.get(r))
        .filter((xml): xml is string => Boolean(xml));
      if (criterionTemplates.length === 0) {
        criterionTemplates.push(
          [...bodyRowMap.values()].at(-1) ?? fallbackBodyRow,
        );
      }

      const dynamicRows: string[] = [];
      generatedGroupMerges = [];
      let nextRow = layout.tableHeaderRow + 1;
      let criterionIndex = 0;

      record.inspection.checklistResult.forEach((group, groupIndex) => {
        const groupNumber = groupIndex + 1;
        const groupCols = new Map<
          number,
          { value: unknown; preserveFormula?: boolean }
        >([
          [layout.sttColumn, { value: groupNumber }],
          [layout.criterionColumn, { value: group.name }],
        ]);
        dynamicRows.push(
          renderRowWithUpdates(groupTemplateXml, nextRow, groupCols, {
            clearUnlisted: true,
          }),
        );
        generatedGroupMerges.push(
          `${colNumberToName(layout.criterionColumn)}${nextRow}:${lastTableColName}${nextRow}`,
        );
        nextRow += 1;

        group.criteria.forEach((criterion, criterionIdxInGroup) => {
          const tpl =
            criterionTemplates[criterionIndex % criterionTemplates.length]!;
          const critCols = new Map<
            number,
            { value: unknown; preserveFormula?: boolean }
          >();
          critCols.set(layout.sttColumn, {
            value: `${groupNumber}.${criterionIdxInGroup + 1}`,
          });
          critCols.set(layout.criterionColumn, { value: criterion.content });
          if (layout.detailColumn) {
            critCols.set(layout.detailColumn, {
              value: criterion.detail ?? '',
            });
          }
          if (layout.passedColumn) {
            critCols.set(layout.passedColumn, {
              value: criterion.passed === true ? 'X' : '',
            });
          }
          if (layout.failedColumn) {
            critCols.set(layout.failedColumn, {
              value: criterion.passed === false ? 'X' : '',
            });
          }
          if (layout.resultColumn) {
            critCols.set(layout.resultColumn, {
              value:
                criterion.passed === true
                  ? 'Đạt'
                  : criterion.passed === false
                    ? 'Không đạt'
                    : '',
            });
          }
          if (layout.noteColumn) {
            critCols.set(layout.noteColumn, { value: criterion.note ?? '' });
          }

          dynamicRows.push(
            renderRowWithUpdates(tpl, nextRow, critCols, {
              clearUnlisted: true,
              height: estimateCriterionRowHeight(
                criterion.content,
                criterion.detail ?? '',
                criterion.note ?? '',
              ),
            }),
          );
          nextRow += 1;
          criterionIndex += 1;
        });
      });

      const newBodyEndRow = nextRow - 1;
      rowDelta = newBodyEndRow - layout.checklistBodyEndRow;
      maxRowNumber = Math.max(maxRowNumber, newBodyEndRow);

      const conclusionText =
        record.inspection.status === 'in_progress'
          ? 'Đang kiểm định'
          : record.inspection.overallResult === 'passed'
            ? 'Đạt'
            : record.inspection.overallResult === 'failed'
              ? 'Không đạt'
              : '';

      const shiftedFooterRows = footerRows.map(({ oldRow, xml }) => {
        const shiftedRow = oldRow + rowDelta;
        maxRowNumber = Math.max(maxRowNumber, shiftedRow);
        const footerUpdates = new Map<
          number,
          { value: unknown; preserveFormula?: boolean }
        >();
        if (layout.conclusionRow && oldRow === layout.conclusionRow.row) {
          footerUpdates.set(layout.conclusionRow.valueColumn, {
            value: conclusionText,
          });
        }
        if (
          layout.conclusionRow?.bodyRow &&
          oldRow === layout.conclusionRow.bodyRow
        ) {
          footerUpdates.set(layout.conclusionRow.bodyColumn, {
            value: record.inspection.overallNote || '',
          });
        }
        return renderRowWithUpdates(xml, shiftedRow, footerUpdates);
      });

      const allRows = [...headerRows, ...dynamicRows, ...shiftedFooterRows];
      return `${open}${allRows.join('')}${close}`;
    },
  );

  // Update mergeCells (drop old merges in checklist body, add generated group merges, shift footer merges)
  const withUpdatedMerges = withDynamicSheetData.replace(
    /<((?:[A-Za-z_][\w.-]*:)?mergeCells)\b([^>]*)>([\s\S]*?)<\/\1>/,
    (_m, tagName: string, attrs: string, inner: string) => {
      const nextRefs: string[] = [];
      for (const mergeMatch of xmlElements(inner, 'mergeCell')) {
        const ref = getAttr(mergeMatch[2], 'ref');
        if (!ref) continue;
        const [startStr, endStr] = ref.split(':');
        const start = parseCellRef(startStr);
        const end = parseCellRef(endStr ?? startStr);
        if (!start || !end) {
          nextRefs.push(ref);
          continue;
        }
        if (end.row <= layout.tableHeaderRow) {
          nextRefs.push(ref);
        } else if (start.row > layout.checklistBodyEndRow) {
          nextRefs.push(
            `${colNumberToName(start.col)}${start.row + rowDelta}:${colNumberToName(end.col)}${end.row + rowDelta}`,
          );
        }
      }
      nextRefs.push(...generatedGroupMerges);
      const nextAttrs = setAttr(attrs, 'count', String(nextRefs.length));
      const body = nextRefs
        .map((r) => `<mergeCell ref="${encodeXml(r)}"/>`)
        .join('');
      return `<${tagName}${nextAttrs}>${body}</${tagName}>`;
    },
  );

  return {
    xml: updateWorksheetDimension(
      withUpdatedMerges,
      maxRowNumber,
      lastTableCol,
    ),
    rowDelta,
  };
}

async function attachImagesToWorksheet(
  archive: JSZip,
  sheetPart: SheetPart,
  layout: SafetyInspectionFormLayout,
  record: SafetyInspectionExportRecord,
  rowDelta: number,
) {
  if (layout.imageSlots.length === 0) return;
  const imageAttachments = record.inspection.attachments
    .filter(
      (att) =>
        Boolean(att.url) &&
        ['image/png', 'image/jpeg', 'image/jpg'].includes(
          att.mimeType.toLowerCase(),
        ),
    )
    .slice(0, layout.imageSlots.length);
  if (imageAttachments.length === 0) return;

  const fetchedImages: Array<{
    slotIndex: number;
    ext: 'png' | 'jpeg';
    bytes: ArrayBuffer;
  }> = [];

  for (let i = 0; i < imageAttachments.length; i += 1) {
    const att = imageAttachments[i];
    if (!att?.url) continue;
    try {
      const response = await fetch(att.url);
      if (!response.ok) continue;
      const bytes = await response.arrayBuffer();
      const ext = att.mimeType.toLowerCase().includes('png') ? 'png' : 'jpeg';
      fetchedImages.push({ slotIndex: i, ext, bytes });
    } catch {
      // Skip image if signed URL fetch fails
    }
  }
  if (fetchedImages.length === 0) return;

  const drawingNum =
    maxNumericPart(archive, /^xl\/drawings\/drawing(\d+)\.xml$/) + 1;
  const drawingPath = `xl/drawings/drawing${drawingNum}.xml`;
  const drawingRelsPath = `xl/drawings/_rels/drawing${drawingNum}.xml.rels`;

  const anchors: string[] = [];
  const drawingRels: string[] = [];
  const mediaStart = maxNumericPart(
    archive,
    /^xl\/media\/image(\d+)\.[a-z]+$/i,
  );

  fetchedImages.forEach((img, index) => {
    const slot = layout.imageSlots[img.slotIndex];
    if (!slot) return;
    const mediaNum = mediaStart + index + 1;
    const mediaPath = `xl/media/image${mediaNum}.${img.ext}`;
    const relId = `rId${index + 1}`;
    archive.file(mediaPath, img.bytes);
    drawingRels.push(
      `<Relationship Id="${relId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/image${mediaNum}.${img.ext}"/>`,
    );
    const shiftedRow = slot.row + rowDelta;
    const fromCol = slot.fromCol - 1;
    const toCol = slot.toCol;
    const fromRow = shiftedRow - 1;
    const toRow = shiftedRow;
    anchors.push(
      `<xdr:twoCellAnchor editAs="oneCell">` +
        `<xdr:from><xdr:col>${fromCol}</xdr:col><xdr:colOff>38100</xdr:colOff><xdr:row>${fromRow}</xdr:row><xdr:rowOff>38100</xdr:rowOff></xdr:from>` +
        `<xdr:to><xdr:col>${toCol}</xdr:col><xdr:colOff>-38100</xdr:colOff><xdr:row>${toRow}</xdr:row><xdr:rowOff>-38100</xdr:rowOff></xdr:to>` +
        `<xdr:pic><xdr:nvPicPr><xdr:cNvPr id="${index + 2}" name="Picture ${index + 1}"/><xdr:cNvPicPr><a:picLocks noChangeAspect="1"/></xdr:cNvPicPr></xdr:nvPicPr>` +
        `<xdr:blipFill><a:blip xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" r:embed="${relId}"/><a:stretch><a:fillRect/></a:stretch></xdr:blipFill>` +
        `<xdr:spPr><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></xdr:spPr></xdr:pic><xdr:clientData/></xdr:twoCellAnchor>`,
    );
  });

  if (anchors.length === 0) return;

  const drawingXml =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">` +
    `${anchors.join('')}</xdr:wsDr>`;
  const drawingRelsXml =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
    `${drawingRels.join('')}</Relationships>`;

  archive.file(drawingPath, drawingXml);
  archive.file(drawingRelsPath, drawingRelsXml);

  const sheetFileName = sheetPart.path.split('/').pop()!;
  const sheetRelsPath = `xl/worksheets/_rels/${sheetFileName}.rels`;
  const existingSheetRels = archive.file(sheetRelsPath)
    ? await archive.file(sheetRelsPath)!.async('string')
    : `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"></Relationships>`;
  const relIds = [...existingSheetRels.matchAll(/\bId="rId(\d+)"/g)].map((m) =>
    Number(m[1]),
  );
  const drawingRelId = `rId${Math.max(0, ...relIds) + 1}`;
  archive.file(
    sheetRelsPath,
    appendXmlChild(
      existingSheetRels,
      'Relationships',
      `<Relationship Id="${drawingRelId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/drawing" Target="../drawings/drawing${drawingNum}.xml"/>`,
    ),
  );

  const sheetFile = archive.file(sheetPart.path);
  if (sheetFile) {
    let sheetXml = await sheetFile.async('string');
    const drawingTag = `<drawing r:id="${drawingRelId}"/>`;
    const insertBefore =
      /(<(?:[A-Za-z_][\w.-]*:)?(?:legacyDrawing|legacyDrawingHF|drawingHF|picture|oleObjects|controls|webPublishItems|tableParts|extLst)\b|<\/worksheet>)/;
    sheetXml = sheetXml.replace(insertBefore, `${drawingTag}$1`);
    archive.file(sheetPart.path, sheetXml);
  }

  const ctFile = archive.file('[Content_Types].xml');
  if (ctFile) {
    archive.file(
      '[Content_Types].xml',
      updateContentTypes(
        await ctFile.async('string'),
        [
          {
            partName: `/${drawingPath}`,
            contentType:
              'application/vnd.openxmlformats-officedocument.drawing+xml',
          },
        ],
        [
          { extension: 'png', contentType: 'image/png' },
          { extension: 'jpg', contentType: 'image/jpeg' },
          { extension: 'jpeg', contentType: 'image/jpeg' },
        ],
      ),
    );
  }
}

function buildTabularUpdates(
  layout: SafetyInspectionTabularLayout,
  records: SafetyInspectionExportRecord[],
) {
  const updates = new Map<string, { value: unknown }>();
  records.forEach((record, index) => {
    const row = layout.dataStartRow + index;
    const { inspection, material } = record;
    const materialName =
      material?.nameOverride?.trim() || material?.modelSnapshot.name || '';
    const ownerName =
      material?.status === 'loaned'
        ? (material.borrowerSnapshot?.name ?? material.ownerSnapshot.name)
        : (material?.ownerSnapshot.name ?? '');
    const valuesByKey: Record<string, unknown> = {
      'inspection.id': inspection.code,
      'inspection.materialCode': material?.code ?? '',
      'inspection.materialName': materialName,
      'inspection.serialNumber': material?.serialNumber ?? '',
      'inspection.inspectionTypeName': inspection.inspectionTypeName,
      'inspection.inspectedAt': inspection.inspectedAt,
      'inspection.inspectorName': inspection.inspectorName,
      'inspection.ownerName': ownerName,
      'inspection.status':
        inspection.status === 'in_progress' ? 'Đang kiểm định' : 'Hoàn tất',
      'inspection.overallResult':
        inspection.overallResult === 'passed'
          ? 'Đạt'
          : inspection.overallResult === 'failed'
            ? 'Không đạt'
            : '',
      'inspection.overallNote': inspection.overallNote,
      'inspection.checklistSummary': inspection.checklistResult
        .flatMap((g) =>
          g.criteria.map(
            (c) =>
              `${c.content}${c.detail ? ` (${c.detail})` : ''}: ${
                c.passed === true
                  ? 'Đạt'
                  : c.passed === false
                    ? 'Không đạt'
                    : 'Chưa đánh giá'
              }${c.note ? ` (${c.note})` : ''}`,
          ),
        )
        .join('\n'),
    };
    for (const [key, col] of Object.entries(layout.columnByFieldKey)) {
      if (key in valuesByKey) {
        updates.set(`${colNumberToName(col)}${row}`, {
          value: valuesByKey[key],
        });
      }
    }
  });
  return {
    updates,
    hiddenRows: layout.markerRow ? [layout.markerRow] : [],
  };
}

function makeUniqueSheetName(baseName: string, usedNames: Set<string>): string {
  const sanitized = sanitizeExcelSheetName(baseName);
  if (!usedNames.has(sanitized.toLowerCase())) {
    usedNames.add(sanitized.toLowerCase());
    return sanitized;
  }
  for (let i = 2; i < 10_000; i += 1) {
    const suffix = ` (${i})`;
    const candidate = `${sanitized.slice(0, 31 - suffix.length)}${suffix}`;
    if (!usedNames.has(candidate.toLowerCase())) {
      usedNames.add(candidate.toLowerCase());
      return candidate;
    }
  }
  return sanitized;
}

function renameSheetInWorkbookXml(
  workbookXml: string,
  targetSheetId: string,
  newName: string,
): string {
  return workbookXml.replace(
    /<((?:[A-Za-z_][\w.-]*:)?sheet)\b([^>]*?)(\/>|>)/g,
    (tag, tagName: string, attributes: string, ending: string) => {
      if (getAttr(attributes, 'sheetId') !== targetSheetId) return tag;
      return `<${tagName}${setAttr(attributes, 'name', newName)}${ending}`;
    },
  );
}

function getExportedSheetBaseName(
  record: SafetyInspectionExportRecord,
  fallbackIndex?: number,
): string {
  const materialName =
    record.material?.nameOverride?.trim() ||
    record.material?.modelSnapshot.name?.trim() ||
    '';
  if (materialName) return materialName;
  if (record.material?.code) return record.material.code;
  if (record.inspection.inspectionTypeName) {
    return record.inspection.inspectionTypeName;
  }
  return fallbackIndex !== undefined
    ? `Phiếu ${fallbackIndex}`
    : 'Phiếu kiểm định';
}

function hideTemplateSheetsAndActivateFirstVisible(
  workbookXml: string,
  visibleSheetNames: Set<string>,
): string {
  let activeTabIndex = 0;
  let sheetIndex = 0;
  let foundActive = false;

  const updated = workbookXml.replace(
    /<((?:[A-Za-z_][\w.-]*:)?sheet)\b([^>]*?)(\/>|>)/g,
    (tag, tagName: string, attributes: string, ending: string) => {
      const name = getAttr(attributes, 'name') ?? '';
      const isVisible = visibleSheetNames.has(name.toLocaleLowerCase('vi'));
      if (isVisible && !foundActive) {
        activeTabIndex = sheetIndex;
        foundActive = true;
      }
      sheetIndex += 1;
      const nextAttrs = isVisible
        ? removeAttr(attributes, 'state')
        : setAttr(attributes, 'state', 'hidden');
      return `<${tagName}${nextAttrs}${ending}`;
    },
  );

  if (!foundActive) return updated;
  return updated.replace(
    /<(?:[A-Za-z_][\w.-]*:)?workbookView\b[^>]*\/?>/,
    (tag) => setAttr(tag, 'activeTab', String(activeTabIndex)),
  );
}

function enableWorkbookRecalculation(workbookXml: string): string {
  if (/<calcPr\b/i.test(workbookXml)) {
    return workbookXml.replace(
      /<(?:[A-Za-z_][\w.-]*:)?calcPr\b[^>]*\/?>/i,
      (tag) => setAttr(tag, 'fullCalcOnLoad', '1'),
    );
  }
  return appendXmlChild(
    workbookXml,
    'workbook',
    '<calcPr calcId="191029" fullCalcOnLoad="1"/>',
  );
}

export async function exportSafetyInspectionsWorkbook({
  sourceBlob,
  workbook,
  records,
  embedImages = true,
}: ExportSafetyInspectionsOptions): Promise<Blob> {
  if (records.length === 0) {
    throw new Error('Không có phiếu kiểm định nào để xuất.');
  }

  const layouts = analyzeSafetyInspectionWorkbook(workbook);
  if (layouts.length === 0) {
    throw new Error('Biểu mẫu Excel chưa có cấu trúc phiếu kiểm định hợp lệ.');
  }

  const archive = await JSZip.loadAsync(await sourceBlob.arrayBuffer());
  const workbookFile = archive.file('xl/workbook.xml');
  const relsPath = 'xl/_rels/workbook.xml.rels';
  const relsFile = archive.file(relsPath);
  if (!workbookFile || !relsFile) {
    throw new Error('Tệp biểu mẫu Excel không đúng cấu trúc OOXML.');
  }

  let workbookXml = await workbookFile.async('string');
  let relsXml = await relsFile.async('string');
  let sheetParts = readSheetParts(workbookXml, relsXml);
  const partByName = new Map(
    sheetParts.map((part) => [part.name.toLocaleLowerCase('vi'), part]),
  );

  const tabularLayout = layouts.find(
    (layout): layout is SafetyInspectionTabularLayout =>
      layout.kind === 'tabular',
  );
  if (tabularLayout) {
    const part = partByName.get(
      tabularLayout.worksheetName.toLocaleLowerCase('vi'),
    );
    if (!part) {
      throw new Error(
        `Không tìm thấy trang tính "${tabularLayout.worksheetName}".`,
      );
    }
    const file = archive.file(part.path);
    if (file) {
      const { updates, hiddenRows } = buildTabularUpdates(
        tabularLayout,
        records,
      );
      archive.file(
        part.path,
        patchWorksheetCells(await file.async('string'), updates, {
          hiddenRows,
        }),
      );
    }
    archive.file('xl/workbook.xml', enableWorkbookRecalculation(workbookXml));
    return archive.generateAsync({
      type: 'blob',
      mimeType: XLSX_MIME_TYPE,
      compression: 'DEFLATE',
    });
  }

  const formLayout = layouts.find(
    (layout): layout is SafetyInspectionFormLayout => layout.kind === 'form',
  );
  if (!formLayout) {
    throw new Error('Không tìm thấy sheet biểu mẫu phù hợp trong file.');
  }

  const sourcePart = partByName.get(
    formLayout.worksheetName.toLocaleLowerCase('vi'),
  );
  const sourceFile = sourcePart ? archive.file(sourcePart.path) : null;
  if (!sourcePart || !sourceFile) {
    throw new Error(`Không tìm thấy trang tính "${formLayout.worksheetName}".`);
  }

  const visibleOutputNames = new Set<string>();

  if (records.length === 1) {
    const record = records[0]!;
    const otherSheetNames = new Set(
      sheetParts
        .filter((p) => p.sheetId !== sourcePart.sheetId)
        .map((p) => p.name.toLocaleLowerCase('vi')),
    );
    const targetSheetName = makeUniqueSheetName(
      getExportedSheetBaseName(record),
      otherSheetNames,
    );
    const { xml, rowDelta } = rewriteFormWorksheetXml(
      await sourceFile.async('string'),
      formLayout,
      record,
    );
    archive.file(sourcePart.path, xml);
    if (embedImages) {
      await attachImagesToWorksheet(
        archive,
        sourcePart,
        formLayout,
        record,
        rowDelta,
      );
    }
    workbookXml = renameSheetInWorkbookXml(
      workbookXml,
      sourcePart.sheetId,
      targetSheetName,
    );
    visibleOutputNames.add(targetSheetName.toLocaleLowerCase('vi'));
  } else {
    const usedSheetNames = new Set(
      sheetParts.map((p) => p.name.toLocaleLowerCase('vi')),
    );

    for (let index = 0; index < records.length; index += 1) {
      const record = records[index]!;
      const targetName = makeUniqueSheetName(
        getExportedSheetBaseName(record, index + 1),
        usedSheetNames,
      );
      const cloned = await cloneTemplateSheet(
        archive,
        sourcePart,
        targetName,
        workbookXml,
        relsXml,
      );
      workbookXml = cloned.workbookXml;
      relsXml = cloned.workbookRelsXml;
      sheetParts = [...sheetParts, cloned.part];

      const clonedFile = archive.file(cloned.part.path);
      if (clonedFile) {
        const { xml, rowDelta } = rewriteFormWorksheetXml(
          await clonedFile.async('string'),
          formLayout,
          record,
        );
        archive.file(cloned.part.path, xml);
        if (embedImages && records.length <= 20) {
          await attachImagesToWorksheet(
            archive,
            cloned.part,
            formLayout,
            record,
            rowDelta,
          );
        }
      }
      visibleOutputNames.add(cloned.part.name.toLocaleLowerCase('vi'));
    }
  }

  workbookXml = hideTemplateSheetsAndActivateFirstVisible(
    enableWorkbookRecalculation(workbookXml),
    visibleOutputNames,
  );
  archive.file('xl/workbook.xml', workbookXml);
  archive.file(relsPath, relsXml);

  return archive.generateAsync({
    type: 'blob',
    mimeType: XLSX_MIME_TYPE,
    compression: 'DEFLATE',
  });
}
