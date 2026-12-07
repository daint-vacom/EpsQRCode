import JSZip from 'jszip';

const XLSX_MIME_TYPE =
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

export interface SafetyInspectionSheetOutput {
  sheetName: string;
  sourceSheetName?: string;
  headerRow: number;
  dataStartRow: number;
  headers: Array<{
    column: number;
    label: string;
    specificationId?: string;
  }>;
  rows: Array<Map<number, unknown>>;
}

export interface SafetyInspectionSummaryOutput {
  modelHeaders: Array<{ column: number; label: string }>;
  modelRows: Array<Map<number, unknown>>;
  modelTotals: Map<number, unknown>;
  periodHeaders: Array<{ column: number; label: string }>;
  periodValues: Map<number, unknown>;
}

interface WorkbookSheetPart {
  name: string;
  path: string;
}

interface XmlCell {
  column: number;
  xml: string;
}

function decodeXml(value: string) {
  return value
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&gt;/g, '>')
    .replace(/&lt;/g, '<')
    .replace(/&amp;/g, '&');
}

function encodeXml(value: string) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function getAttribute(attributes: string, name: string) {
  const match = new RegExp(`(?:^|\\s)${escapeRegExp(name)}="([^"]*)"`).exec(
    attributes,
  );
  return match ? decodeXml(match[1]) : undefined;
}

function setAttribute(tag: string, name: string, value: string) {
  const attributePattern = new RegExp(`\\s${escapeRegExp(name)}="[^"]*"`);
  if (attributePattern.test(tag)) {
    return tag.replace(attributePattern, ` ${name}="${encodeXml(value)}"`);
  }
  if (!tag.startsWith('<')) return `${tag} ${name}="${encodeXml(value)}"`;
  return tag.replace(
    /\/?\s*>$/,
    (ending) => ` ${name}="${encodeXml(value)}"${ending}`,
  );
}

function removeAttribute(attributes: string, name: string) {
  return attributes.replace(
    new RegExp(`\\s${escapeRegExp(name)}="[^"]*"`, 'g'),
    '',
  );
}

function normalizeZipPath(path: string) {
  const segments: string[] = [];
  for (const segment of path.replace(/\\/g, '/').split('/')) {
    if (!segment || segment === '.') continue;
    if (segment === '..') segments.pop();
    else segments.push(segment);
  }
  return segments.join('/');
}

function resolveZipTarget(basePath: string, target: string) {
  if (target.startsWith('/')) return normalizeZipPath(target);
  const baseDirectory = basePath.slice(0, basePath.lastIndexOf('/') + 1);
  return normalizeZipPath(`${baseDirectory}${target}`);
}

function xmlElements(xml: string, localName: string) {
  const escapedName = escapeRegExp(localName);
  const expression = new RegExp(
    `<((?:[A-Za-z_][\\w.-]*:)?${escapedName})\\b([^>]*?)(?:\\/>|>([\\s\\S]*?)<\\/\\1>)`,
    'g',
  );
  return [...xml.matchAll(expression)];
}

function readWorkbookSheets(workbookXml: string, relationshipsXml: string) {
  const relationships = new Map<string, string>();
  for (const match of xmlElements(relationshipsXml, 'Relationship')) {
    const relationshipId = getAttribute(match[2], 'Id');
    const target = getAttribute(match[2], 'Target');
    if (relationshipId && target) relationships.set(relationshipId, target);
  }

  const sheetParts: WorkbookSheetPart[] = [];
  for (const match of xmlElements(workbookXml, 'sheet')) {
    const name = getAttribute(match[2], 'name');
    const relationshipId = getAttribute(match[2], 'r:id');
    const target = relationshipId
      ? relationships.get(relationshipId)
      : undefined;
    if (!name || !target) continue;
    sheetParts.push({
      name,
      path: resolveZipTarget('xl/workbook.xml', target),
    });
  }
  return sheetParts;
}

function parseCellReference(reference: string | undefined) {
  if (!reference) return null;
  const match = /^\$?([A-Z]+)\$?\d+$/i.exec(reference);
  if (!match) return null;
  let column = 0;
  for (const character of match[1].toUpperCase()) {
    column = column * 26 + character.charCodeAt(0) - 64;
  }
  return column;
}

function cellColumnName(column: number) {
  let remaining = column;
  let name = '';
  while (remaining > 0) {
    const remainder = (remaining - 1) % 26;
    name = String.fromCharCode(65 + remainder) + name;
    remaining = Math.floor((remaining - 1) / 26);
  }
  return name;
}

function rowNumberFromXml(rowXml: string) {
  const openingTag = /^<[^\s>]+([^>]*)>/.exec(rowXml)?.[1] ?? '';
  const value = getAttribute(openingTag, 'r');
  const rowNumber = Number(value);
  return Number.isInteger(rowNumber) && rowNumber > 0 ? rowNumber : null;
}

function clearCellPayload(cellXml: string, rowNumber?: number) {
  const match =
    /^<((?:[A-Za-z_][\w.-]*:)?c)\b([^>]*?)(?:\/>|>([\s\S]*?)<\/\1>)$/.exec(
      cellXml,
    );
  if (!match) return cellXml;

  const tagName = match[1];
  let attributes = removeAttribute(match[2], 't');
  if (rowNumber !== undefined) {
    const cellReference = getAttribute(attributes, 'r');
    const column = parseCellReference(cellReference);
    if (column && cellReference) {
      attributes = attributes.replace(
        new RegExp(`(\\br=")[^"]*(")`),
        `$1${cellColumnName(column)}${rowNumber}$2`,
      );
    }
  }

  const inner = (match[3] ?? '')
    .replace(/<(?:[A-Za-z_][\w.-]*:)?(?:f|v|is)\b[^>]*\/>/g, '')
    .replace(
      /<(?:[A-Za-z_][\w.-]*:)?(?:f|v|is)\b[^>]*>[\s\S]*?<\/(?:[A-Za-z_][\w.-]*:)?(?:f|v|is)>/g,
      '',
    );
  return `<${tagName}${attributes}>${inner}</${tagName}>`;
}

function insertCellPayload(cellXml: string, payload: string, type?: string) {
  const match = /^<((?:[A-Za-z_][\w.-]*:)?c)\b([^>]*?)>([\s\S]*?)<\/\1>$/.exec(
    cellXml,
  );
  if (!match) return cellXml;
  const tagName = match[1];
  let attributes = match[2];
  if (type) attributes = setAttribute(attributes, 't', type);
  const inner = match[3];
  const extensionIndex = inner.search(/<(?:[A-Za-z_][\w.-]*:)?extLst\b/);
  const nextInner =
    extensionIndex < 0
      ? `${inner}${payload}`
      : `${inner.slice(0, extensionIndex)}${payload}${inner.slice(extensionIndex)}`;
  return `<${tagName}${attributes}>${nextInner}</${tagName}>`;
}

function excelDateSerial(value: Date) {
  return value.getTime() / 86_400_000 + 25_569;
}

function serializeCellValue(value: unknown) {
  if (value === null || value === undefined || value === '') return null;
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return null;
    return {
      type: undefined,
      payload: `<v>${excelDateSerial(value)}</v>`,
    };
  }
  if (typeof value === 'number') {
    return Number.isFinite(value)
      ? { type: undefined, payload: `<v>${value}</v>` }
      : null;
  }
  if (typeof value === 'boolean') {
    return { type: 'b', payload: `<v>${value ? 1 : 0}</v>` };
  }
  const text = String(value);
  const preserveSpace = /^\s|\s$/.test(text) ? ' xml:space="preserve"' : '';
  return {
    type: 'inlineStr',
    payload: `<is><t${preserveSpace}>${encodeXml(text)}</t></is>`,
  };
}

