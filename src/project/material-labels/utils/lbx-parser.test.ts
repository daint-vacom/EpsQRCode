import type { MaterialGroup } from '@/project/material-groups/model/material-group';
import type { Material } from '@/project/materials/model/material';
import JSZip from 'jszip';
import { describe, expect, it } from 'vitest';
import type { MaterialLabelTemplate } from '../model/material-label-template';
import {
  createSampleBrotherLbxFile,
  parseLbxArchive,
  parseLbxUnitToMm,
  snapBrotherTapeWidthMm,
} from './lbx-parser';
import { renderLbxSchemaToSvg } from './lbx-preview-svg';
import {
  createSamplePreviewMaterial,
  getMaterialBindingValue,
  resolveLabelTemplateRecommendation,
  resolvePrintPayloadFields,
} from './material-label-bindings';

function makeMaterial(
  id: string,
  groupId: string | null,
  assetType: Material['assetType'] = null,
): Material {
  const base = createSamplePreviewMaterial(id);
  return {
    ...base,
    id,
    code: `VT-${id}`,
    assetType,
    modelSnapshot: {
      ...base.modelSnapshot,
      groupId,
    },
  };
}

function makeGroup(
  id: string,
  parentId: string | null,
  recommendedLabelTemplateIds: string[] = [],
  defaultLabelTemplateId: string | null = null,
): MaterialGroup {
  return {
    id,
    code: id,
    name: id,
    parentId,
    description: '',
    specifications: [],
    recommendedLabelTemplateIds,
    defaultLabelTemplateId,
    isActive: true,
    createdAt: new Date(),
    updatedAt: new Date(),
  };
}

function makeTemplate(
  id: string,
  overrides: Partial<MaterialLabelTemplate> = {},
): MaterialLabelTemplate {
  return {
    id,
    name: id,
    description: null,
    widthMm: 79,
    heightMm: 24,
    tapeWidthMm: 24,
    lbxStoragePath: 'templates/sample.lbx',
    lbxFileName: 'sample.lbx',
    lbxFileHash: 'hash-1',
    lbxFileSize: 1024,
    lbxSchema: {
      version: 1,
      paperWidthMm: 79,
      paperHeightMm: 24,
      orientation: 'landscape',
      objects: [],
      mappings: [],
    },
    isDefault: false,
    isActive: true,
    recommendedAssetTypes: [],
    defaultAssetTypes: [],
    recommendedGroupIds: [],
    defaultGroupIds: [],
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  };
}

