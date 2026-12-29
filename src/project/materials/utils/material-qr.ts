import { buildPath, ROUTES } from '@/constants/routes';
import JSZip from 'jszip';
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

function dataUrlToBytes(dataUrl: string): {
  bytes: Uint8Array<ArrayBuffer>;
  mimeType: string;
} {
  const commaIndex = dataUrl.indexOf(',');
  const header = commaIndex >= 0 ? dataUrl.slice(0, commaIndex) : '';
  const body = commaIndex >= 0 ? dataUrl.slice(commaIndex + 1) : dataUrl;
  const mimeMatch = /data:([^;]+)/i.exec(header);
  const mimeType = mimeMatch?.[1] ?? 'image/png';
  const binary = atob(body);
  const bytes = new Uint8Array(new ArrayBuffer(binary.length));
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return { bytes, mimeType };
}

function sanitizeQrFileStem(code: string, fallbackId: string): string {
  const cleaned = code
    .trim()
    .replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '-')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '');
  return cleaned || fallbackId;
}

function makeUniqueFileName(name: string, used: Set<string>): string {
  const dot = name.lastIndexOf('.');
  const stem = dot > 0 ? name.slice(0, dot) : name;
  const extension = dot > 0 ? name.slice(dot) : '';
  let next = name;
  let suffix = 2;
  while (used.has(next.toLowerCase())) {
    next = `${stem} (${suffix})${extension}`;
    suffix += 1;
  }
  used.add(next.toLowerCase());
  return next;
}

const OBJECT_URL_REVOKE_DELAY_MS = 60_000;

function triggerBlobDownload(blob: Blob, filename: string): void {
  const objectUrl = URL.createObjectURL(blob);
  const download = document.createElement('a');
  download.href = objectUrl;
  download.download = filename;
  download.setAttribute('download', filename);
  download.style.display = 'none';
  document.body.appendChild(download);
  download.click();
  window.setTimeout(() => {
    download.remove();
    URL.revokeObjectURL(objectUrl);
  }, OBJECT_URL_REVOKE_DELAY_MS);
}

export async function downloadMaterialQrPngs(
  materials: readonly MaterialQrPngSource[],
): Promise<void> {
  if (materials.length === 0) return;

  const files = await Promise.all(
    materials.map(async (material) => {
      const dataUrl = await QRCode.toDataURL(getMaterialQrUrl(material.id), {
        errorCorrectionLevel: 'M',
        margin: 4,
        width: 1024,
        color: { dark: '#111827', light: '#ffffff' },
      });
      return {
        filename: `${sanitizeQrFileStem(material.code, material.id)}-qr.png`,
        ...dataUrlToBytes(dataUrl),
      };
    }),
  );

  if (files.length === 1) {
    const file = files[0];
    triggerBlobDownload(
      new Blob([file.bytes], { type: file.mimeType }),
      file.filename,
    );
    return;
  }

  const zip = new JSZip();
  const usedNames = new Set<string>();
  for (const file of files) {
    zip.file(makeUniqueFileName(file.filename, usedNames), file.bytes, {
      binary: true,
    });
  }
  const zipBlob = await zip.generateAsync({
    type: 'blob',
    compression: 'STORE',
    mimeType: 'application/zip',
  });
  if (zipBlob.size === 0) {
    throw new Error('Generated ZIP file is empty.');
  }
  triggerBlobDownload(zipBlob, 'ma-qr-thiet-bi.zip');
}