function readCellStyleByColumn(rowXml: string) {
  const styles = new Map<number, string>();
  const cellMatches = xmlElements(rowXml, 'c');
  for (const match of cellMatches) {
    const reference = getAttribute(match[2], 'r');
    const column = parseCellReference(reference);
    const style = getAttribute(match[2], 's');
    if (column && style) styles.set(column, style);
  }
  return styles;
}

function buildCellXml(
  column: number,
  rowNumber: number,
  value: unknown,
  style: string | undefined,
  tagName = 'c',
) {
  let attributes = ` r="${cellColumnName(column)}${rowNumber}"`;
  if (style) attributes += ` s="${encodeXml(style)}"`;
  const cellXml = `<${tagName}${attributes}></${tagName}>`;
  const serialized = serializeCellValue(value);
  return serialized
    ? insertCellPayload(cellXml, serialized.payload, serialized.type)
    : cellXml;
}

function transformRowCells(
  body: string,
  rowNumber: number,
  values: Map<number, unknown>,
  styles: Map<number, string>,
  maxColumn?: number,
) {
  const cells: XmlCell[] = [];
  const cellExpression =
    /<((?:[A-Za-z_][\w.-]*:)?c)\b([^>]*?)(?:\/>|>([\s\S]*?)<\/\1>)/g;
  const remainder = body.replace(
    cellExpression,
    (cellXml, _tagName: string, attributes: string) => {
      const column = parseCellReference(getAttribute(attributes, 'r'));
      if (!column) return cellXml;
      if (maxColumn && column > maxColumn) return '';
      const cleanCell = clearCellPayload(cellXml, rowNumber);
      const serialized = serializeCellValue(values.get(column));
      const xml = serialized
        ? insertCellPayload(cleanCell, serialized.payload, serialized.type)
        : cleanCell;
      cells.push({ column, xml });
      return '';
    },
  );

  for (const [column, value] of values) {
    if (maxColumn && column > maxColumn) continue;
    if (cells.some((cell) => cell.column === column)) continue;
    cells.push({
      column,
      xml: buildCellXml(column, rowNumber, value, styles.get(column)),
    });
  }
  cells.sort((left, right) => left.column - right.column);
  return `${cells.map((cell) => cell.xml).join('')}${remainder}`;
}

function setRowNumber(rowXml: string, rowNumber: number) {
  return rowXml.replace(
    /^(<((?:[A-Za-z_][\w.-]*:)?row)\b)([^>]*)(>)/,
    (
      _match,
      start: string,
      _tagName: string,
      attributes: string,
      end: string,
    ) => `${start}${setAttribute(attributes, 'r', String(rowNumber))}${end}`,
  );
}

function rewriteRow(
  rowXml: string,
  rowNumber: number,
  values: Map<number, unknown>,
  styles: Map<number, string>,
  maxColumn?: number,
) {
  const openTag = /^<((?:[A-Za-z_][\w.-]*:)?row)\b([^>]*)>/.exec(rowXml);
  if (!openTag) return rowXml;
  const tagName = openTag[1];
  const visibleAttributes = removeAttribute(
    removeAttribute(openTag[2], 'hidden'),
    'collapsed',
  );
  const attributes = setAttribute(visibleAttributes, 'r', String(rowNumber));
  const body = rowXml.slice(
    openTag[0].length,
    rowXml.lastIndexOf(`</${tagName}>`),
  );
  const rewrittenBody = transformRowCells(
    body,
    rowNumber,
    values,
    styles,
    maxColumn,
  );
  return `<${tagName}${attributes}>${rewrittenBody}</${tagName}>`;
}

function cloneRow(rowXml: string, rowNumber: number) {
  const renamed = setRowNumber(rowXml, rowNumber);
  const tagName = /^<((?:[A-Za-z_][\w.-]*:)?row)\b/.exec(renamed)?.[1];
  if (!tagName) return renamed;
  const openTag = new RegExp(`^<${escapeRegExp(tagName)}\\b([^>]*)>`).exec(
    renamed,
  );
  if (!openTag) return renamed;
  const body = renamed.slice(
    openTag[0].length,
    renamed.lastIndexOf(`</${tagName}>`),
  );
  const cleanBody = body.replace(
    /<((?:[A-Za-z_][\w.-]*:)?c)\b([^>]*?)(?:\/>|>([\s\S]*?)<\/\1>)/g,
    (cellXml) => clearCellPayload(cellXml, rowNumber),
  );
  return `<${tagName}${openTag[1]}>${cleanBody}</${tagName}>`;
}

function rewriteDataSheet(xml: string, plan: SafetyInspectionSheetOutput) {
  const dataStartRow = Math.max(plan.dataStartRow, plan.headerRow + 1);
  const outputLastRow = dataStartRow + Math.max(plan.rows.length, 1) - 1;
  const rowExpression =
    /<((?:[A-Za-z_][\w.-]*:)?row)\b([^>]*?)(?:\/>|>([\s\S]*?)<\/\1>)/g;
  const dataStartMatch = [...xml.matchAll(rowExpression)].find((match) => {
    const rowNumber = Number(getAttribute(match[2], 'r'));
    return rowNumber === dataStartRow;
  });
  const headerMatch = [...xml.matchAll(rowExpression)].find((match) => {
    const rowNumber = Number(getAttribute(match[2], 'r'));
    return rowNumber === plan.headerRow;
  });
  if (!headerMatch) {
    throw new Error(`No header row exists for worksheet ${plan.sheetName}.`);
  }
  const templateRowXml = dataStartMatch?.[0];
  if (plan.rows.length && !templateRowXml) {
    throw new Error(
      `No styled data row exists for worksheet ${plan.sheetName}.`,
    );
  }
  const styleByColumn = templateRowXml
    ? readCellStyleByColumn(templateRowXml)
    : new Map<number, string>();
  const headerStyles = readCellStyleByColumn(headerMatch[0]);
  const dataFallbackStyle = [...styleByColumn.values()].at(-1);
  const headerFallbackStyle = [...headerStyles.values()].at(-1);
  const lastColumn = plan.headers.reduce(
    (maximum, header) => Math.max(maximum, header.column),
    1,
  );
  for (const header of plan.headers) {
    if (dataFallbackStyle && !styleByColumn.has(header.column)) {
      styleByColumn.set(header.column, dataFallbackStyle);
    }
    if (headerFallbackStyle && !headerStyles.has(header.column)) {
      headerStyles.set(header.column, headerFallbackStyle);
    }
  }
  const headerValues = new Map<number, unknown>(
    plan.headers.map((header) => [header.column, header.label]),
  );
  const valuesByColumn = (index: number) => plan.rows[index] ?? new Map();

  let appendedRows = '';
  const bodyTransform = (body: string) => {
    const rows: Array<{ rowNumber: number; xml: string }> = [];
    let templateRow = templateRowXml;
    const bodyWithoutRows = body.replace(rowExpression, (rowXml) => {
      const rowNumber = rowNumberFromXml(rowXml);
      if (rowNumber === null) {
        rows.push({ rowNumber: Number.MAX_SAFE_INTEGER, xml: rowXml });
        return '';
      }
      if (rowNumber < dataStartRow) {
        rows.push({
          rowNumber,
          xml:
            rowNumber === plan.headerRow
              ? rewriteRow(
                  rowXml,
                  rowNumber,
                  headerValues,
                  headerStyles,
                  lastColumn,
                )
              : rowXml,
        });
        return '';
      }
      if (rowNumber > outputLastRow) return '';
      if (!templateRow) templateRow = rowXml;
      const index = rowNumber - dataStartRow;
      const originalRow = rowXml;
      rows.push({
        rowNumber,
        xml: rewriteRow(
          originalRow,
          rowNumber,
          valuesByColumn(index),
          styleByColumn,
          lastColumn,
        ),
      });
      return '';
    });

    if (plan.rows.length && templateRow) {
      const existingDataRows = rows.filter(
        (row) =>
          row.rowNumber >= dataStartRow && row.rowNumber <= outputLastRow,
      );
      for (
        let rowNumber = dataStartRow + existingDataRows.length;
        rowNumber <= outputLastRow;
        rowNumber += 1
      ) {
        const cloned = cloneRow(templateRow, rowNumber);
        rows.push({
          rowNumber,
          xml: rewriteRow(
            cloned,
            rowNumber,
            valuesByColumn(rowNumber - dataStartRow),
            styleByColumn,
            lastColumn,
          ),
        });
      }
    }
    rows.sort((left, right) => left.rowNumber - right.rowNumber);
    appendedRows = rows.map((row) => row.xml).join('');
    return `${appendedRows}${bodyWithoutRows}`;
  };

  const sheetDataExpression =
    /(<((?:[A-Za-z_][\w.-]*:)?sheetData)\b[^>]*>)([\s\S]*?)(<\/\2>)/;
  const rewritten = xml.replace(
    sheetDataExpression,
    (
      _match,
      opening: string,
      _tagName: string,
      body: string,
      closing: string,
    ) => `${opening}${bodyTransform(body)}${closing}`,
  );
  const lastRow = Math.max(plan.headerRow, outputLastRow);
  return updateWorksheetDimension(
    clearAutoFilterSelections(rewritten),
    lastRow,
    lastColumn,
  );
}