describe('lbx-parser and SVG preview', () => {
  it('converts LBX units to millimeters and snaps standard Brother tape widths', () => {
    expect(parseLbxUnitToMm('68.03pt')).toBeCloseTo(24, 1);
    expect(parseLbxUnitToMm('79mm')).toBe(79);
    expect(parseLbxUnitToMm('1in')).toBe(25.4);
    expect(snapBrotherTapeWidthMm(23.8)).toBe(24);
    expect(snapBrotherTapeWidthMm(18.1)).toBe(18);
  });

  it('parses a Brother P-touch .lbx archive, infers field mappings, and renders SVG preview', async () => {
    const file = await createSampleBrotherLbxFile('24mm-standard');
    const parsed = await parseLbxArchive(await file.arrayBuffer());

    expect(parsed.widthMm).toBeCloseTo(79, 0);
    expect(parsed.heightMm).toBeCloseTo(24, 0);
    expect(parsed.tapeWidthMm).toBe(24);
    expect(parsed.fileHash.length).toBeGreaterThanOrEqual(16);

    const mappingByName = new Map(
      parsed.schema.mappings.map((item) => [item.objectName, item.binding]),
    );
    expect(mappingByName.get('qr_code')).toBe('qrUrl');
    expect(mappingByName.get('material_name')).toBe('name');
    expect(mappingByName.get('material_code')).toBe('code');
    expect(mappingByName.get('serial_number')).toBe('serialNumber');
    expect(mappingByName.get('owner_name')).toBe('ownerName');

    const material = createSamplePreviewMaterial('mat-123');
    const payload = resolvePrintPayloadFields(parsed.schema.mappings, material);
    expect(payload.textFields.material_code).toBe(material.code);
    expect(payload.barcodeFields.qr_code).toContain('mat-123');

    const svg = await renderLbxSchemaToSvg(parsed.schema, material);
    expect(svg).toContain('<svg');
    expect(svg).toContain(material.code);
    expect(svg).toContain('data:image/png;base64,');
  });

  it('rejects non-zip files cleanly', async () => {
    const invalid = new TextEncoder().encode('not a zip file');
    await expect(parseLbxArchive(invalid)).rejects.toThrow(/\.lbx/i);
  });

  it('parses P-touch Editor 6 table:table cells, keeps label captions static, auto-maps value cells, and renders grid in SVG', async () => {
    const tableXml = `<?xml version="1.0" encoding="UTF-8"?>
<pt:document xmlns:pt="http://schemas.brother.info/ptouch/2007/lbx/main"
             xmlns:style="http://schemas.brother.info/ptouch/2007/lbx/style"
             xmlns:text="http://schemas.brother.info/ptouch/2007/lbx/text"
             xmlns:barcode="http://schemas.brother.info/ptouch/2007/lbx/barcode"
             xmlns:table="http://schemas.brother.info/ptouch/2007/lbx/table"
             version="1.11" generator="P-touch Editor 6.13.0.0 Windows">
  <pt:body currentSheet="1">
    <style:sheet name="1">
      <style:paper width="68pt" height="199.2pt" orientation="landscape" />
      <pt:objects>
        <barcode:barcode>
          <pt:objectStyle x="6.3pt" y="11.7pt" width="32.8pt" height="32.8pt" angle="0">
            <pt:expanded objectName="" ID="0" lock="0" />
          </pt:objectStyle>
          <barcode:barcodeStyle protocol="QRCODE" />
          <pt:data>https://example/sample</pt:data>
        </barcode:barcode>
        <text:text>
          <pt:objectStyle x="8.4pt" y="44.5pt" width="28.6pt" height="7.7pt" angle="0">
            <pt:expanded objectName="Text5" ID="2" lock="0" />
          </pt:objectStyle>
          <text:ptFontInfo><text:logFont name="Times New Roman" weight="700" /><text:fontExt size="5.4pt" /></text:ptFontInfo>
          <pt:data>TB-01206-012</pt:data>
        </text:text>
        <table:table>
          <pt:objectStyle x="40.1pt" y="11.7pt" width="151.7pt" height="40.5pt" angle="0">
            <pt:pen style="NULL" widthX="0.3pt" color="#000000" />
            <pt:expanded objectName="Table19" ID="0" lock="2" />
          </pt:objectStyle>
          <table:tableStyle row="4" column="3" />
          <table:gridPosition x="0pt 48.4pt 55pt 151.2pt" y="0pt 10.7pt 20.1pt 29.9pt 40pt" />
          <table:cells>
            <table:cell addressX="1" addressY="1"><text:text><pt:objectStyle x="41.6pt" y="13.2pt" width="45.9pt" height="8.2pt" angle="0"><pt:expanded objectName="Text21" /></pt:objectStyle><pt:data>Tên thiết bị</pt:data></text:text></table:cell>
            <table:cell addressX="2" addressY="1"><text:text><pt:objectStyle x="90pt" y="13.2pt" width="4.1pt" height="8.2pt" angle="0"><pt:expanded objectName="Text26" /></pt:objectStyle><pt:data>:</pt:data></text:text></table:cell>
            <table:cell addressX="3" addressY="1"><text:text><pt:objectStyle x="96.6pt" y="13.2pt" width="93.7pt" height="8.2pt" angle="0"><pt:expanded objectName="Text30" /></pt:objectStyle><pt:data>Bộ kìm bấm cos</pt:data></text:text></table:cell>
            <table:cell addressX="1" addressY="2"><text:text><pt:objectStyle x="41.6pt" y="22.8pt" width="45.9pt" height="8.2pt" angle="0"><pt:expanded objectName="Text23" /></pt:objectStyle><pt:data>PX/Phòng quản lý</pt:data></text:text></table:cell>
            <table:cell addressX="2" addressY="2"><text:text><pt:objectStyle x="90pt" y="22.8pt" width="4.1pt" height="8.2pt" angle="0"><pt:expanded objectName="Text27" /></pt:objectStyle><pt:data>:</pt:data></text:text></table:cell>
            <table:cell addressX="3" addressY="2"><text:text><pt:objectStyle x="96.6pt" y="22.8pt" width="93.7pt" height="8.2pt" angle="0"><pt:expanded objectName="Text31" /></pt:objectStyle><pt:data>P.HC-LĐ</pt:data></text:text></table:cell>
            <table:cell addressX="1" addressY="3"><text:text><pt:objectStyle x="41.6pt" y="32.4pt" width="45.9pt" height="8.2pt" angle="0"><pt:expanded objectName="Text24" /></pt:objectStyle><pt:data>Ngày đưa vào SD</pt:data></text:text></table:cell>
            <table:cell addressX="2" addressY="3"><text:text><pt:objectStyle x="90pt" y="32.4pt" width="4.1pt" height="8.2pt" angle="0"><pt:expanded objectName="Text28" /></pt:objectStyle><pt:data>:</pt:data></text:text></table:cell>
            <table:cell addressX="3" addressY="3"><text:text><pt:objectStyle x="96.6pt" y="32.4pt" width="93.7pt" height="8.2pt" angle="0"><pt:expanded objectName="Text32" /></pt:objectStyle><pt:data>01/01/2026</pt:data></text:text></table:cell>
            <table:cell addressX="1" addressY="4"><text:text><pt:objectStyle x="41.6pt" y="42pt" width="45.9pt" height="8.2pt" angle="0"><pt:expanded objectName="Text25" /></pt:objectStyle><pt:data>Hạn kiểm định AT</pt:data></text:text></table:cell>
            <table:cell addressX="2" addressY="4"><text:text><pt:objectStyle x="90pt" y="42pt" width="4.1pt" height="8.2pt" angle="0"><pt:expanded objectName="Text29" /></pt:objectStyle><pt:data>:</pt:data></text:text></table:cell>
            <table:cell addressX="3" addressY="4"><text:text><pt:objectStyle x="96.6pt" y="42pt" width="93.7pt" height="8.2pt" angle="0"><pt:expanded objectName="Text33" /></pt:objectStyle><pt:data>01/06/2026</pt:data></text:text></table:cell>
          </table:cells>
        </table:table>
      </pt:objects>
    </style:sheet>
  </pt:body>
</pt:document>`;

    const zip = new JSZip();
    zip.file('label.xml', tableXml);
    const parsed = await parseLbxArchive(
      await zip.generateAsync({ type: 'uint8array' }),
    );

    const map = new Map(
      parsed.schema.mappings.map((item) => [item.objectName, item.binding]),
    );
    expect(map.get('QRCode1')).toBe('qrUrl');
    expect(map.get('Text5')).toBe('code');
    expect(map.get('Text21')).toBe('static');
    expect(map.get('Text26')).toBe('static');
    expect(map.get('Text30')).toBe('name');
    expect(map.get('Text23')).toBe('static');
    expect(map.get('Text31')).toBe('ownerName');
    expect(map.get('Text24')).toBe('static');
    expect(map.get('Text32')).toBe('placedIntoServiceDate');
    expect(map.get('Text25')).toBe('static');
    expect(map.get('Text33')).toBe('expiryDate');

    const material = createSamplePreviewMaterial('mat-table-1');
    const svg = await renderLbxSchemaToSvg(parsed.schema, material);
    expect(svg).not.toContain('<line ');
    expect(svg).toContain('Tên thiết bị');
    expect(svg).toContain(material.modelSnapshot.name);
    expect(svg).toContain('01/01/2026');
    expect(svg).toContain('01/06/2026');
  });
});

