import type { Material } from '@/project/materials/model/material';
import QRCode from 'qrcode';
import type {
  LbxFieldMapping,
  LbxTemplateObject,
  MaterialLabelLbxSchema,
  MaterialLabelTemplate,
} from '../model/material-label-template';
import { getMaterialBindingValue } from './material-label-bindings';

const PT_TO_MM = 25.4 / 72;

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

async function createQrDataUrl(payload: string): Promise<string> {
  const safePayload = payload.trim() || 'EMPTY';
  return QRCode.toDataURL(safePayload, {
    errorCorrectionLevel: 'M',
    margin: 1,
    width: 384,
    color: { dark: '#111111', light: '#ffffff' },
  });
}

function renderBarcodeBarsSvg(obj: LbxTemplateObject, value: string): string {
  const barAreaHeight = Math.max(2, obj.heightMm * 0.72);
  const barCount = Math.max(12, Math.min(36, value.length * 2 + 10));
  const step = obj.widthMm / barCount;
  const bars: string[] = [];

  for (let i = 0; i < barCount; i += 1) {
    const code = value.charCodeAt(i % Math.max(1, value.length)) || 65;
    const isWide = (code + i) % 3 !== 0;
    if ((code + i * 7) % 2 === 0 || i === 0 || i === barCount - 1) {
      bars.push(
        `<rect x="${(obj.xMm + i * step).toFixed(2)}" y="${obj.yMm.toFixed(2)}" width="${(step * (isWide ? 0.72 : 0.42)).toFixed(2)}" height="${barAreaHeight.toFixed(2)}" fill="#111827" />`,
      );
    }
  }

  const labelFontMm = Math.max(1.8, Math.min(2.8, obj.heightMm * 0.22));
  return `<g>
    ${bars.join('')}
    <text x="${(obj.xMm + obj.widthMm / 2).toFixed(2)}" y="${(obj.yMm + obj.heightMm - 0.3).toFixed(2)}" text-anchor="middle" font-family="monospace" font-size="${labelFontMm.toFixed(2)}" fill="#111827">${escapeXml(value)}</text>
  </g>`;
}

function renderTableGridSvg(obj: LbxTemplateObject, transform: string): string {
  const grid = obj.tableGrid;
  if (
    !grid ||
    grid.borderStyle !== 'solid' ||
    grid.xStopsMm.length < 2 ||
    grid.yStopsMm.length < 2
  ) {
    return '';
  }

  const stroke = escapeXml(obj.strokeColor ?? '#111827');
  const strokeWidth = (obj.strokeWidthMm ?? 0.2).toFixed(2);

  const minX = obj.xMm + grid.xStopsMm[0];
  const maxX = obj.xMm + grid.xStopsMm[grid.xStopsMm.length - 1];
  const minY = obj.yMm + grid.yStopsMm[0];
  const maxY = obj.yMm + grid.yStopsMm[grid.yStopsMm.length - 1];

  const lines: string[] = [];
  for (const offsetX of grid.xStopsMm) {
    const x = (obj.xMm + offsetX).toFixed(2);
    lines.push(
      `<line x1="${x}" y1="${minY.toFixed(2)}" x2="${x}" y2="${maxY.toFixed(2)}" stroke="${stroke}" stroke-width="${strokeWidth}" />`,
    );
  }
  for (const offsetY of grid.yStopsMm) {
    const y = (obj.yMm + offsetY).toFixed(2);
    lines.push(
      `<line x1="${minX.toFixed(2)}" y1="${y}" x2="${maxX.toFixed(2)}" y2="${y}" stroke="${stroke}" stroke-width="${strokeWidth}" />`,
    );
  }

  return `<g${transform}>${lines.join('')}</g>`;
}

function resolveObjectValue(
  object: LbxTemplateObject,
  mapping: LbxFieldMapping | undefined,
  material: Material,
  labelNote: string,
): string {
  if (!mapping || mapping.binding === 'static') {
    return object.sampleText ?? '';
  }
  return getMaterialBindingValue(material, mapping.binding, labelNote);
}