function renderSummaryRow(
  templateRow: string,
  rowNumber: number,
  values: Map<number, unknown>,
  maxColumn: number,
) {
  return rewriteRow(
    cloneRow(templateRow, rowNumber),
    rowNumber,
    values,
    readCellStyleByColumn(templateRow),
    maxColumn,
  );
}

function rewriteSummarySheet(
  xml: string,
  summary: SafetyInspectionSummaryOutput,
) {
  const rowExpression =
    /<((?:[A-Za-z_][\w.-]*:)?row)\b([^>]*?)(?:\/>|>([\s\S]*?)<\/\1>)/g;
  const rowsByNumber = new Map<number, string>();
  for (const match of xml.matchAll(rowExpression)) {
    const rowNumber = rowNumberFromXml(match[0]);
    if (rowNumber !== null) rowsByNumber.set(rowNumber, match[0]);
  }
  const modelHeaderTemplate = rowsByNumber.get(4);
  const modelRowTemplate = rowsByNumber.get(5);
  const totalRowTemplate = rowsByNumber.get(14) ?? modelRowTemplate;
  const periodHeaderTemplate = modelHeaderTemplate;
  const periodDataTemplate = rowsByNumber.get(18) ?? modelRowTemplate;
  if (
    !modelHeaderTemplate ||
    !modelRowTemplate ||
    !totalRowTemplate ||
    !periodHeaderTemplate ||
    !periodDataTemplate
  ) {
    throw new Error('The summary worksheet is missing styled report rows.');
  }

  const modelHeaderRow = 4;
  const firstModelRow = modelHeaderRow + 1;
  const totalRow = firstModelRow + summary.modelRows.length;
  const periodHeaderRow = totalRow + 3;
  const periodDataRow = periodHeaderRow + 1;
  const rewrittenRows = [...rowsByNumber.entries()]
    .filter(([rowNumber]) => rowNumber < modelHeaderRow)
    .map(([, rowXml]) => rowXml);
  rewrittenRows.push(
    renderSummaryRow(
      modelHeaderTemplate,
      modelHeaderRow,
      new Map(
        summary.modelHeaders.map((header) => [header.column, header.label]),
      ),
      11,
    ),
  );
  summary.modelRows.forEach((values, index) => {
    rewrittenRows.push(
      renderSummaryRow(modelRowTemplate, firstModelRow + index, values, 11),
    );
  });
  rewrittenRows.push(
    renderSummaryRow(totalRowTemplate, totalRow, summary.modelTotals, 11),
  );
  rewrittenRows.push(
    renderSummaryRow(
      periodHeaderTemplate,
      periodHeaderRow,
      new Map(
        summary.periodHeaders.map((header) => [header.column, header.label]),
      ),
      11,
    ),
  );
  rewrittenRows.push(
    renderSummaryRow(
      periodDataTemplate,
      periodDataRow,
      summary.periodValues,
      11,
    ),
  );
  rewrittenRows.sort(
    (left, right) =>
      (rowNumberFromXml(left) ?? 0) - (rowNumberFromXml(right) ?? 0),
  );

  const sheetDataExpression =
    /(<((?:[A-Za-z_][\w.-]*:)?sheetData)\b[^>]*>)([\s\S]*?)(<\/\2>)/;
  const rewritten = xml.replace(
    sheetDataExpression,
    (
      _match,
      opening: string,
      _tagName: string,
      _body: string,
      closing: string,
    ) => `${opening}${rewrittenRows.join('')}${closing}`,
  );
  const totalLabelMerge = rewritten.replace(
    /(<(?:[A-Za-z_][\w.-]*:)?mergeCell\b[^>]*\bref=")A14:C14("[^>]*\/?\s*>)/i,
    (_match, prefix: string, suffix: string) =>
      `${prefix}A${totalRow}:B${totalRow}${suffix}`,
  );
  return updateWorksheetDimension(totalLabelMerge, periodDataRow, 11);
}

function updateWorksheetDimension(
  xml: string,
  lastRow: number,
  lastColumn?: number,
) {
  return xml.replace(
    /(<(?:[A-Za-z_][\w.-]*:)?dimension\b[^>]*\bref=")([^"]*)("[^>]*\/?\s*>)/,
    (_match, prefix: string, reference: string, suffix: string) => {
      const range = /^([^:]+):([^:]+)$/i.exec(reference);
      if (!range) return `${prefix}${reference}${suffix}`;
      const end = /^\$?([A-Z]+)\$?(\d+)$/i.exec(range[2]);
      const startColumn = parseCellReference(range[1]) ?? 1;
      const nextColumn = Math.max(
        startColumn,
        lastColumn ??
          (end
            ? (parseCellReference(`${end[1]}1`) ?? startColumn)
            : startColumn),
      );
      const nextRow = Math.max(
        Number(/\d+$/.exec(range[1])?.[0] ?? 1),
        lastRow,
      );
      return `${prefix}${range[1]}:${cellColumnName(nextColumn)}${nextRow}${suffix}`;
    },
  );
}

function maxNumericPart(archive: JSZip, pattern: RegExp) {
  return Object.keys(archive.files).reduce((maximum, path) => {
    const match = pattern.exec(path);
    return match ? Math.max(maximum, Number(match[1])) : maximum;
  }, 0);
}

function appendXmlChild(xml: string, parentName: string, child: string) {
  const expression = new RegExp(
    `(<(?:[A-Za-z_][\\w.-]*:)?${escapeRegExp(parentName)}\\b[^>]*>)([\\s\\S]*?)(</(?:[A-Za-z_][\\w.-]*:)?${escapeRegExp(parentName)}>)`,
  );
  return xml.replace(
    expression,
    (_match, opening: string, body: string, closing: string) =>
      `${opening}${body}${child}${closing}`,
  );
}

