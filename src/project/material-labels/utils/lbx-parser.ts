import JSZip from 'jszip';
import type {
  LbxFieldMapping,
  LbxTableGrid,
  LbxTemplateObject,
  MaterialLabelBindingTarget,
  MaterialLabelLbxSchema,
} from '../model/material-label-template';
import { BROTHER_TAPE_WIDTHS_MM } from './material-label-bindings';

const PT_TO_MM = 25.4 / 72;

export interface ParsedLbxArchive {
  widthMm: number;
  heightMm: number;
  tapeWidthMm: number;
  fileHash: string;
  schema: MaterialLabelLbxSchema;
}

export function roundMm(value: number): number {
  return Math.round(value * 100) / 100;
}

export function parseLbxUnitToMm(raw: string | null | undefined): number {
  if (!raw) return 0;
  const trimmed = raw.trim().toLowerCase();
  const match = /^(-?\d+(?:\.\d+)?)\s*(pt|mm|cm|in|px)?$/.exec(trimmed);
  if (!match) return 0;
  const numeric = Number.parseFloat(match[1]);
  if (!Number.isFinite(numeric)) return 0;
  const unit = match[2] ?? 'pt';
  switch (unit) {
    case 'mm':
      return roundMm(numeric);
    case 'cm':
      return roundMm(numeric * 10);
    case 'in':
      return roundMm(numeric * 25.4);
    case 'px':
      return roundMm((numeric * 25.4) / 96);
    case 'pt':
    default:
      return roundMm(numeric * PT_TO_MM);
  }
}

function parseUnitListToMm(raw: string | null | undefined): number[] {
  if (!raw) return [];
  return raw
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((token) => parseLbxUnitToMm(token));
}

export function snapBrotherTapeWidthMm(measuredMm: number): number {
  for (const standard of BROTHER_TAPE_WIDTHS_MM) {
    if (Math.abs(measuredMm - standard) <= 1.2) {
      return standard;
    }
  }
  return roundMm(measuredMm);
}

export async function computeSha256Hex(
  data: ArrayBuffer | Uint8Array,
): Promise<string> {
  const bytes = data instanceof Uint8Array ? data : new Uint8Array(data);
  if (typeof globalThis.crypto?.subtle?.digest === 'function') {
    const copy = new Uint8Array(bytes.byteLength);
    copy.set(bytes);
    const digest = await globalThis.crypto.subtle.digest(
      'SHA-256',
      copy.buffer,
    );
    return Array.from(new Uint8Array(digest))
      .map((byte) => byte.toString(16).padStart(2, '0'))
      .join('');
  }
  // Deterministic FNV-1a 64-bit fallback for non-secure test contexts.
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < bytes.length; i += 1) {
    h1 ^= bytes[i];
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= bytes[i] ^ (i & 0xff);
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return `${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`;
}

function getElementsByLocalName(
  root: Document | Element,
  localName: string,
): Element[] {
  const target = localName.toLowerCase();
  const result: Element[] = [];
  const all = root.querySelectorAll('*');
  for (let i = 0; i < all.length; i += 1) {
    const el = all[i];
    if (el.localName.toLowerCase() === target) {
      result.push(el);
    }
  }
  return result;
}

function getFirstByLocalName(
  root: Document | Element,
  localName: string,
): Element | null {
  const target = localName.toLowerCase();
  const all = root.querySelectorAll('*');
  for (let i = 0; i < all.length; i += 1) {
    const el = all[i];
    if (el.localName.toLowerCase() === target) {
      return el;
    }
  }
  return null;
}

function getDirectChildren(element: Element): Element[] {
  return Array.from(element.children);
}

function getDirectChildByLocalName(
  element: Element,
  localName: string,
): Element | null {
  const target = localName.toLowerCase();
  for (const child of Array.from(element.children)) {
    if (child.localName.toLowerCase() === target) return child;
  }
  return null;
}

