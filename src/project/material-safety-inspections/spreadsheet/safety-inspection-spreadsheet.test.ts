import fs from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import type { Material } from '@/project/materials/model/material';
import ExcelJS from 'exceljs';
import { describe, expect, it } from 'vitest';
import {
  readXlsxFile,
  SPREADSHEET_FIELD_MARKER,
  type SpreadsheetWorkbook,
} from '@/lib/spreadsheets/xlsx';
import type {
  MaterialSafetyInspectionType,
  SafetyInspection,
} from '../model/safety-inspection';
import {
  analyzeSafetyInspectionWorkbook,
  type SafetyInspectionFormLayout,
} from './safety-inspection-spreadsheet-common';
import { exportSafetyInspectionsWorkbook } from './safety-inspection-spreadsheet-export';
import {
  buildSafetyInspectionImportPreviewRows,
  parseSafetyInspectionWorkbook,
} from './safety-inspection-spreadsheet-import';

async function loadBundledTemplate(fileName: string) {
  const filePath = path.resolve(process.cwd(), 'public/templates', fileName);
  const buffer = await fs.readFile(filePath);
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const file = new File([buffer], fileName, {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const workbook = await readXlsxFile(file);
  return { blob, workbook };
}

function makeMaterial(overrides: Partial<Material> = {}): Material {
  const now = new Date('2026-12-01T00:00:00Z');
  return {
    id: 'mat-1',
    code: 'TB-0001',
    modelId: 'mod-1',
    modelSnapshot: {
      id: 'mod-1',
      code: 'M-DAY-01',
      name: 'Dây an toàn toàn thân',
      groupId: 'grp-1',
      description: '',
      externalCodes: [],
      linkedCodes: [],
      manufacturer: '3M',
      unit: 'Bộ',
      unitPriceDefault: null,
      requiresInspection: true,
      inspectionIntervalValue: 6,
      inspectionIntervalUnit: 'month',
      skipInitialInspection: false,
      useGroupSafetyInspectionChecklist: true,
      specifications: [],
      images: [],
      capturedAt: now,
    },
    modelImage: null,
    modelImages: [],
    useModelImages: true,
    placedIntoServiceDate: '2026-03-01',
    manufacturedDate: '2026-01-15',
    expiryDate: '2031-01-15',
    capitalSourceId: null,
    capitalSourceName: null,
    unitPriceOverride: null,
    modelSafetyInspectionConfig: {
      requiresInspection: true,
      inspectionIntervalValue: 6,
      inspectionIntervalUnit: 'month',
      skipInitialInspection: false,
      safetyInspectionChecklist: [],
    },
    inspectionSettingsOverrideEnabled: false,
    requiresInspectionOverride: null,
    inspectionIntervalValueOverride: null,
    inspectionIntervalUnitOverride: null,
    safetyInspectionChecklistOverrideEnabled: false,
    safetyInspectionChecklistOverride: null,
    nameOverride: null,
    descriptionOverride: null,
    images: [],
    specificationOverrides: {},
    specificationOverrideLabels: {},
    serialNumber: 'SN-DAY-001',
    linkedCodes: [],
    ownerPartyId: 'party-1',
    ownerSnapshot: {
      kind: 'eps',
      type: 'department',
      partyId: 'party-1',
      catalogPartyId: 'party-1',
      departmentId: 'dept-1',
      departmentCode: 'KTAT',
      departmentName: 'Phòng Kỹ thuật An toàn',
      teamId: null,
      teamCode: null,
      teamName: null,
      employeeId: null,
      employeeCode: null,
      employeeName: null,
      sourceType: null,
      sourceId: null,
      departmentSourceId: null,
      teamSourceId: null,
      employeeSourceId: null,
      externalOrganizationId: null,
      warehouseId: null,
      scopePartyId: 'party-1',
      code: 'KTAT',
      name: 'Phòng Kỹ thuật An toàn',
      representativeName: '',
      phone: '',
      email: '',
      capturedAt: now,
    },
    borrowerPartyId: null,
    borrowerSnapshot: null,
    condition: 'good',
    note: null,
    status: 'available',
    isActive: true,
    reservedHandoverId: null,
    reservationStatus: null,
    activeLoanHandoverId: null,
    version: 1,
    createdAt: now,
    updatedAt: now,
    publicSpecificationSettings: {},
    ...overrides,
  };
}

function makeInspection(
  overrides: Partial<SafetyInspection> = {},
): SafetyInspection {
  return {
    id: 'insp-1',
    code: 'PhieuKD-KDAT-0001',
    materialId: 'mat-1',
    inspectionTypeId: 'type-1',
    inspectionTypeName: 'Kiểm định an toàn',
    status: 'completed',
    inspectedAt: new Date(2026, 11, 17, 9, 30),
    inspectorUserId: 'user-1',
    inspectorName: 'Nguyễn Văn A',
    checklistResult: [
      {
        id: '11111111-1111-4111-8111-111111111111',
        name: 'Kiểm tra tổng thể bên ngoài',
        criteria: [
          {
            id: '22222222-2222-4222-8222-000000000001',
            content: 'Nhãn mác, mã hiệu, hạn sử dụng',
            detail: 'Còn nguyên tem nhãn và chưa quá hạn sử dụng',
            passed: true,
            note: 'Rõ nét',
          },
          {
            id: '22222222-2222-4222-8222-000000000002',
            content: 'Dây đai và đường chỉ khâu',
            detail: 'Không cắt, rách, sờn, đứt chỉ',
            passed: true,
            note: '',
          },
        ],
      },
      {
        id: '33333333-3333-4333-8333-333333333333',
        name: 'Kiểm tra móc khóa và thử tải',
        criteria: [
          {
            id: '44444444-4444-4444-8444-000000000001',
            content: 'Móc khóa an toàn',
            detail: 'Lò xo đàn hồi tốt, khóa tự đóng kín',
            passed: true,
            note: '',
          },
          {
            id: '44444444-4444-4444-8444-000000000002',
            content: 'Thử tải tĩnh',
            detail: 'Giữ tải theo quy định ≥ 3 phút, không biến dạng',
            passed: true,
            note: '',
          },
        ],
      },
    ],
    overallNote: 'Đủ điều kiện đưa vào sử dụng.',
    overallResult: 'passed',
    attachments: [],
    createdAt: new Date(2026, 11, 17, 9, 30),
    version: 1,
    ...overrides,
  };
}

describe('safety inspection standardized template & spreadsheets', () => {
  it('detects the single standardized checklist sheet in the bundled template', async () => {
    const { workbook } = await loadBundledTemplate('phieu-kiem-dinh-xuat.xlsx');
    expect(workbook.worksheets).toHaveLength(1);
    const layouts = analyzeSafetyInspectionWorkbook(workbook);
    expect(layouts).toHaveLength(1);

    const standard = layouts[0] as SafetyInspectionFormLayout;
    expect(standard.kind).toBe('form');
    expect(standard.worksheetName).toBe('Phiếu kiểm định');
    expect(standard.headers.manufactureExpiryDate).toBeDefined();
    expect(standard.headers.inspectionId?.row).toBe(7);
    expect(standard.headers.inspectionTypeName?.row).toBe(8);
    expect(standard.detailColumn).toBe(3);
    expect(standard.passedColumn).toBe(4);
    expect(standard.failedColumn).toBe(5);
    expect(standard.noteColumn).toBe(6);
    expect(standard.groupTemplateRow).toBe(14);
    expect(standard.criterionTemplateRows).toEqual([15, 16]);
    expect(standard.imageSlots).toHaveLength(3);
    expect(standard.conclusionRow).toBeDefined();
  });

  it('exports a single inspection expanding real groups & criteria and round-trips via import', async () => {
    const { blob, workbook } = await loadBundledTemplate(
      'phieu-kiem-dinh-xuat.xlsx',
    );
    const material = makeMaterial();
    const inspection = makeInspection();

    const exportedBlob = await exportSafetyInspectionsWorkbook({
      sourceBlob: blob,
      workbook,
      records: [{ inspection, material }],
      embedImages: false,
    });

    const exportedFile = new File(
      [await exportedBlob.arrayBuffer()],
      'exported.xlsx',
      { type: exportedBlob.type },
    );
    const exportedWb = await readXlsxFile(exportedFile);

    expect(exportedWb.worksheets).toHaveLength(1);
    const sheet = exportedWb.getWorksheet('Dây an toàn toàn thân')!;
    expect(sheet).toBeDefined();
    expect(sheet.getCell(1, 1).value).toBe(
      'PHIẾU KIỂM TRA VÀ KIỂM ĐỊNH - DÂY AN TOÀN TOÀN THÂN',
    );
    expect(sheet.getCell(6, 3).value).toBe('15/01/2026 - 15/01/2031');
    expect(sheet.getCell(7, 1).value).toBe('Mã phiếu');
    expect(sheet.getCell(7, 3).value).toBe('PhieuKD-KDAT-0001');
    expect(sheet.getCell(8, 1).value).toBe('Loại kiểm định');

    // Group 1 (row 14): STT=1 in A14, group name in B14; sub-items 1.1, 1.2 in A15, A16
    expect(sheet.getCell(14, 1).value).toBe(1);
    expect(sheet.getCell(14, 2).value).toBe('Kiểm tra tổng thể bên ngoài');
    expect(sheet.getCell(15, 1).value).toBe('1.1');
    expect(sheet.getCell(15, 2).value).toBe('Nhãn mác, mã hiệu, hạn sử dụng');
    expect(sheet.getCell(15, 3).value).toBe(
      'Còn nguyên tem nhãn và chưa quá hạn sử dụng',
    );
    expect(sheet.getCell(15, 4).value).toBe('X');
    expect(sheet.getCell(15, 6).value).toBe('Rõ nét');
    expect(sheet.getCell(16, 1).value).toBe('1.2');
    // Group 2 (row 17): STT=2 in A17, group name in B17; sub-items 2.1, 2.2 in A18, A19
    expect(sheet.getCell(17, 1).value).toBe(2);
    expect(sheet.getCell(17, 2).value).toBe('Kiểm tra móc khóa và thử tải');
    expect(sheet.getCell(18, 1).value).toBe('2.1');
    expect(sheet.getCell(19, 1).value).toBe('2.2');

    // Shifted footer ("HÌNH ẢNH THIẾT BỊ" moved down by +3 rows from row 18 to row 21)
    expect(sheet.getCell(21, 1).value).toBe('HÌNH ẢNH THIẾT BỊ');
    expect(sheet.getCell(25, 1).value).toBe('KẾT LUẬN');
    expect(sheet.getCell(25, 3).value).toBe('Đạt');
    expect(sheet.getCell(26, 1).value).toBe('Đủ điều kiện đưa vào sử dụng.');

    // Round-trip via import
    const parsed = parseSafetyInspectionWorkbook(
      'src-1',
      'exported.xlsx',
      exportedWb,
    );
    expect(parsed.errors).toEqual([]);
    expect(parsed.entries).toHaveLength(1);
    expect(parsed.entries[0]?.inspectionId).toBe('PhieuKD-KDAT-0001');

    const inspectionType: MaterialSafetyInspectionType = {
      typeId: 'type-1',
      typeName: 'Kiểm định an toàn',
      checklist: inspection.checklistResult.map((g) => ({
        id: g.id,
        name: g.name,
        criteria: g.criteria.map((c) => ({
          id: c.id,
          content: c.content,
          detail: c.detail,
        })),
      })),
      enabled: true,
      intervalValue: 6,
      intervalUnit: 'month',
      startsOn: null,
      dueDate: null,
      daysRemaining: null,
      lastInspectedAt: null,
      activeInspectionId: null,
      status: null,
      sourceKind: 'group',
      sourceId: 'grp-1',
    };

    const preview = buildSafetyInspectionImportPreviewRows({
      entries: parsed.entries,
      materials: [material],
      inspectionTypesByMaterialId: new Map([[material.id, [inspectionType]]]),
      fallbackInspectorName: 'Fallback',
      completeImmediately: true,
    });

    expect(preview).toHaveLength(1);
    expect(preview[0]?.isValid).toBe(true);
    expect(preview[0]?.evaluatedCount).toBe(4);
    expect(preview[0]?.overallResult).toBe('passed');
    expect(preview[0]?.checklistResult[0]?.criteria[0]?.detail).toBe(
      'Còn nguyên tem nhãn và chưa quá hạn sử dụng',
    );
    expect(preview[0]?.checklistResult[0]?.criteria[0]?.note).toBe('Rõ nét');
  });

  it('exports multiple inspections into separate cloned sheets and hides the blank template sheet', async () => {
    const { blob, workbook } = await loadBundledTemplate(
      'phieu-kiem-dinh-xuat.xlsx',
    );
    const mat1 = makeMaterial({
      id: 'mat-1',
      code: 'TB-001',
      nameOverride: 'Dây an toàn A',
    });
    const mat2 = makeMaterial({
      id: 'mat-2',
      code: 'TB-002',
      nameOverride: 'Ma ní Omega 5T',
      serialNumber: 'SN-002',
    });
    const insp1 = makeInspection({ id: 'insp-1', materialId: 'mat-1' });
    const insp2 = makeInspection({
      id: 'insp-2',
      materialId: 'mat-2',
      overallResult: 'failed',
      overallNote: 'Hỏng khóa đai',
    });
    insp2.checklistResult[1]!.criteria[0]!.passed = false;

    const exportedBlob = await exportSafetyInspectionsWorkbook({
      sourceBlob: blob,
      workbook,
      records: [
        { inspection: insp1, material: mat1 },
        { inspection: insp2, material: mat2 },
      ],
      embedImages: false,
    });

    const exportedFile = new File(
      [await exportedBlob.arrayBuffer()],
      'multi.xlsx',
      { type: exportedBlob.type },
    );
    const exportedWb = await readXlsxFile(exportedFile);
    const visibleSheets = exportedWb.worksheets.filter(
      (w) => w.state !== 'hidden',
    );
    expect(visibleSheets).toHaveLength(2);
    expect(visibleSheets[0]?.name).toBe('Dây an toàn A');
    expect(visibleSheets[1]?.name).toBe('Ma ní Omega 5T');

    const parsed = parseSafetyInspectionWorkbook(
      'src-multi',
      'multi.xlsx',
      exportedWb,
    );
    expect(parsed.entries).toHaveLength(2);
    expect(parsed.entries[1]?.conclusionResult).toBe('failed');
  });

  it('flags conflicting Đạt/Không đạt marks and skips completely blank sheets', async () => {
    const { blob } = await loadBundledTemplate('phieu-kiem-dinh-nhap.xlsx');
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(await blob.arrayBuffer());

    const ws = wb.getWorksheet('Phiếu kiểm định')!;
    ws.getCell('C3').value = 'TB-0001';
    ws.getCell('C8').value = 'Kiểm định an toàn';
    ws.getCell('C9').value = '17/12/2026';
    ws.getCell('C10').value = 'Trần Văn B';
    ws.getCell('D15').value = 'X';
    ws.getCell('E15').value = 'X';

    const buffer = await wb.xlsx.writeBuffer();
    const file = new File([buffer], 'conflict.xlsx', {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    const loaded = await readXlsxFile(file);
    const parsed = parseSafetyInspectionWorkbook('src-c', file.name, loaded);

    expect(parsed.entries).toHaveLength(1);
    expect(parsed.entries[0]?.checklistItems[0]?.hasConflict).toBe(true);

    const mat = makeMaterial();
    const inspType: MaterialSafetyInspectionType = {
      typeId: 'type-1',
      typeName: 'Kiểm định an toàn',
      checklist: [
        {
          id: '11111111-1111-4111-8111-111111111111',
          name: 'Nhóm 1',
          criteria: [
            {
              id: '22222222-2222-4222-8222-000000000001',
              content: 'Hạng mục kiểm định 1',
              detail: 'Chi tiết 1',
            },
          ],
        },
      ],
      enabled: true,
      intervalValue: 6,
      intervalUnit: 'month',
      startsOn: null,
      dueDate: null,
      daysRemaining: null,
      lastInspectedAt: null,
      activeInspectionId: null,
      status: null,
      sourceKind: 'group',
      sourceId: 'grp-1',
    };

    const preview = buildSafetyInspectionImportPreviewRows({
      entries: parsed.entries,
      materials: [mat],
      inspectionTypesByMaterialId: new Map([[mat.id, [inspType]]]),
      fallbackInspectorName: 'Fallback',
      completeImmediately: true,
    });

    expect(preview[0]?.isValid).toBe(false);
    expect(preview[0]?.error).toContain('cả Đạt và Không đạt');
  });

  it('supports custom tabular templates with __eps_field__:inspection.* markers', async () => {
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet('Phiếu');
    ws.getRow(1).values = [
      'Mã thiết bị',
      'Loại kiểm định',
      'Ngày kiểm tra',
      'Người kiểm tra',
      'Kết quả',
      'Ghi chú',
    ];
    ws.getRow(2).values = [
      `${SPREADSHEET_FIELD_MARKER}inspection.materialCode`,
      `${SPREADSHEET_FIELD_MARKER}inspection.inspectionTypeName`,
      `${SPREADSHEET_FIELD_MARKER}inspection.inspectedAt`,
      `${SPREADSHEET_FIELD_MARKER}inspection.inspectorName`,
      `${SPREADSHEET_FIELD_MARKER}inspection.overallResult`,
      `${SPREADSHEET_FIELD_MARKER}inspection.overallNote`,
    ];
    const buffer = await wb.xlsx.writeBuffer();
    const blob = new Blob([buffer], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    const file = new File([buffer], 'tabular.xlsx', {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    const loaded = (await readXlsxFile(file)) as SpreadsheetWorkbook;

    const mat = makeMaterial();
    const insp = makeInspection();
    const exportedBlob = await exportSafetyInspectionsWorkbook({
      sourceBlob: blob,
      workbook: loaded,
      records: [{ inspection: insp, material: mat }],
      embedImages: false,
    });

    const exportedFile = new File(
      [await exportedBlob.arrayBuffer()],
      'tabular-out.xlsx',
      { type: exportedBlob.type },
    );
    const exportedWb = await readXlsxFile(exportedFile);
    expect(exportedWb.getWorksheet('Phiếu')?.getRow(2).hidden).toBe(true);
    const parsed = parseSafetyInspectionWorkbook(
      'tab-1',
      'tabular-out.xlsx',
      exportedWb,
    );
    expect(parsed.entries).toHaveLength(1);
    expect(parsed.entries[0]?.materialIdentifier).toBe('TB-0001');
    expect(parsed.entries[0]?.conclusionResult).toBe('passed');
  });
});