function updateContentTypes(
  xml: string,
  overrides: Array<{ partName: string; contentType: string }>,
) {
  let nextXml = xml;
  for (const override of overrides) {
    const escapedPartName = escapeRegExp(override.partName);
    if (
      new RegExp(
        `<Override\\b(?=[^>]*\\bPartName="${escapedPartName}")[^>]*/>`,
      ).test(nextXml)
    ) {
      continue;
    }
    nextXml = appendXmlChild(
      nextXml,
      'Types',
      `<Override PartName="${encodeXml(override.partName)}" ContentType="${encodeXml(override.contentType)}"/>`,
    );
  }
  return nextXml;
}

async function cloneWorksheetForModel(
  archive: JSZip,
  sourcePart: WorkbookSheetPart,
  sheetName: string,
  workbookXml: string,
  workbookRelationshipsXml: string,
): Promise<{
  part: WorkbookSheetPart;
  workbookXml: string;
  workbookRelationshipsXml: string;
}> {
  const sourceFile = archive.file(sourcePart.path);
  if (!sourceFile)
    throw new Error(`The worksheet file '${sourcePart.path}' was not found.`);
  const sheetIndex = maxNumericPart(
    archive,
    /^xl\/worksheets\/sheet(\d+)\.xml$/,
  );
  const sheetPath = `xl/worksheets/sheet${sheetIndex + 1}.xml`;
  const sheetFileName = sheetPath.split('/').pop()!;
  const sourceFileName = sourcePart.path.split('/').pop();
  if (!sourceFileName)
    throw new Error(`Invalid worksheet path '${sourcePart.path}'.`);
  const sourceRelationshipsPath = `xl/worksheets/_rels/${sourceFileName}.rels`;
  const sourceRelationshipsFile = archive.file(sourceRelationshipsPath);
  const sourceRelationshipsXml = sourceRelationshipsFile
    ? await sourceRelationshipsFile.async('string')
    : '';
  const tableRelationship = xmlElements(
    sourceRelationshipsXml,
    'Relationship',
  ).find((match) => (getAttribute(match[2], 'Type') ?? '').endsWith('/table'));

  let worksheetXml = await sourceFile.async('string');
  // A cloned template sheet gets its own table. Remove old drawing/comment
  // anchors so the clone cannot point at another sheet's annotations.
  worksheetXml = worksheetXml
    .replace(
      /<(?:[A-Za-z_][\w.-]*:)?(?:legacyDrawing|legacyDrawingHF|drawing)\b[^>]*(?:\/>|>[\s\S]*?<\/(?:[A-Za-z_][\w.-]*:)?(?:legacyDrawing|legacyDrawingHF|drawing)>)/g,
      '',
    )
    .replace(
      /<(?:[A-Za-z_][\w.-]*:)?extLst\b[^>]*>(?:(?!<\/(?:[A-Za-z_][\w.-]*:)?extLst>)[\s\S])*?(?:threadedComment|comment)[\s\S]*?<\/(?:[A-Za-z_][\w.-]*:)?extLst>/g,
      '',
    );

  const tableOverrides: Array<{ partName: string; contentType: string }> = [];
  let relationshipsXml = '';
  if (tableRelationship) {
    const tableTarget = getAttribute(tableRelationship[2], 'Target');
    if (!tableTarget)
      throw new Error(`The source table relationship is missing a target.`);
    const sourceTablePath = resolveZipTarget(sourcePart.path, tableTarget);
    const sourceTableFile = archive.file(sourceTablePath);
    if (!sourceTableFile)
      throw new Error(`The source table '${sourceTablePath}' was not found.`);
    const tableIndex =
      maxNumericPart(archive, /^xl\/tables\/table(\d+)\.xml$/) + 1;
    const tablePath = `xl/tables/table${tableIndex}.xml`;
    const tableXml = await sourceTableFile.async('string');
    const nextTableXml = tableXml.replace(
      /<((?:[A-Za-z_][\w.-]*:)?table)\b([^>]*)>/,
      (_match, tagName: string, attributes: string) => {
        const tableName = `SafetyInspectionModel${tableIndex}`;
        const nextAttributes = setAttribute(
          setAttribute(
            setAttribute(attributes, 'id', String(tableIndex)),
            'name',
            tableName,
          ),
          'displayName',
          tableName,
        );
        return `<${tagName}${nextAttributes}>`;
      },
    );
    archive.file(tablePath, nextTableXml);
    relationshipsXml = `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="${encodeXml(getAttribute(tableRelationship[2], 'Id') ?? 'rId1')}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/table" Target="../tables/table${tableIndex}.xml"/></Relationships>`;
    tableOverrides.push({
      partName: `/${tablePath}`,
      contentType:
        'application/vnd.openxmlformats-officedocument.spreadsheetml.table+xml',
    });
  }
  archive.file(sheetPath, worksheetXml);
  if (relationshipsXml) {
    archive.file(`xl/worksheets/_rels/${sheetFileName}.rels`, relationshipsXml);
  }

  const relationshipIdMatches = [
    ...workbookRelationshipsXml.matchAll(/\bId="rId(\d+)"/g),
  ];
  const relationshipId = `rId${relationshipIdMatches.reduce((maximum, match) => Math.max(maximum, Number(match[1])), 0) + 1}`;
  const sheetIdMatches = [
    ...workbookXml.matchAll(/<sheet\b[^>]*\bsheetId="(\d+)"/g),
  ];
  const sheetId =
    sheetIdMatches.reduce(
      (maximum, match) => Math.max(maximum, Number(match[1])),
      0,
    ) + 1;
  workbookRelationshipsXml = appendXmlChild(
    workbookRelationshipsXml,
    'Relationships',
    `<Relationship Id="${relationshipId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/${sheetFileName}"/>`,
  );
  workbookXml = appendXmlChild(
    workbookXml,
    'sheets',
    `<sheet name="${encodeXml(sheetName)}" sheetId="${sheetId}" r:id="${relationshipId}"/>`,
  );

  const contentTypesFile = archive.file('[Content_Types].xml');
  if (contentTypesFile) {
    const contentTypesXml = await contentTypesFile.async('string');
    archive.file(
      '[Content_Types].xml',
      updateContentTypes(contentTypesXml, [
        {
          partName: `/${sheetPath}`,
          contentType:
            'application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml',
        },
        ...tableOverrides,
      ]),
    );
  }

  return {
    part: { name: sheetName, path: sheetPath },
    workbookXml,
    workbookRelationshipsXml,
  };
}

async function hideUnusedTemplateSheets(
  archive: JSZip,
  dataSheetNames: string[],
  outputSheetNames: string[],
) {
  const workbookFile = archive.file('xl/workbook.xml');
  if (!workbookFile) return;
  const visibleNames = new Set(
    outputSheetNames.map((name) => name.toLocaleLowerCase('vi')),
  );
  const dataNames = new Set(
    dataSheetNames.map((name) => name.toLocaleLowerCase('vi')),
  );
  const workbookXml = await workbookFile.async('string');
  const updated = workbookXml.replace(
    /<((?:[A-Za-z_][\w.-]*:)?sheet)\b([^>]*?)(\/>|>)/g,
    (tag, tagName: string, attributes: string, ending: string) => {
      const sheetName = getAttribute(attributes, 'name')?.toLocaleLowerCase(
        'vi',
      );
      if (!sheetName || !dataNames.has(sheetName)) return tag;
      const nextAttributes = visibleNames.has(sheetName)
        ? removeAttribute(attributes, 'state')
        : setAttribute(attributes, 'state', 'hidden');
      return `<${tagName}${nextAttributes}${ending}`;
    },
  );
  archive.file('xl/workbook.xml', updated);
}