function getAttr(element: Element | null, ...names: string[]): string | null {
  if (!element) return null;
  for (const name of names) {
    const direct = element.getAttribute(name);
    if (direct !== null) return direct;
    const lowered = name.toLowerCase();
    for (let i = 0; i < element.attributes.length; i += 1) {
      const attr = element.attributes[i];
      if (attr.localName.toLowerCase() === lowered) {
        return attr.value;
      }
    }
  }
  return null;
}

function normalizeAlignment(
  raw: string | null,
): 'left' | 'center' | 'right' | undefined {
  if (!raw) return undefined;
  const value = raw.trim().toLowerCase();
  if (value === 'center' || value === 'middle') return 'center';
  if (value === 'right') return 'right';
  if (value === 'left') return 'left';
  return undefined;
}

function normalizeVerticalAlignment(
  raw: string | null,
): 'top' | 'middle' | 'bottom' | undefined {
  if (!raw) return undefined;
  const value = raw.trim().toLowerCase();
  if (value === 'center' || value === 'middle') return 'middle';
  if (value === 'bottom') return 'bottom';
  if (value === 'top') return 'top';
  return undefined;
}

function inferImageMimeType(entryPath: string): string {
  const lower = entryPath.toLowerCase();
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.gif')) return 'image/gif';
  if (lower.endsWith('.bmp')) return 'image/bmp';
  if (lower.endsWith('.svg')) return 'image/svg+xml';
  if (lower.endsWith('.webp')) return 'image/webp';
  return 'application/octet-stream';
}

function normalizeSearchText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .toLowerCase()
    .trim();
}

function inferBindingFromLabelKeyword(
  rawLabel: string,
): MaterialLabelBindingTarget | null {
  const normalized = normalizeSearchText(rawLabel);
  if (!normalized) return null;

  if (/(code_?label|nhan_?ma|loai_?ma|asset_?type)/.test(normalized)) {
    return 'codeLabel';
  }
  if (
    /(material_?code|asset_?code|ma\s*(vt|tb|vat\s*tu|thiet\s*bi)|\bcode\b)/.test(
      normalized,
    )
  ) {
    return 'code';
  }
  if (/(model_?name|ten\s*mau|\bmodel\b)/.test(normalized)) {
    return 'modelName';
  }
  if (/(serial|so\s*seri|\bsn\b)/.test(normalized)) {
    return 'serialNumber';
  }
  if (
    /(ngay\s*dua\s*vao|in[\s_-]*service|placed[\s_-]*into[\s_-]*service|ngay\s*sd)/.test(
      normalized,
    )
  ) {
    return 'placedIntoServiceDate';
  }
  if (
    /(han\s*kiem\s*dinh|kiem\s*dinh|han\s*su\s*dung|het\s*han|expir|inspection[\s_-]*due)/.test(
      normalized,
    )
  ) {
    return 'expiryDate';
  }
  if (/(ngay\s*san\s*xuat|manufactur|\bnsx\b)/.test(normalized)) {
    return 'manufacturedDate';
  }
  if (/(owner_?code|ma\s*don\s*vi|dept_?code)/.test(normalized)) {
    return 'ownerCode';
  }
  if (
    /(owner|don\s*vi|phong\s*ban|phong\s*quan\s*ly|px\s*\/?\s*phong|xuong|department)/.test(
      normalized,
    )
  ) {
    return 'ownerName';
  }
  if (/(label_?note|\bnote\b|ghi\s*chu)/.test(normalized)) {
    return 'print.labelNote';
  }
  if (
    /(material_?name|asset_?name|ten\s*(vt|tb|vat\s*tu|thiet\s*bi)|\bname\b)/.test(
      normalized,
    )
  ) {
    return 'name';
  }
  return null;
}

export function inferBindingForLbxObject(
  object: Pick<LbxTemplateObject, 'objectName' | 'kind' | 'sampleText'>,
): MaterialLabelBindingTarget {
  if (object.kind === 'qrcode') return 'qrUrl';

  const normalized = normalizeSearchText(
    `${object.objectName} ${object.sampleText ?? ''}`,
  );

  if (object.kind === 'barcode') {
    if (/(serial|seri|\bsn\b)/.test(normalized)) return 'serialNumber';
    return 'code';
  }

  if (object.kind !== 'text') return 'static';

  const fromName = inferBindingFromLabelKeyword(object.objectName);
  if (fromName) return fromName;

  const sample = (object.sampleText ?? '').trim();
  const fromSample = inferBindingFromLabelKeyword(sample);
  if (fromSample) return fromSample;

  if (/^[A-Z]{2,}[-_]\d+/.test(sample)) {
    return 'code';
  }

  return 'static';
}