describe('material-label-bindings assetType and recommendation', () => {
  it('resolves dynamic codeLabel binding by assetType', () => {
    expect(
      getMaterialBindingValue(
        makeMaterial('1', null, 'fixed_asset'),
        'codeLabel',
      ),
    ).toBe('Mã TSCĐ');
    expect(
      getMaterialBindingValue(
        makeMaterial('2', null, 'tool_equipment'),
        'codeLabel',
      ),
    ).toBe('Mã CCDC');
    expect(
      getMaterialBindingValue(makeMaterial('3', null, null), 'codeLabel'),
    ).toBe('Mã thiết bị');
  });

  it('inherits group recommendations and narrows by material assetType', () => {
    const groups = [
      makeGroup('root', null, ['tpl-tscd', 'tpl-ccdc'], 'tpl-tscd'),
      makeGroup('child', 'root'),
    ];
    const templates = [
      makeTemplate('tpl-global', { isDefault: true }),
      makeTemplate('tpl-tscd', {
        recommendedAssetTypes: ['fixed_asset'],
        defaultAssetTypes: ['fixed_asset'],
      }),
      makeTemplate('tpl-ccdc', {
        recommendedAssetTypes: ['tool_equipment'],
        defaultAssetTypes: ['tool_equipment'],
      }),
    ];

    const forTscd = resolveLabelTemplateRecommendation(
      [makeMaterial('m1', 'child', 'fixed_asset')],
      groups,
      templates,
    );
    expect([...forTscd.recommendedTemplateIds]).toEqual(['tpl-tscd']);
    expect(forTscd.defaultTemplateId).toBe('tpl-tscd');

    const forCcdc = resolveLabelTemplateRecommendation(
      [makeMaterial('m2', 'child', 'tool_equipment')],
      groups,
      templates,
    );
    expect([...forCcdc.recommendedTemplateIds]).toEqual(['tpl-ccdc']);
    expect(forCcdc.defaultTemplateId).toBe('tpl-ccdc');
  });

  it('falls back to assetType default when group has no recommendation', () => {
    const templates = [
      makeTemplate('tpl-global', { isDefault: true }),
      makeTemplate('tpl-ccdc', {
        recommendedAssetTypes: ['tool_equipment'],
        defaultAssetTypes: ['tool_equipment'],
      }),
    ];

    const result = resolveLabelTemplateRecommendation(
      [makeMaterial('m1', 'unknown-group', 'tool_equipment')],
      [],
      templates,
    );
    expect(result.defaultTemplateId).toBe('tpl-ccdc');
  });
});