async function ensureHiddenTemplateTableHeaders(
  archive: JSZip,
  sheetParts: WorkbookSheetPart[],
) {
  for (const part of sheetParts) {
    const fileName = part.path.split('/').pop();
    if (!fileName) continue;
    const relationshipsFile = archive.file(
      `xl/worksheets/_rels/${fileName}.rels`,
    );
    if (!relationshipsFile) continue;
    const relationshipsXml = await relationshipsFile.async('string');
    const tableRelationship = xmlElements(
      relationshipsXml,
      'Relationship',
    ).find((match) =>
      (getAttribute(match[2], 'Type') ?? '').endsWith('/table'),
    );
    const tableTarget = tableRelationship
      ? getAttribute(tableRelationship[2], 'Target')
      : undefined;
    if (!tableTarget) continue;

    const tableFile = archive.file(resolveZipTarget(part.path, tableTarget));
    if (!tableFile) continue;
    const tableXml = await tableFile.async('string');
    const tableReference =
      /<(?:[A-Za-z_][\w.-]*:)?table\b[^>]*\bref="([^\"]+)"/.exec(tableXml)?.[1];
    const headerReference = tableReference
      ? /^\$?([A-Z]+)\$?(\d+):/i.exec(tableReference)
      : null;
    const firstColumn = xmlElements(tableXml, 'tableColumn')[0];
    const headerName = firstColumn
      ? getAttribute(firstColumn[2], 'name')
      : undefined;
    if (!headerReference || !headerName) continue;

    const cellReference = `${headerReference[1]}${headerReference[2]}`;
    const sheetFile = archive.file(part.path);
    if (!sheetFile) continue;
    const worksheetXml = await sheetFile.async('string');
    let changed = false;
    const nextWorksheetXml = worksheetXml.replace(
      /<((?:[A-Za-z_][\w.-]*:)?c)\b([^>]*?)(?:\/>|>([\s\S]*?)<\/\1>)/g,
      (cellXml, _tagName: string, attributes: string, _inner?: string) => {
        if (getAttribute(attributes, 'r') !== cellReference) return cellXml;

        const nextCellXml = insertCellPayload(
          clearCellPayload(cellXml),
          `<is><t>${encodeXml(headerName)}</t></is>`,
          'inlineStr',
        );
        changed = nextCellXml !== cellXml;
        return nextCellXml;
      },
    );
    if (changed) archive.file(part.path, nextWorksheetXml);
  }
}

async function removeSummaryCharts(
  archive: JSZip,
  summaryPart: WorkbookSheetPart,
) {
  const fileName = summaryPart.path.split('/').pop();
  if (!fileName) return;
  const relationshipsPath = `xl/worksheets/_rels/${fileName}.rels`;
  const relationshipsFile = archive.file(relationshipsPath);
  if (!relationshipsFile) return;
  const relationshipsXml = await relationshipsFile.async('string');
  const drawingRelationship = xmlElements(
    relationshipsXml,
    'Relationship',
  ).find((match) =>
    (getAttribute(match[2], 'Type') ?? '').endsWith('/drawing'),
  );
  const drawingTarget = drawingRelationship
    ? getAttribute(drawingRelationship[2], 'Target')
    : undefined;
  if (!drawingRelationship || !drawingTarget) return;
  const drawingPath = resolveZipTarget(summaryPart.path, drawingTarget);
  const drawingFile = archive.file(drawingPath);
  if (!drawingFile) return;
  const drawingRelationshipsPath = `${drawingPath.slice(0, drawingPath.lastIndexOf('/') + 1)}_rels/${drawingPath.split('/').pop()}.rels`;
  const drawingRelationshipsFile = archive.file(drawingRelationshipsPath);
  const drawingRelationshipsXml = drawingRelationshipsFile
    ? await drawingRelationshipsFile.async('string')
    : '';
  const chartRelationshipIds = new Set(
    xmlElements(drawingRelationshipsXml, 'Relationship')
      .filter((match) =>
        (getAttribute(match[2], 'Type') ?? '').endsWith('/chart'),
      )
      .map((match) => getAttribute(match[2], 'Id'))
      .filter((id): id is string => Boolean(id)),
  );
  const drawingXml = await drawingFile.async('string');
  const chartPaths = xmlElements(drawingRelationshipsXml, 'Relationship')
    .filter((match) =>
      (getAttribute(match[2], 'Type') ?? '').endsWith('/chart'),
    )
    .map((match) => getAttribute(match[2], 'Target'))
    .filter((target): target is string => Boolean(target))
    .map((target) => resolveZipTarget(drawingPath, target));
  const anchorExpression =
    /<((?:[A-Za-z_][\w.-]*:)?(?:oneCellAnchor|twoCellAnchor|absoluteAnchor))\b([^>]*?)>([\s\S]*?)<\/\1>/g;
  const remainingDrawingXml = drawingXml.replace(
    anchorExpression,
    (anchor, _tagName: string, _attributes: string, body: string) => {
      const relationIds = [
        ...body.matchAll(
          /<(?:[A-Za-z_][\w.-]*:)?(?:chart|graphicFrame)\b[^>]*\br:id="([^"]+)"/g,
        ),
      ].map((match) => decodeXml(match[1]));
      return relationIds.some((id) => chartRelationshipIds.has(id))
        ? ''
        : anchor;
    },
  );
  for (const chartPath of chartPaths) {
    archive.remove(chartPath);
    archive.remove(
      `${chartPath.slice(0, chartPath.lastIndexOf('/') + 1)}_rels/${chartPath.split('/').pop()}.rels`,
    );
    const encodedPartName = escapeRegExp(`/${chartPath}`);
    const contentTypesFile = archive.file('[Content_Types].xml');
    if (contentTypesFile) {
      const contentTypesXml = await contentTypesFile.async('string');
      archive.file(
        '[Content_Types].xml',
        contentTypesXml.replace(
          new RegExp(
            `<Override\\b(?=[^>]*\\bPartName="${encodedPartName}")[^>]*/>`,
            'g',
          ),
          '',
        ),
      );
    }
  }
  const nextDrawingRelationshipsXml = drawingRelationshipsXml.replace(
    /<Relationship\b(?=[^>]*\bType="[^"]*\/chart")[^>]*\/>/g,
    '',
  );
  const chartAuxiliaryParts = Object.keys(archive.files).filter((path) =>
    /^xl\/charts\/(?:style|colors)\d+\.xml$/.test(path),
  );
  const referencedChartAuxiliaryParts = new Set<string>();
  for (const path of Object.keys(archive.files).filter((candidate) =>
    /^xl\/charts\/_rels\/chart\d+\.xml\.rels$/.test(candidate),
  )) {
    const relationshipFile = archive.file(path);
    if (!relationshipFile) continue;
    const chartPath = path
      .replace('xl/charts/_rels/', 'xl/charts/')
      .replace(/\.rels$/, '');
    const relationshipXml = await relationshipFile.async('string');
    for (const relationship of xmlElements(relationshipXml, 'Relationship')) {
      const target = getAttribute(relationship[2], 'Target');
      if (target) {
        referencedChartAuxiliaryParts.add(resolveZipTarget(chartPath, target));
      }
    }
  }
  for (const path of chartAuxiliaryParts) {
    if (referencedChartAuxiliaryParts.has(path)) continue;
    archive.remove(path);
    const contentTypesFile = archive.file('[Content_Types].xml');
    if (!contentTypesFile) continue;
    const contentTypesXml = await contentTypesFile.async('string');
    archive.file(
      '[Content_Types].xml',
      contentTypesXml.replace(
        new RegExp(
          `<Override\\b(?=[^>]*\\bPartName="${escapeRegExp(`/${path}`)}")[^>]*/>`,
          'g',
        ),
        '',
      ),
    );
  }
  const nextRelationshipAnchorCount =
    xmlElements(remainingDrawingXml, 'oneCellAnchor').length +
    xmlElements(remainingDrawingXml, 'twoCellAnchor').length +
    xmlElements(remainingDrawingXml, 'absoluteAnchor').length;
  const sheetFile = archive.file(summaryPart.path);
  if (nextRelationshipAnchorCount === 0) {
    archive.file(
      summaryPart.path,
      (await sheetFile?.async('string'))?.replace(
        /<(?:[A-Za-z_][\w.-]*:)?drawing\b[^>]*\br:id="[^"]+"[^>]*(?:\/>|>\s*<\/(?:[A-Za-z_][\w.-]*:)?drawing>)/,
        '',
      ) ?? '',
    );
    archive.remove(drawingPath);
    archive.remove(drawingRelationshipsPath);
    const contentTypesFile = archive.file('[Content_Types].xml');
    if (contentTypesFile) {
      const contentTypesXml = await contentTypesFile.async('string');
      archive.file(
        '[Content_Types].xml',
        contentTypesXml.replace(
          new RegExp(
            `<Override\\b(?=[^>]*\\bPartName="${escapeRegExp(`/${drawingPath}`)}")[^>]*/>`,
            'g',
          ),
          '',
        ),
      );
    }
    archive.file(
      relationshipsPath,
      relationshipsXml.replace(
        new RegExp(
          `<Relationship\\b(?=[^>]*\\bId="${escapeRegExp(getAttribute(drawingRelationship[2], 'Id') ?? '')}")[^>]*/>`,
          'g',
        ),
        '',
      ),
    );
  } else {
    archive.file(drawingPath, remainingDrawingXml);
    archive.file(drawingRelationshipsPath, nextDrawingRelationshipsXml);
  }
}