export function inferDefaultLbxMappings(
  objects: readonly LbxTemplateObject[],
): LbxFieldMapping[] {
  // Detect label/value pairs inside tables (e.g. col 1 = "Tên thiết bị", col 2 = ":", col 3 = value).
  const tableRows = new Map<number, LbxTemplateObject[]>();
  for (const object of objects) {
    if (object.kind === 'text' && object.tableRow !== undefined) {
      const list = tableRows.get(object.tableRow) ?? [];
      list.push(object);
      tableRows.set(object.tableRow, list);
    }
  }

  const tableOverrides = new Map<string, MaterialLabelBindingTarget>();
  for (const rowCells of tableRows.values()) {
    const sorted = [...rowCells].sort(
      (left, right) => (left.tableCol ?? 0) - (right.tableCol ?? 0),
    );
    if (sorted.length < 2) continue;

    const firstCell = sorted[0];
    const lastCell = sorted[sorted.length - 1];
    const labelBinding = inferBindingFromLabelKeyword(
      firstCell.sampleText ?? '',
    );

    if (labelBinding && lastCell.objectName !== firstCell.objectName) {
      // Keep the caption cell and separator cells (like ":") static, and bind the value cell.
      for (let i = 0; i < sorted.length - 1; i += 1) {
        tableOverrides.set(sorted[i].objectName, 'static');
      }
      tableOverrides.set(lastCell.objectName, labelBinding);
    } else {
      for (const cell of sorted) {
        if ((cell.sampleText ?? '').trim() === ':') {
          tableOverrides.set(cell.objectName, 'static');
        }
      }
    }
  }

  const mappings: LbxFieldMapping[] = [];
  const seenNames = new Set<string>();

  for (const object of objects) {
    if (
      object.kind !== 'text' &&
      object.kind !== 'qrcode' &&
      object.kind !== 'barcode'
    ) {
      continue;
    }
    if (!object.objectName || seenNames.has(object.objectName)) continue;
    seenNames.add(object.objectName);

    const binding =
      tableOverrides.get(object.objectName) ?? inferBindingForLbxObject(object);
    mappings.push({
      objectName: object.objectName,
      objectKind: object.kind,
      binding,
    });
  }

  return mappings;
}

