import { afterEach, describe, expect, it, vi } from 'vitest';
import {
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