function clearAutoFilterSelections(xml: string) {
  return xml.replace(
    /(<(?:[A-Za-z_][\w.-]*:)?autoFilter\b[^>]*>)([\s\S]*?)(<\/(?:[A-Za-z_][\w.-]*:)?autoFilter>)/g,
    (_match, opening: string, body: string, closing: string) =>
      `${opening}${body
        .replace(/<(?:[A-Za-z_][\w.-]*:)?filterColumn\b[^>]*\/>/g, '')
        .replace(
          /<(?:[A-Za-z_][\w.-]*:)?(?:filterColumn|sortState)\b[^>]*>[\s\S]*?<\/(?:[A-Za-z_][\w.-]*:)?(?:filterColumn|sortState)>/g,
          '',
        )}${closing}`,
  );
}

function clearFormulaCaches(xml: string) {
  return xml.replace(
    /<((?:[A-Za-z_][\w.-]*:)?c)\b([^>]*?)(?:\/>|>([\s\S]*?)<\/\1>)/g,
    (
      cellXml,
      tagName: string,
      attributes: string,
      inner: string | undefined,
    ) => {
      if (!inner || !/<(?:[A-Za-z_][\w.-]*:)?f\b/.test(inner)) return cellXml;
      let nextInner = inner.replace(/<(?:[A-Za-z_][\w.-]*:)?v\b[^>]*\/>/g, '');
      nextInner = nextInner.replace(
        /<(?:[A-Za-z_][\w.-]*:)?v\b[^>]*>[\s\S]*?<\/(?:[A-Za-z_][\w.-]*:)?v>/g,
        '',
      );
      const nextAttributes = removeAttribute(attributes, 't');
      return `<${tagName}${nextAttributes}>${nextInner}</${tagName}>`;
    },
  );
}

function remapSharedStringReferences(
  xml: string,
  indexMap: Map<number, number>,
  count: { value: number },
) {
  return xml.replace(
    /<((?:[A-Za-z_][\w.-]*:)?c)\b([^>]*?)(?:\/>|>([\s\S]*?)<\/\1>)/g,
    (
      cellXml,
      tagName: string,
      attributes: string,
      inner: string | undefined,
    ) => {
      if (getAttribute(attributes, 't') !== 's' || !inner) return cellXml;
      const valueMatch =
        /<(?:[A-Za-z_][\w.-]*:)?v\b[^>]*>(\d+)<\/(?:[A-Za-z_][\w.-]*:)?v>/.exec(
          inner,
        );
      if (!valueMatch) return cellXml;
      const nextIndex = indexMap.get(Number(valueMatch[1]));
      if (nextIndex === undefined) return clearCellPayload(cellXml);
      count.value += 1;
      const nextInner = inner.replace(valueMatch[0], `<v>${nextIndex}</v>`);
      return `<${tagName}${attributes}>${nextInner}</${tagName}>`;
    },
  );
}

function updateSharedStringsXml(xml: string, entries: string[], count: number) {
  return xml.replace(
    /<((?:[A-Za-z_][\w.-]*:)?sst)\b([^>]*)>([\s\S]*?)<\/\1>/,
    (_match, tagName: string, attributes: string, inner: string) => {
      const extensionXml = xmlElements(inner, 'extLst')
        .map((match) => match[0])
        .join('');
      const nextAttributes = setAttribute(
        setAttribute(attributes, 'count', String(count)),
        'uniqueCount',
        String(entries.length),
      );
      return `<${tagName}${nextAttributes}>${entries.join('')}${extensionXml}</${tagName}>`;
    },
  );
}

async function compactSharedStrings(
  archive: JSZip,
  sheetParts: WorkbookSheetPart[],
) {
  const sharedStringsFile = archive.file('xl/sharedStrings.xml');
  if (!sharedStringsFile) return;
  const sharedStringsXml = await sharedStringsFile.async('string');
  const sourceEntries = xmlElements(sharedStringsXml, 'si').map(
    (match) => match[0],
  );
  const referenced = new Set<number>();
  for (const part of sheetParts) {
    const worksheetFile = archive.file(part.path);
    if (!worksheetFile) continue;
    const xml = await worksheetFile.async('string');
    const expression = /<((?:[A-Za-z_][\w.-]*:)?c)\b([^>]*?)>([\s\S]*?)<\/\1>/g;
    for (const match of xml.matchAll(expression)) {
      if (getAttribute(match[2], 't') !== 's') continue;
      const valueMatch =
        /<(?:[A-Za-z_][\w.-]*:)?v\b[^>]*>(\d+)<\/(?:[A-Za-z_][\w.-]*:)?v>/.exec(
          match[3],
        );
      if (valueMatch) referenced.add(Number(valueMatch[1]));
    }
  }

  const indexMap = new Map<number, number>();
  const retainedEntries: string[] = [];
  sourceEntries.forEach((entry, index) => {
    if (!referenced.has(index)) return;
    indexMap.set(index, retainedEntries.length);
    retainedEntries.push(entry);
  });

  const occurrenceCount = { value: 0 };
  for (const part of sheetParts) {
    const worksheetFile = archive.file(part.path);
    if (!worksheetFile) continue;
    const xml = await worksheetFile.async('string');
    archive.file(
      part.path,
      remapSharedStringReferences(xml, indexMap, occurrenceCount),
    );
  }
  archive.file(
    'xl/sharedStrings.xml',
    updateSharedStringsXml(
      sharedStringsXml,
      retainedEntries,
      occurrenceCount.value,
    ),
  );
}