export async function parseLbxArchive(
  data: ArrayBuffer | Uint8Array,
): Promise<ParsedLbxArchive> {
  const fileHash = await computeSha256Hex(data);

  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(data);
  } catch {
    throw new Error(
      'File không phải định dạng .lbx hợp lệ của Brother P-touch Editor.',
    );
  }

  const labelEntry = Object.values(zip.files).find(
    (entry) =>
      !entry.dir &&
      (entry.name.toLowerCase() === 'label.xml' ||
        entry.name.toLowerCase().endsWith('/label.xml')),
  );

  if (!labelEntry) {
    throw new Error(
      'Không tìm thấy tệp label.xml bên trong file .lbx. Hãy xuất lại từ P-touch Editor.',
    );
  }

  const xmlText = await labelEntry.async('text');
  const parser = new DOMParser();
  const xmlDoc = parser.parseFromString(xmlText, 'application/xml');
  if (xmlDoc.querySelector('parsererror')) {
    throw new Error('Nội dung label.xml trong file .lbx bị lỗi cú pháp.');
  }

  const paperEl = getFirstByLocalName(xmlDoc, 'paper');
  const rawWidthMm = parseLbxUnitToMm(getAttr(paperEl, 'width'));
  const rawHeightMm = parseLbxUnitToMm(getAttr(paperEl, 'height'));
  const rawOrientation = (getAttr(paperEl, 'orientation') ?? 'landscape')
    .trim()
    .toLowerCase();
  const orientation: 'landscape' | 'portrait' =
    rawOrientation === 'portrait' ? 'portrait' : 'landscape';

  let widthMm = rawWidthMm || 79;
  let heightMm = rawHeightMm || 24;
  let tapeWidthMm = Math.min(widthMm, heightMm);

  // Brother P-touch Editor stores tape width in paper@width and feed length in paper@height
  // when orientation="landscape". Normalize so widthMm is horizontal and heightMm is tape height.
  if (
    orientation === 'landscape' &&
    rawWidthMm > 0 &&
    rawHeightMm > 0 &&
    rawWidthMm < rawHeightMm
  ) {
    widthMm = rawHeightMm;
    heightMm = rawWidthMm;
    tapeWidthMm = rawWidthMm;
  } else if (rawWidthMm > 0 && rawHeightMm > 0) {
    tapeWidthMm = orientation === 'landscape' ? rawHeightMm : rawWidthMm;
  }

  widthMm = roundMm(Math.min(500, Math.max(10, widthMm)));
  heightMm = roundMm(Math.min(120, Math.max(3.5, heightMm)));
  tapeWidthMm = snapBrotherTapeWidthMm(tapeWidthMm);

  const embeddedImageEntries = new Map<string, JSZip.JSZipObject>();
  for (const entry of Object.values(zip.files)) {
    if (entry.dir) continue;
    const lower = entry.name.toLowerCase();
    if (/\.(png|jpe?g|bmp|gif|webp|svg)$/.test(lower)) {
      embeddedImageEntries.set(lower, entry);
      const basename = lower.split('/').pop();
      if (basename) {
        embeddedImageEntries.set(basename, entry);
      }
    }
  }

  const objects: LbxTemplateObject[] = [];
  const counters = { text: 0, qrcode: 0, barcode: 0, image: 0, shape: 0 };
  let totalBarcodeIndex = 0;

  const parseLeafElement = async (
    element: Element,
    cellMeta?: { tableRow: number; tableCol: number },
  ): Promise<void> => {
    const tag = element.localName.toLowerCase();
    const styleEl =
      getDirectChildByLocalName(element, 'objectStyle') ??
      getFirstByLocalName(element, 'objectStyle');
    const expandedEl = styleEl
      ? getFirstByLocalName(styleEl, 'expanded')
      : getFirstByLocalName(element, 'expanded');

    const xMm = parseLbxUnitToMm(getAttr(styleEl, 'x'));
    const yMm = parseLbxUnitToMm(getAttr(styleEl, 'y'));
    const objWidthMm = parseLbxUnitToMm(getAttr(styleEl, 'width'));
    const objHeightMm = parseLbxUnitToMm(getAttr(styleEl, 'height'));
    const angleRaw = getAttr(styleEl, 'angle');
    const angle = angleRaw ? Number.parseFloat(angleRaw) || 0 : 0;
    const explicitName = getAttr(expandedEl, 'objectName')?.trim() ?? '';

    if (tag === 'text') {
      counters.text += 1;
      const objectName = explicitName || `Text${counters.text}`;
      const textStyleEl = getFirstByLocalName(element, 'textStyle');
      const ptFontInfoEl =
        getDirectChildByLocalName(element, 'ptFontInfo') ??
        getFirstByLocalName(element, 'ptFontInfo');
      const logFontEl = ptFontInfoEl
        ? getFirstByLocalName(ptFontInfoEl, 'logFont')
        : getFirstByLocalName(element, 'logFont');
      const fontExtEl = ptFontInfoEl
        ? getFirstByLocalName(ptFontInfoEl, 'fontExt')
        : getFirstByLocalName(element, 'fontExt');
      const textAlignEl = getFirstByLocalName(element, 'textAlign');
      const dataEl =
        getDirectChildByLocalName(element, 'data') ??
        getFirstByLocalName(element, 'data') ??
        getFirstByLocalName(element, 'string');

      const fontName =
        getAttr(textStyleEl, 'fontName') ??
        getAttr(logFontEl, 'name') ??
        'Arial';
      const fontSizeRaw =
        getAttr(textStyleEl, 'fontSize') ?? getAttr(fontExtEl, 'size') ?? '9pt';
      const fontSizePt = Number.parseFloat(fontSizeRaw) || 9;
      const weightNum = Number.parseInt(
        getAttr(logFontEl, 'weight') ?? '400',
        10,
      );
      const bold =
        getAttr(textStyleEl, 'bold')?.toLowerCase() === 'true' ||
        weightNum >= 600;
      const italic =
        getAttr(textStyleEl, 'italic')?.toLowerCase() === 'true' ||
        getAttr(logFontEl, 'italic')?.toLowerCase() === 'true';
      const alignment =
        normalizeAlignment(
          getAttr(textStyleEl, 'alignment') ??
            getAttr(textAlignEl, 'horizontalAlignment'),
        ) ?? 'left';
      const verticalAlignment =
        normalizeVerticalAlignment(getAttr(textAlignEl, 'verticalAlignment')) ??
        'top';

      objects.push({
        objectName,
        kind: 'text',
        sampleText: dataEl?.textContent?.trim() ?? '',
        xMm,
        yMm,
        widthMm: objWidthMm || roundMm(widthMm * 0.5),
        heightMm: objHeightMm || roundMm(heightMm * 0.25),
        angle,
        fontName,
        fontSizePt,
        bold,
        italic,
        alignment,
        verticalAlignment,
        ...(cellMeta ?? {}),
      });
      return;
    }

    if (tag === 'barcode') {
      const barcodeStyleEl = getFirstByLocalName(element, 'barcodeStyle');
      const protocol = (getAttr(barcodeStyleEl, 'protocol') ?? 'QRCODE')
        .trim()
        .toUpperCase();
      const isQr = protocol.includes('QR');
      const kind = isQr ? 'qrcode' : 'barcode';
      counters[kind] += 1;
      const barcodeIndex = totalBarcodeIndex;
      totalBarcodeIndex += 1;
      const objectName =
        explicitName || `${isQr ? 'QRCode' : 'Barcode'}${counters[kind]}`;
      const dataEl =
        getDirectChildByLocalName(element, 'data') ??
        getFirstByLocalName(element, 'data') ??
        getFirstByLocalName(element, 'string');

      objects.push({
        objectName,
        kind,
        protocol,
        barcodeIndex,
        sampleText: dataEl?.textContent?.trim() ?? '',
        xMm,
        yMm,
        widthMm: objWidthMm || roundMm(Math.min(widthMm, heightMm) * 0.7),
        heightMm: objHeightMm || roundMm(Math.min(widthMm, heightMm) * 0.7),
        angle,
        ...(cellMeta ?? {}),
      });
      return;
    }

    if (tag === 'image') {
      counters.image += 1;
      const objectName = explicitName || `Image${counters.image}`;
      const imageStyleEl = getFirstByLocalName(element, 'imageStyle');
      const entryRef = getAttr(imageStyleEl, 'fileName', 'originalName') ?? '';
      const entry =
        embeddedImageEntries.get(entryRef.toLowerCase()) ??
        embeddedImageEntries.get(
          (entryRef.split('/').pop() ?? '').toLowerCase(),
        );
      let imageDataUrl: string | undefined;
      if (entry) {
        const base64 = await entry.async('base64');
        imageDataUrl = `data:${inferImageMimeType(entry.name)};base64,${base64}`;
      }

      objects.push({
        objectName,
        kind: 'image',
        xMm,
        yMm,
        widthMm: objWidthMm || 12,
        heightMm: objHeightMm || 12,
        angle,
        imageEntryPath: entry?.name ?? (entryRef || undefined),
        imageDataUrl,
        ...(cellMeta ?? {}),
      });
      return;
    }

    if (tag === 'table') {
      counters.shape += 1;
      const tableName = explicitName || `Table${counters.shape}`;
      const penEl = styleEl ? getFirstByLocalName(styleEl, 'pen') : null;
      const penStyle = (getAttr(penEl, 'style') ?? 'NULL').trim().toUpperCase();
      const gridPosEl =
        getDirectChildByLocalName(element, 'gridPosition') ??
        getFirstByLocalName(element, 'gridPosition');
      const xStopsMm = parseUnitListToMm(getAttr(gridPosEl, 'x'));
      const yStopsMm = parseUnitListToMm(getAttr(gridPosEl, 'y'));

      const tableGrid: LbxTableGrid = {
        xStopsMm: xStopsMm.length >= 2 ? xStopsMm : [0, objWidthMm],
        yStopsMm: yStopsMm.length >= 2 ? yStopsMm : [0, objHeightMm],
        borderStyle: penStyle === 'NULL' ? 'none' : 'solid',
      };

      objects.push({
        objectName: tableName,
        kind: 'shape',
        xMm,
        yMm,
        widthMm: objWidthMm || widthMm - 2,
        heightMm: objHeightMm || heightMm - 2,
        angle,
        tableGrid,
        strokeWidthMm: Math.max(
          0.15,
          parseLbxUnitToMm(getAttr(penEl, 'widthX', 'width') ?? '0.3pt'),
        ),
        strokeColor: getAttr(penEl, 'color') ?? '#111827',
        fillColor: 'none',
      });

      const cellsContainer =
        getDirectChildByLocalName(element, 'cells') ??
        getFirstByLocalName(element, 'cells');
      const cellElements = cellsContainer
        ? getDirectChildren(cellsContainer).filter(
            (child) => child.localName.toLowerCase() === 'cell',
          )
        : getElementsByLocalName(element, 'cell');

      const sortedCells = [...cellElements].sort((left, right) => {
        const leftRow = Number.parseInt(
          getAttr(left, 'addressY', 'row') ?? '0',
          10,
        );
        const rightRow = Number.parseInt(
          getAttr(right, 'addressY', 'row') ?? '0',
          10,
        );
        if (leftRow !== rightRow) return leftRow - rightRow;
        const leftCol = Number.parseInt(
          getAttr(left, 'addressX', 'col') ?? '0',
          10,
        );
        const rightCol = Number.parseInt(
          getAttr(right, 'addressX', 'col') ?? '0',
          10,
        );
        return leftCol - rightCol;
      });

      for (const cellEl of sortedCells) {
        const tableRow = Number.parseInt(
          getAttr(cellEl, 'addressY', 'row') ?? '0',
          10,
        );
        const tableCol = Number.parseInt(
          getAttr(cellEl, 'addressX', 'col') ?? '0',
          10,
        );
        for (const child of getDirectChildren(cellEl)) {
          const childTag = child.localName.toLowerCase();
          if (
            childTag === 'text' ||
            childTag === 'barcode' ||
            childTag === 'image'
          ) {
            await parseLeafElement(child, { tableRow, tableCol });
          }
        }
      }
      return;
    }

    if (tag === 'rect' || tag === 'poly' || tag === 'line' || tag === 'frame') {
      counters.shape += 1;
      const penEl = getFirstByLocalName(element, 'pen');
      const brushEl = getFirstByLocalName(element, 'brush');
      const strokeWidthMm = Math.max(
        0.2,
        parseLbxUnitToMm(getAttr(penEl, 'widthX', 'width') ?? '0.8pt'),
      );
      objects.push({
        objectName: explicitName || `Shape${counters.shape}`,
        kind: 'shape',
        xMm,
        yMm,
        widthMm: objWidthMm || widthMm - 2,
        heightMm: objHeightMm || heightMm - 2,
        angle,
        strokeWidthMm,
        strokeColor: getAttr(penEl, 'color') ?? '#111827',
        fillColor: getAttr(brushEl, 'color') ?? 'none',
      });
    }
  };

  const objectsContainer = getFirstByLocalName(xmlDoc, 'objects');
  const rawObjectElements = objectsContainer
    ? getDirectChildren(objectsContainer)
    : [
        ...getElementsByLocalName(xmlDoc, 'text'),
        ...getElementsByLocalName(xmlDoc, 'barcode'),
        ...getElementsByLocalName(xmlDoc, 'image'),
        ...getElementsByLocalName(xmlDoc, 'table'),
      ];

  for (const element of rawObjectElements) {
    await parseLeafElement(element);
  }

  const mappings = inferDefaultLbxMappings(objects);

  return {
    widthMm,
    heightMm,
    tapeWidthMm,
    fileHash,
    schema: {
      version: 1,
      paperWidthMm: widthMm,
      paperHeightMm: heightMm,
      orientation,
      objects,
      mappings,
    },
  };
}