export async function renderLbxSchemaToSvg(
  schema: MaterialLabelLbxSchema,
  material: Material,
  labelNote = '',
  dimensionsOverride?: { widthMm?: number; heightMm?: number },
): Promise<string> {
  const widthMm = Math.max(
    10,
    dimensionsOverride?.widthMm ?? schema.paperWidthMm ?? 79,
  );
  const heightMm = Math.max(
    3.5,
    dimensionsOverride?.heightMm ?? schema.paperHeightMm ?? 24,
  );
  const mappingsByName = new Map(
    (schema.mappings ?? []).map((mapping) => [mapping.objectName, mapping]),
  );

  const svgParts: string[] = [];
  svgParts.push(
    `<rect x="0" y="0" width="${widthMm}" height="${heightMm}" fill="#ffffff" />`,
  );

  for (const object of schema.objects ?? []) {
    const mapping = mappingsByName.get(object.objectName);
    const transform =
      object.angle && object.angle !== 0
        ? ` transform="rotate(${object.angle} ${(object.xMm + object.widthMm / 2).toFixed(2)} ${(object.yMm + object.heightMm / 2).toFixed(2)})"`
        : '';

    if (object.kind === 'shape') {
      if (object.tableGrid) {
        svgParts.push(renderTableGridSvg(object, transform));
      } else {
        const stroke = escapeXml(object.strokeColor ?? '#111827');
        const fill = escapeXml(object.fillColor ?? 'none');
        const strokeWidth = (object.strokeWidthMm ?? 0.35).toFixed(2);
        svgParts.push(
          `<rect x="${object.xMm.toFixed(2)}" y="${object.yMm.toFixed(2)}" width="${object.widthMm.toFixed(2)}" height="${object.heightMm.toFixed(2)}" rx="0.8" fill="${fill}" stroke="${stroke}" stroke-width="${strokeWidth}"${transform} />`,
        );
      }
      continue;
    }

    if (object.kind === 'image') {
      if (object.imageDataUrl) {
        svgParts.push(
          `<image x="${object.xMm.toFixed(2)}" y="${object.yMm.toFixed(2)}" width="${object.widthMm.toFixed(2)}" height="${object.heightMm.toFixed(2)}" href="${escapeXml(object.imageDataUrl)}" preserveAspectRatio="xMidYMid meet"${transform} />`,
        );
      } else {
        svgParts.push(
          `<g${transform}><rect x="${object.xMm.toFixed(2)}" y="${object.yMm.toFixed(2)}" width="${object.widthMm.toFixed(2)}" height="${object.heightMm.toFixed(2)}" fill="#f3f4f6" stroke="#d1d5db" stroke-width="0.25" /><text x="${(object.xMm + object.widthMm / 2).toFixed(2)}" y="${(object.yMm + object.heightMm / 2 + 0.8).toFixed(2)}" text-anchor="middle" font-size="2" fill="#6b7280">${escapeXml(object.objectName)}</text></g>`,
        );
      }
      continue;
    }

    if (object.kind === 'qrcode') {
      const qrValue = resolveObjectValue(object, mapping, material, labelNote);
      const qrDataUrl = await createQrDataUrl(qrValue);
      const size = Math.min(object.widthMm, object.heightMm);
      const offsetX = object.xMm + (object.widthMm - size) / 2;
      const offsetY = object.yMm + (object.heightMm - size) / 2;
      svgParts.push(
        `<image x="${offsetX.toFixed(2)}" y="${offsetY.toFixed(2)}" width="${size.toFixed(2)}" height="${size.toFixed(2)}" href="${qrDataUrl}" preserveAspectRatio="xMidYMid meet"${transform} />`,
      );
      continue;
    }

    if (object.kind === 'barcode') {
      const value = resolveObjectValue(object, mapping, material, labelNote);
      svgParts.push(
        `<g${transform}>${renderBarcodeBarsSvg(object, value)}</g>`,
      );
      continue;
    }

    if (object.kind === 'text') {
      const textValue = resolveObjectValue(
        object,
        mapping,
        material,
        labelNote,
      );
      const fontSizeMm = Math.max(
        1.4,
        Math.min(object.heightMm * 0.85, (object.fontSizePt ?? 8) * PT_TO_MM),
      );
      const fontFamily = escapeXml(
        object.fontName ?? 'Tahoma, Arial, sans-serif',
      );
      const fontWeight = object.bold ? '700' : '400';
      const fontStyle = object.italic ? 'italic' : 'normal';
      const alignment = object.alignment ?? 'left';
      const textAnchor =
        alignment === 'center'
          ? 'middle'
          : alignment === 'right'
            ? 'end'
            : 'start';
      const anchorX =
        alignment === 'center'
          ? object.xMm + object.widthMm / 2
          : alignment === 'right'
            ? object.xMm + object.widthMm
            : object.xMm;

      let baselineY: number;
      if (object.verticalAlignment === 'middle') {
        baselineY = object.yMm + object.heightMm / 2 + fontSizeMm * 0.35;
      } else if (object.verticalAlignment === 'bottom') {
        baselineY = object.yMm + object.heightMm - fontSizeMm * 0.15;
      } else {
        baselineY = object.yMm + Math.min(object.heightMm, fontSizeMm * 0.98);
      }

      const estimatedWidthMm = textValue.length * fontSizeMm * 0.52;
      const fitAttrs =
        estimatedWidthMm > object.widthMm && object.widthMm > 1.5
          ? ` textLength="${object.widthMm.toFixed(2)}" lengthAdjust="spacingAndGlyphs"`
          : '';

      svgParts.push(
        `<text x="${anchorX.toFixed(2)}" y="${baselineY.toFixed(2)}" text-anchor="${textAnchor}" font-family="${fontFamily}" font-size="${fontSizeMm.toFixed(2)}" font-weight="${fontWeight}" font-style="${fontStyle}" fill="#111827"${fitAttrs}${transform}>${escapeXml(textValue)}</text>`,
      );
    }
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${widthMm} ${heightMm}" width="${widthMm}mm" height="${heightMm}mm">${svgParts.join('')}</svg>`;
}

export async function renderMaterialLabelSvg(
  template: MaterialLabelTemplate,
  material: Material,
  labelNote = '',
): Promise<string> {
  return renderLbxSchemaToSvg(template.lbxSchema, material, labelNote, {
    widthMm: template.widthMm,
    heightMm: template.heightMm,
  });
}