function markPivotCacheForRefresh(xml: string) {
  return xml.replace(
    /<((?:[A-Za-z_][\w.-]*:)?pivotCacheDefinition)\b([^>]*)>/,
    (_opening, tagName: string, attributes: string) => {
      const nextAttributes = setAttribute(attributes, 'refreshOnLoad', '1');
      return `<${tagName}${nextAttributes}>`;
    },
  );
}

async function markPivotCachesForRefresh(archive: JSZip) {
  await Promise.all(
    Object.keys(archive.files).map(async (path) => {
      const file = archive.file(path);
      if (!file || file.dir) return;
      if (/^xl\/pivotCache\/pivotCacheDefinition\d+\.xml$/.test(path)) {
        archive.file(
          path,
          markPivotCacheForRefresh(await file.async('string')),
        );
      }
    }),
  );
}

async function clearCalculationChain(
  archive: JSZip,
  workbookRelationshipsPath: string,
) {
  archive.remove('xl/calcChain.xml');
  const rels = archive.file(workbookRelationshipsPath);
  if (rels) {
    const relsXml = await rels.async('string');
    archive.file(
      workbookRelationshipsPath,
      relsXml.replace(
        /<Relationship\b(?=[^>]*\bType="[^"]*\/calcChain")[^>]*\/>/g,
        '',
      ),
    );
  }
  const contentTypes = archive.file('[Content_Types].xml');
  if (contentTypes) {
    const contentTypesXml = await contentTypes.async('string');
    archive.file(
      '[Content_Types].xml',
      contentTypesXml.replace(
        /<Override\b(?=[^>]*\bPartName="\/xl\/calcChain\.xml")[^>]*\/>/g,
        '',
      ),
    );
  }
}

async function enableWorkbookRecalculation(archive: JSZip) {
  const workbookFile = archive.file('xl/workbook.xml');
  if (!workbookFile) return;
  const workbookXml = await workbookFile.async('string');
  const updatedXml = workbookXml.replace(
    /<((?:[A-Za-z_][\w.-]*:)?calcPr)\b([^>]*?)(?:\/>|>([\s\S]*?)<\/\1>)/,
    (_match, tagName: string, attributes: string) => {
      const nextAttributes = setAttribute(
        setAttribute(
          setAttribute(attributes, 'calcMode', 'auto'),
          'fullCalcOnLoad',
          '1',
        ),
        'forceFullCalc',
        '1',
      );
      return `<${tagName}${nextAttributes}/>`;
    },
  );
  archive.file('xl/workbook.xml', updatedXml);
}

async function updateRelatedTables(
  archive: JSZip,
  worksheetPart: WorkbookSheetPart,
  headerRow: number,
  dataStartRow: number,
  lastDataRow: number,
  headers: SafetyInspectionSheetOutput['headers'],
) {
  const fileName = worksheetPart.path.split('/').pop();
  if (!fileName) return;
  const relationshipsPath = `xl/worksheets/_rels/${fileName}.rels`;
  const relationshipsFile = archive.file(relationshipsPath);
  if (!relationshipsFile) return;
  const relationshipsXml = await relationshipsFile.async('string');
  const tableTargets = xmlElements(relationshipsXml, 'Relationship')
    .map((match) => getAttribute(match[2], 'Target'))
    .filter((target): target is string => Boolean(target));
  for (const target of tableTargets) {
    const tablePath = resolveZipTarget(worksheetPart.path, target);
    if (!tablePath.includes('/tables/')) continue;
    const tableFile = archive.file(tablePath);
    if (!tableFile) continue;
    const tableXml = await tableFile.async('string');
    const endRow = Math.max(headerRow + 1, dataStartRow, lastDataRow);
    const lastColumn = headers.reduce(
      (maximum, header) => Math.max(maximum, header.column),
      1,
    );
    const headerByColumn = new Map(
      headers.map((header) => [header.column, header.label]),
    );
    const resized = clearAutoFilterSelections(tableXml).replace(
      /<(?:[A-Za-z_][\w.-]*:)?(?:table|autoFilter)\b[^>]*\bref="([^"]+)"/g,
      (opening, reference: string) => {
        const match = /^\$?([A-Z]+)\$?(\d+):\$?([A-Z]+)\$?(\d+)$/i.exec(
          reference,
        );
        if (!match) return opening;
        const startColumn = parseCellReference(`${match[1]}1`) ?? 1;
        const nextLastColumn = Math.max(startColumn, lastColumn);
        const nextReference = `${cellColumnName(startColumn)}${match[2]}:${cellColumnName(nextLastColumn)}${endRow}`;
        return opening.replace(`ref="${reference}"`, `ref="${nextReference}"`);
      },
    );
    const updatedColumns = updateTableColumnNames(
      resized,
      headerByColumn,
      lastColumn,
    );
    archive.file(tablePath, updatedColumns);
  }
}

function updateTableColumnNames(
  tableXml: string,
  headerByColumn: Map<number, string>,
  requestedLastColumn: number,
) {
  const tableReference =
    /<(?:[A-Za-z_][\w.-]*:)?table\b[^>]*\bref="([^\"]+)"/.exec(tableXml)?.[1];
  const range = tableReference
    ? /^\$?([A-Z]+)\$?(\d+):\$?([A-Z]+)\$?(\d+)$/i.exec(tableReference)
    : null;
  if (!range) return tableXml;
  const firstColumn = parseCellReference(`${range[1]}1`) ?? 1;
  const lastColumn = Math.max(
    requestedLastColumn,
    parseCellReference(`${range[3]}1`) ?? firstColumn,
  );

  return tableXml.replace(
    /<((?:[A-Za-z_][\w.-]*:)?tableColumns)\b([^>]*)>([\s\S]*?)<\/\1>/,
    (_match, tagName: string, attributes: string, inner: string) => {
      const existingColumns = xmlElements(inner, 'tableColumn').map(
        (column) => column[0],
      );
      const nextColumns: string[] = [];
      const count = lastColumn - firstColumn + 1;
      for (let index = 0; index < count; index += 1) {
        const columnNumber = firstColumn + index;
        const current = existingColumns[index];
        const opening = current
          ? /^<((?:[A-Za-z_][\w.-]*:)?tableColumn)\b([^>]*?)(\/?)>/.exec(
              current,
            )
          : null;
        const columnTag = opening?.[1] ?? 'tableColumn';
        let columnAttributes = opening?.[2] ?? '';
        const currentName = getAttribute(columnAttributes, 'name');
        const columnName =
          headerByColumn.get(columnNumber) ??
          currentName ??
          `Column${index + 1}`;
        columnAttributes = setAttribute(
          setAttribute(columnAttributes, 'id', String(index + 1)),
          'name',
          columnName,
        );
        columnAttributes = columnAttributes.replace(
          /\s+(?:totalsRowFunction|totalsRowLabel)="[^"]*"/g,
          '',
        );

        if (!opening || opening[3] === '/') {
          nextColumns.push(`<${columnTag}${columnAttributes}/>`);
          continue;
        }
        const closingTag = `</${columnTag}>`;
        const closingIndex = current.lastIndexOf(closingTag);
        const body =
          closingIndex >= opening[0].length
            ? current.slice(opening[0].length, closingIndex)
            : '';
        const outputBody = body.replace(
          /<(?:[A-Za-z_][\w.-]*:)?(?:calculatedColumnFormula|totalsRowFormula)\b[^>]*(?:\/>|>[\s\S]*?<\/(?:[A-Za-z_][\w.-]*:)?(?:calculatedColumnFormula|totalsRowFormula)>)/g,
          '',
        );
        nextColumns.push(
          `<${columnTag}${columnAttributes}>${outputBody}${closingTag}`,
        );
      }
      return `<${tagName}${setAttribute(attributes, 'count', String(count))}>${nextColumns.join('')}</${tagName}>`;
    },
  );
}

