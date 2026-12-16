import { describe, expect, it } from 'vitest';
import {
  getHandoverQrScanUrl,
  parseMaterialQrPayload,
  parseMaterialScanInput,
} from './material-qr';

const SAMPLE_ID = '11111111-2222-4333-8444-555555555555';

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

  it('rejects unrelated URLs or arbitrary text in strict QR parser', () => {
    expect(parseMaterialQrPayload('https://google.com')).toBeNull();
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

  it('builds companion QR scan session URL', () => {
    expect(getHandoverQrScanUrl('abc123', 'https://eps.example.com/')).toBe(
      'https://eps.example.com/phieu-ban-giao/quet/abc123',
    );
  });
});