export async function createSampleBrotherLbxFile(
  preset: '24mm-standard' | '18mm-compact' = '24mm-standard',
): Promise<File> {
  const isCompact = preset === '18mm-compact';
  const tapeMm = isCompact ? 18 : 24;
  const lengthMm = isCompact ? 60 : 79;
  const tapePt = (tapeMm / PT_TO_MM).toFixed(1);
  const lengthPt = (lengthMm / PT_TO_MM).toFixed(1);

  const labelXml = isCompact
    ? `<?xml version="1.0" encoding="UTF-8"?>
<pt:document xmlns:pt="http://schemas.brother.info/ptouch/2007/lbx/main"
             xmlns:style="http://schemas.brother.info/ptouch/2007/lbx/style"
             xmlns:text="http://schemas.brother.info/ptouch/2007/lbx/text"
             xmlns:barcode="http://schemas.brother.info/ptouch/2007/lbx/barcode"
             xmlns:draw="http://schemas.brother.info/ptouch/2007/lbx/draw"
             version="1.1" generator="P-touch Editor">
  <pt:body currentSheet="Sheet 1">
    <style:sheet name="Sheet 1">
      <style:paper width="${tapePt}pt" height="${lengthPt}pt" orientation="landscape" />
      <pt:objects>
        <draw:rect>
          <pt:objectStyle x="1.0mm" y="1.0mm" width="58.0mm" height="16.0mm" angle="0">
            <pt:expanded objectName="FrameBorder" ID="0" lock="0" />
          </pt:objectStyle>
          <pt:pen width="0.8pt" color="#111827" />
        </draw:rect>
        <barcode:barcode>
          <pt:objectStyle x="2.5mm" y="2.0mm" width="14.0mm" height="14.0mm" angle="0">
            <pt:expanded objectName="qr_code" ID="1" lock="0" />
          </pt:objectStyle>
          <barcode:barcodeStyle protocol="QRCODE" humanReadable="false" />
          <pt:data>https://eps.example/materials/sample</pt:data>
        </barcode:barcode>
        <text:text>
          <pt:objectStyle x="18.5mm" y="2.2mm" width="39.0mm" height="5.5mm" angle="0">
            <pt:expanded objectName="material_name" ID="2" lock="0" />
          </pt:objectStyle>
          <text:textStyle fontName="Tahoma" fontSize="8pt" bold="true" italic="false" alignment="LEFT" />
          <pt:data>Tên thiết bị</pt:data>
        </text:text>
        <text:text>
          <pt:objectStyle x="18.5mm" y="8.2mm" width="39.0mm" height="4.2mm" angle="0">
            <pt:expanded objectName="material_code" ID="3" lock="0" />
          </pt:objectStyle>
          <text:textStyle fontName="Tahoma" fontSize="7.5pt" bold="false" italic="false" alignment="LEFT" />
          <pt:data>EPS-TB-00128</pt:data>
        </text:text>
        <text:text>
          <pt:objectStyle x="18.5mm" y="12.5mm" width="39.0mm" height="3.8mm" angle="0">
            <pt:expanded objectName="owner_code" ID="4" lock="0" />
          </pt:objectStyle>
          <text:textStyle fontName="Tahoma" fontSize="6.5pt" bold="false" italic="false" alignment="LEFT" />
          <pt:data>PXSC-01</pt:data>
        </text:text>
      </pt:objects>
    </style:sheet>
  </pt:body>
</pt:document>`
    : `<?xml version="1.0" encoding="UTF-8"?>
<pt:document xmlns:pt="http://schemas.brother.info/ptouch/2007/lbx/main"
             xmlns:style="http://schemas.brother.info/ptouch/2007/lbx/style"
             xmlns:text="http://schemas.brother.info/ptouch/2007/lbx/text"
             xmlns:barcode="http://schemas.brother.info/ptouch/2007/lbx/barcode"
             xmlns:draw="http://schemas.brother.info/ptouch/2007/lbx/draw"
             version="1.1" generator="P-touch Editor">
  <pt:body currentSheet="Sheet 1">
    <style:sheet name="Sheet 1">
      <style:paper width="${tapePt}pt" height="${lengthPt}pt" orientation="landscape" />
      <pt:objects>
        <draw:rect>
          <pt:objectStyle x="1.2mm" y="1.2mm" width="76.6mm" height="21.6mm" angle="0">
            <pt:expanded objectName="FrameBorder" ID="0" lock="0" />
          </pt:objectStyle>
          <pt:pen width="1pt" color="#111827" />
        </draw:rect>
        <barcode:barcode>
          <pt:objectStyle x="3.0mm" y="3.0mm" width="18.0mm" height="18.0mm" angle="0">
            <pt:expanded objectName="qr_code" ID="1" lock="0" />
          </pt:objectStyle>
          <barcode:barcodeStyle protocol="QRCODE" humanReadable="false" />
          <pt:data>https://eps.example/materials/sample</pt:data>
        </barcode:barcode>
        <text:text>
          <pt:objectStyle x="23.0mm" y="2.8mm" width="53.0mm" height="5.8mm" angle="0">
            <pt:expanded objectName="material_name" ID="2" lock="0" />
          </pt:objectStyle>
          <text:textStyle fontName="Tahoma" fontSize="9pt" bold="true" italic="false" alignment="LEFT" />
          <pt:data>Đồng hồ vạn năng Fluke 87V</pt:data>
        </text:text>
        <text:text>
          <pt:objectStyle x="23.0mm" y="9.2mm" width="53.0mm" height="4.4mm" angle="0">
            <pt:expanded objectName="material_code" ID="3" lock="0" />
          </pt:objectStyle>
          <text:textStyle fontName="Tahoma" fontSize="8pt" bold="true" italic="false" alignment="LEFT" />
          <pt:data>EPS-TB-00128</pt:data>
        </text:text>
        <text:text>
          <pt:objectStyle x="23.0mm" y="13.8mm" width="53.0mm" height="4.0mm" angle="0">
            <pt:expanded objectName="serial_number" ID="4" lock="0" />
          </pt:objectStyle>
          <text:textStyle fontName="Tahoma" fontSize="7.5pt" bold="false" italic="false" alignment="LEFT" />
          <pt:data>SN-2026-87V-042</pt:data>
        </text:text>
        <text:text>
          <pt:objectStyle x="23.0mm" y="17.8mm" width="53.0mm" height="4.0mm" angle="0">
            <pt:expanded objectName="owner_name" ID="5" lock="0" />
          </pt:objectStyle>
          <text:textStyle fontName="Tahoma" fontSize="7pt" bold="false" italic="false" alignment="LEFT" />
          <pt:data>Phân xưởng Sửa chữa Điện</pt:data>
        </text:text>
      </pt:objects>
    </style:sheet>
  </pt:body>
</pt:document>`;

  const propXml = `<?xml version="1.0" encoding="UTF-8"?>
<meta:properties xmlns:meta="http://schemas.brother.info/ptouch/2007/lbx/meta">
  <meta:appName>P-touch Editor</meta:appName>
  <meta:title>Brother PT-E560BT ${tapeMm}mm Sample</meta:title>
</meta:properties>`;

  const zip = new JSZip();
  zip.file('label.xml', labelXml);
  zip.file('prop.xml', propXml);
  const blob = await zip.generateAsync({ type: 'blob' });
  const fileName = isCompact
    ? 'BROTHER-E560-18mm-mau.lbx'
    : 'BROTHER-E560-24mm-mau.lbx';
  return new File([blob], fileName, { type: 'application/octet-stream' });
}