function clearDataRowComments(
  xml: string,
  elementName: string,
  dataStartRow: number,
) {
  const expression = new RegExp(
    `<((?:[A-Za-z_][\\w.-]*:)?${escapeRegExp(elementName)})\\b([^>]*?)(?:\\/>|>([\\s\\S]*?)<\\/\\1>)`,
    'g',
  );
  return xml.replace(
    expression,
    (elementXml, _tagName: string, attributes: string) => {
      const reference = getAttribute(attributes, 'ref');
      const rowNumber = Number(
        /\$?[A-Z]+\$?(\d+)$/i.exec(reference ?? '')?.[1],
      );
      return rowNumber >= dataStartRow ? '' : elementXml;
    },
  );
}

function clearDataRowVmlNotes(xml: string, dataStartRow: number) {
  return xml.replace(
    /<((?:[A-Za-z_][\w.-]*:)?shape)\b([^>]*?)>([\s\S]*?)<\/\1>/g,
    (shapeXml, _shapeTag: string, _attributes: string, body: string) => {
      const clientData =
        /<(?:[A-Za-z_][\w.-]*:)?ClientData\b([^>]*)>([\s\S]*?)<\/(?:[A-Za-z_][\w.-]*:)?ClientData>/.exec(
          body,
        );
      if (!clientData || getAttribute(clientData[1], 'ObjectType') !== 'Note') {
        return shapeXml;
      }
      const row = Number(
        /<(?:[A-Za-z_][\w.-]*:)?Row>(\d+)<\/(?:[A-Za-z_][\w.-]*:)?Row>/.exec(
          clientData[2],
        )?.[1],
      );
      return Number.isInteger(row) && row + 1 >= dataStartRow ? '' : shapeXml;
    },
  );
}

async function clearWorksheetComments(
  archive: JSZip,
  worksheetPart: WorkbookSheetPart,
  dataStartRow: number,
) {
  const fileName = worksheetPart.path.split('/').pop();
  if (!fileName) return;
  const relationshipsPath = `xl/worksheets/_rels/${fileName}.rels`;
  const relationshipsFile = archive.file(relationshipsPath);
  if (!relationshipsFile) return;
  const relationshipsXml = await relationshipsFile.async('string');
  for (const match of xmlElements(relationshipsXml, 'Relationship')) {
    const type = getAttribute(match[2], 'Type') ?? '';
    const target = getAttribute(match[2], 'Target');
    if (!target) continue;
    const targetPath = resolveZipTarget(worksheetPart.path, target);
    const targetFile = archive.file(targetPath);
    if (!targetFile) continue;
    const xml = await targetFile.async('string');
    if (type.endsWith('/comments')) {
      archive.file(
        targetPath,
        clearDataRowComments(xml, 'comment', dataStartRow),
      );
    } else if (type.endsWith('/threadedComment')) {
      archive.file(
        targetPath,
        clearDataRowComments(xml, 'threadedComment', dataStartRow),
      );
    } else if (type.endsWith('/vmlDrawing')) {
      archive.file(targetPath, clearDataRowVmlNotes(xml, dataStartRow));
    }
  }
}

function clearSummaryFormulaCaches(xml: string) {
  return clearFormulaCaches(xml);
}

/** Keep the source OOXML package and patch only its report cells; ExcelJS round trips drop native parts in this template. */
export async function writeSafetyInspectionReportWorkbook(
  sourceBlob: Blob,
  summarySheetName: string,
  outputSheets: SafetyInspectionSheetOutput[],
  summaryOutput: SafetyInspectionSummaryOutput,
  dataSheetNames: string[],
) {
  const archive = await JSZip.loadAsync(await sourceBlob.arrayBuffer());
  const workbookFile = archive.file('xl/workbook.xml');
  const workbookRelationshipsPath = 'xl/_rels/workbook.xml.rels';
  const workbookRelationshipsFile = archive.file(workbookRelationshipsPath);
  if (!workbookFile || !workbookRelationshipsFile) {
    throw new Error(
      'The selected workbook does not contain a valid OOXML structure.',
    );
  }

  let [workbookXml, relationshipsXml] = await Promise.all([
    workbookFile.async('string'),
    workbookRelationshipsFile.async('string'),
  ]);
  let sheetParts = readWorkbookSheets(workbookXml, relationshipsXml);
  const sheetPartByName = new Map(
    sheetParts.map((part) => [part.name.toLocaleLowerCase('vi'), part]),
  );
  const summaryPart = sheetPartByName.get(
    summarySheetName.toLocaleLowerCase('vi'),
  );
  if (!summaryPart) {
    throw new Error(
      `The summary worksheet '${summarySheetName}' was not found.`,
    );
  }

  for (const plan of outputSheets) {
    let part = sheetPartByName.get(plan.sheetName.toLocaleLowerCase('vi'));
    if (!part && plan.sourceSheetName) {
      const sourcePart = sheetPartByName.get(
        plan.sourceSheetName.toLocaleLowerCase('vi'),
      );
      if (!sourcePart) {
        throw new Error(
          `The template worksheet '${plan.sourceSheetName}' was not found.`,
        );
      }
      const cloned = await cloneWorksheetForModel(
        archive,
        sourcePart,
        plan.sheetName,
        workbookXml,
        relationshipsXml,
      );
      part = cloned.part;
      workbookXml = cloned.workbookXml;
      relationshipsXml = cloned.workbookRelationshipsXml;
      sheetParts = [...sheetParts, part];
      sheetPartByName.set(part.name.toLocaleLowerCase('vi'), part);
    }
    if (!part)
      throw new Error(`The worksheet '${plan.sheetName}' was not found.`);
    const file = archive.file(part.path);
    if (!file)
      throw new Error(`The worksheet file '${part.path}' was not found.`);
    let xml = await file.async('string');
    xml = rewriteDataSheet(xml, plan);
    archive.file(part.path, xml);
    await Promise.all([
      updateRelatedTables(
        archive,
        part,
        plan.headerRow,
        plan.dataStartRow,
        plan.dataStartRow + plan.rows.length - 1,
        plan.headers,
      ),
      clearWorksheetComments(archive, part, plan.dataStartRow),
    ]);
  }

  archive.file('xl/workbook.xml', workbookXml);
  archive.file(workbookRelationshipsPath, relationshipsXml);
  await hideUnusedTemplateSheets(
    archive,
    dataSheetNames,
    outputSheets.map((plan) => plan.sheetName),
  );
  await removeSummaryCharts(archive, summaryPart);

  const summaryFile = archive.file(summaryPart.path);
  if (summaryFile) {
    archive.file(
      summaryPart.path,
      clearSummaryFormulaCaches(
        rewriteSummarySheet(await summaryFile.async('string'), summaryOutput),
      ),
    );
  }

  await compactSharedStrings(archive, sheetParts);
  // Keep table headers after shared-string compaction. The hidden template
  // sheets still reference their original header strings and otherwise Excel
  // can see those first table cells as blank.
  await ensureHiddenTemplateTableHeaders(archive, sheetParts);
  // Pivot fields and slicers store indexes into cache values. Keep the original
  // cache and chart XML, then let Excel refresh pivot tables when opening.
  await markPivotCachesForRefresh(archive);
  await Promise.all([
    enableWorkbookRecalculation(archive),
    clearCalculationChain(archive, workbookRelationshipsPath),
  ]);

  return archive.generateAsync({
    type: 'blob',
    mimeType: XLSX_MIME_TYPE,
    compression: 'DEFLATE',
  });
}
