import JSZip from 'jszip';
import QRCode from 'qrcode';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  downloadMaterialQrPngs,
  getHandoverQrScanUrl,
  getMaterialDetailUrl,
  getMaterialQrUrl,
  parseMaterialQrPayload,
  parseMaterialScanInput,
} from './material-qr';

const SAMPLE_ID = '11111111-2222-4333-8444-555555555555';

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('material-qr parsing', () => {
  it('parses full material QR URL with open=scan query', () => {
    expect(
      parseMaterialQrPayload(
        `https://eps.example.com/vat-tu/${SAMPLE_ID}?open=scan`,
      ),
    ).toEqual({
      kind: 'id',
      materialId: SAMPLE_ID,
    });
  });

  it('parses subpath-deployed material QR URLs such as GitHub Pages', () => {
    expect(
      parseMaterialQrPayload(
        `https://daint-vacom.github.io/EpsQRCode/vat-tu/${SAMPLE_ID}?open=scan`,
      ),
    ).toEqual({
      kind: 'id',
      materialId: SAMPLE_ID,
    });
    expect(parseMaterialQrPayload(`/EpsQRCode/vat-tu/${SAMPLE_ID}`)).toEqual({
      kind: 'id',
      materialId: SAMPLE_ID,
    });
  });

  it('parses relative material path and raw uppercase UUID', () => {
    expect(
      parseMaterialQrPayload(`/vat-tu/${SAMPLE_ID.toUpperCase()}`),
    ).toEqual({
      kind: 'id',
      materialId: SAMPLE_ID,
    });
    expect(parseMaterialQrPayload(SAMPLE_ID.toUpperCase())).toEqual({
      kind: 'id',
      materialId: SAMPLE_ID,
    });
  });

  it('rejects unrelated URLs or nested material action URLs in strict QR parser', () => {
    expect(parseMaterialQrPayload('https://google.com')).toBeNull();
    expect(
      parseMaterialQrPayload(
        `https://daint-vacom.github.io/EpsQRCode/vat-tu/${SAMPLE_ID}/chinh-sua`,
      ),
    ).toBeNull();
    expect(
      parseMaterialQrPayload(`https://eps.example.com/not-vat-tu/${SAMPLE_ID}`),
    ).toBeNull();
    expect(parseMaterialQrPayload('VT-0001')).toBeNull();
    expect(parseMaterialQrPayload('')).toBeNull();
  });

  it('accepts material codes in manual/barcode fallback input while rejecting unrelated URLs', () => {
    expect(parseMaterialScanInput('VT-0001')).toEqual({
      kind: 'code',
      code: 'VT-0001',
    });
    expect(
      parseMaterialScanInput(`https://eps.example.com/vat-tu/${SAMPLE_ID}`),
    ).toEqual({
      kind: 'id',
      materialId: SAMPLE_ID,
    });
    expect(parseMaterialScanInput('https://google.com/foo')).toBeNull();
  });

  it('builds URLs with root BASE_URL', () => {
    vi.stubEnv('BASE_URL', '/');

    expect(getMaterialDetailUrl(SAMPLE_ID, 'https://eps.example.com/')).toBe(
      `https://eps.example.com/thiet-bi/${SAMPLE_ID}`,
    );
    expect(getMaterialQrUrl(SAMPLE_ID, 'https://eps.example.com/')).toBe(
      `https://eps.example.com/thiet-bi/${SAMPLE_ID}?open=scan`,
    );
    expect(getHandoverQrScanUrl('abc123', 'https://eps.example.com/')).toBe(
      'https://eps.example.com/phieu-ban-giao/quet/abc123',
    );
  });

  it('preserves subpath BASE_URL for GitHub Pages deployments', () => {
    vi.stubEnv('BASE_URL', '/EpsQRCode/');

    expect(
      getMaterialDetailUrl(SAMPLE_ID, 'https://daint-vacom.github.io/'),
    ).toBe(`https://daint-vacom.github.io/EpsQRCode/thiet-bi/${SAMPLE_ID}`);
    expect(getMaterialQrUrl(SAMPLE_ID, 'https://daint-vacom.github.io')).toBe(
      `https://daint-vacom.github.io/EpsQRCode/thiet-bi/${SAMPLE_ID}?open=scan`,
    );
    expect(
      getHandoverQrScanUrl('abc123', 'https://daint-vacom.github.io'),
    ).toBe(
      'https://daint-vacom.github.io/EpsQRCode/phieu-ban-giao/quet/abc123',
    );
  });
});

describe('downloadMaterialQrPngs', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('downloads a single PNG directly when only one material is selected', async () => {
    const fakePng = 'data:image/png;base64,iVBORw0KGgo=';
    vi.spyOn(QRCode, 'toDataURL').mockResolvedValue(fakePng as never);
    const downloads: Array<{ filename: string; blob: Blob }> = [];
    vi.spyOn(URL, 'createObjectURL').mockImplementation((blob) => {
      downloads.push({ filename: '', blob: blob as Blob });
      return `blob:mock-${downloads.length}`;
    });
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
    const clickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(function (this: HTMLAnchorElement) {
        downloads[downloads.length - 1].filename = this.download;
      });

    await downloadMaterialQrPngs([{ id: SAMPLE_ID, code: 'TB-001' }]);

    expect(clickSpy).toHaveBeenCalledTimes(1);
    expect(downloads).toHaveLength(1);
    expect(downloads[0].filename).toBe('TB-001-qr.png');
    expect(downloads[0].blob.type).toBe('image/png');
  });

  it('bundles multiple QR PNGs into a single zip with sanitized unique filenames', async () => {
    const fakePng = 'data:image/png;base64,iVBORw0KGgo=';
    vi.spyOn(QRCode, 'toDataURL').mockResolvedValue(fakePng as never);
    const downloads: Array<{ filename: string; blob: Blob }> = [];
    vi.spyOn(URL, 'createObjectURL').mockImplementation((blob) => {
      downloads.push({ filename: '', blob: blob as Blob });
      return `blob:mock-${downloads.length}`;
    });
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
    const clickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(function (this: HTMLAnchorElement) {
        downloads[downloads.length - 1].filename = this.download;
      });

    await downloadMaterialQrPngs([
      { id: 'id-1', code: 'TB/01' },
      { id: 'id-2', code: 'TB/01' },
      { id: 'id-3', code: '   ' },
    ]);

    expect(clickSpy).toHaveBeenCalledTimes(1);
    expect(downloads).toHaveLength(1);
    expect(downloads[0].filename).toBe('ma-qr-thiet-bi.zip');

    const zip = await JSZip.loadAsync(await downloads[0].blob.arrayBuffer());
    expect(Object.keys(zip.files).sort()).toEqual([
      'TB-01-qr (2).png',
      'TB-01-qr.png',
      'id-3-qr.png',
    ]);
  });
});
