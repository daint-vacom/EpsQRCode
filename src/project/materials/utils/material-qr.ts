import { buildPath, ROUTES } from '@/constants/routes';
import QRCode from 'qrcode';
import { toAbsoluteUrl } from '@/lib/helpers';

const UUID_REGEX = /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i;
const MATERIAL_DETAIL_PATH_REGEX =
  /(?:^|\/)(?:thiet-bi|vat-tu)\/([\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12})\/?$/i;

export interface MaterialQrPngSource {
  id: string;
  code: string;
}

export type ParsedMaterialQrPayload = {
  kind: 'id';
  materialId: string;
};

export type ParsedMaterialScanInput =
  ParsedMaterialQrPayload | { kind: 'code'; code: string };

export function parseMaterialQrPayload(
  rawValue: string,
): ParsedMaterialQrPayload | null {
  const trimmed = rawValue.trim();
  if (!trimmed) return null;

  if (UUID_REGEX.test(trimmed)) {
    return { kind: 'id', materialId: trimmed.toLowerCase() };
  }

  try {
    const url = new URL(trimmed, 'https://eps-qrcode.local');
    const match = MATERIAL_DETAIL_PATH_REGEX.exec(url.pathname);
    if (match?.[1]) {
      return { kind: 'id', materialId: match[1].toLowerCase() };
    }
  } catch {
    return null;
  }

  return null;
}

export function parseMaterialScanInput(
  rawValue: string,
): ParsedMaterialScanInput | null {
  const parsedQr = parseMaterialQrPayload(rawValue);
  if (parsedQr) return parsedQr;

  const trimmed = rawValue.trim();
  if (!trimmed) return null;
  if (/^https?:\/\//i.test(trimmed) || trimmed.includes('/')) {
    return null;
  }

  return { kind: 'code', code: trimmed };
}

function buildAppUrl(
  path: string,
  origin = typeof window === 'undefined' ? '' : window.location.origin,
): string {
  return `${origin.replace(/\/$/, '')}${toAbsoluteUrl(path)}`;
}

export function getHandoverQrScanUrl(
  token: string,
  origin = typeof window === 'undefined' ? '' : window.location.origin,
): string {
  const path = buildPath(ROUTES.PROJECT.HANDOVER_QR_SCAN, { token });
  return buildAppUrl(path, origin);
}

export function getMaterialQrUrl(
  materialId: string,
  origin = typeof window === 'undefined' ? '' : window.location.origin,
): string {
  return `${getMaterialDetailUrl(materialId, origin)}?open=scan`;
}

export function getMaterialDetailUrl(
  materialId: string,
  origin = typeof window === 'undefined' ? '' : window.location.origin,
): string {
  const path = buildPath(ROUTES.PROJECT.MATERIAL_DETAIL, { id: materialId });
  return buildAppUrl(path, origin);
}

export async function copyMaterialQrUrl(materialId: string): Promise<void> {
  await copyMaterialQrUrls([materialId]);
}

export async function copyMaterialQrUrls(
  materialIds: readonly string[],
): Promise<void> {
  if (!navigator.clipboard?.writeText) {
    throw new Error('Clipboard access is unavailable.');
  }
  const urls = materialIds.map((id) => getMaterialQrUrl(id)).join('\n');
  await navigator.clipboard.writeText(urls);
}

function dataUrlToBlob(dataUrl: string): Blob {
  const commaIndex = dataUrl.indexOf(',');
  const header = commaIndex >= 0 ? dataUrl.slice(0, commaIndex) : '';
  const body = commaIndex >= 0 ? dataUrl.slice(commaIndex + 1) : dataUrl;
  const mimeMatch = /data:([^;]+)/i.exec(header);
  const mimeType = mimeMatch?.[1] ?? 'image/png';
  const binary = atob(body);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType });
}

export async function downloadMaterialQrPngs(
  materials: readonly MaterialQrPngSource[],
): Promise<void> {
  const files = await Promise.all(
    materials.map(async (material) => ({
      filename: `${material.code}-qr.png`,
      imageUrl: await QRCode.toDataURL(getMaterialQrUrl(material.id), {
        errorCorrectionLevel: 'M',
        margin: 4,
        width: 1024,
        color: { dark: '#111827', light: '#ffffff' },
      }),
    })),
  );

  for (const file of files) {
    const objectUrl = URL.createObjectURL(dataUrlToBlob(file.imageUrl));
    const download = document.createElement('a');
    download.href = objectUrl;
    download.download = file.filename;
    document.body.appendChild(download);
    download.click();
    download.remove();
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
  }
}
