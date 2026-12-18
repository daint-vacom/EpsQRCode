import fs from 'node:fs/promises';
import path from 'node:path';
import ExcelJS from 'exceljs';

const THIN_BORDER = {
  top: { style: 'thin', color: { argb: 'FFBFBFBF' } },
  left: { style: 'thin', color: { argb: 'FFBFBFBF' } },
  bottom: { style: 'thin', color: { argb: 'FFBFBFBF' } },
  right: { style: 'thin', color: { argb: 'FFBFBFBF' } },
};

const FONT_NAME = 'Times New Roman';

function fill(argb) {
  return { type: 'pattern', pattern: 'solid', fgColor: { argb } };
}

function applyRowBorder(ws, rowNumber, fromCol = 1, toCol = 6) {
  for (let c = fromCol; c <= toCol; c += 1) {
    ws.getCell(rowNumber, c).border = THIN_BORDER;
  }
}

function buildStandardSheet(wb) {
  const ws = wb.addWorksheet('Phiếu kiểm định', {
    pageSetup: {
      paperSize: 9,
      orientation: 'portrait',
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 1,
      margins: {
        left: 0.4,
        right: 0.4,
        top: 0.4,
        bottom: 0.4,
        header: 0.2,
        footer: 0.2,
      },
    },
  });

  ws.columns = [
    { width: 7 },
    { width: 32 },
    { width: 42 },
    { width: 11 },
    { width: 12 },
    { width: 24 },
  ];

  // Row 1: Title
  ws.mergeCells('A1:F1');
  const titleCell = ws.getCell('A1');
  titleCell.value = 'PHIẾU KIỂM TRA VÀ KIỂM ĐỊNH THIẾT BỊ';
  titleCell.font = { name: FONT_NAME, size: 14, bold: true };
  titleCell.alignment = { horizontal: 'center', vertical: 'middle' };
  ws.getRow(1).height = 28;
  ws.getRow(2).height = 8;

  // Rows 3-11: Equipment & inspection info
  const infoRows = [
    { label: 'Tên thiết bị / mã nhận dạng', kind: 'input' },
    { label: 'Số chế tạo / số seri', kind: 'input' },
    { label: 'Nhà sản xuất / model', kind: 'input' },
    { label: 'Ngày sản xuất / hạn sử dụng', kind: 'input' },
    { label: 'Mã phiếu', kind: 'input' },
    { label: 'Loại kiểm định', kind: 'input' },
    { label: 'Ngày kiểm tra', kind: 'dateInput' },
    { label: 'Người kiểm tra', kind: 'input' },
    { label: 'Đơn vị sử dụng', kind: 'input' },
  ];

  let row = 3;
  for (const info of infoRows) {
    ws.mergeCells(`A${row}:B${row}`);
    ws.mergeCells(`C${row}:F${row}`);
    const labelCell = ws.getCell(`A${row}`);
    labelCell.value = info.label;
    labelCell.font = { name: FONT_NAME, size: 11, bold: true };
    labelCell.alignment = { horizontal: 'left', vertical: 'middle' };

    const valueCell = ws.getCell(`C${row}`);
    valueCell.fill = fill('FFFFF9E5');
    valueCell.alignment = { horizontal: 'left', vertical: 'middle' };
    if (info.kind === 'dateInput') {
      valueCell.numFmt = 'dd/mm/yyyy';
    }
    valueCell.font = { name: FONT_NAME, size: 11 };

    applyRowBorder(ws, row);
    ws.getRow(row).height = 20;
    row += 1;
  }

  // Row 11: Spacer
  ws.getRow(row).height = 8;
  row += 1;

  // Row 12: Checklist table header
  const tableHeaderRow = row;
  const headers = [
    'STT',
    'Hạng mục kiểm định',
    'Nội dung chi tiết',
    'Đạt',
    'Không đạt',
    'Ghi chú',
  ];
  headers.forEach((header, idx) => {
    const cell = ws.getCell(tableHeaderRow, idx + 1);
    cell.value = header;
    cell.font = {
      name: FONT_NAME,
      size: 11,
      bold: true,
      color: { argb: 'FFFFFFFF' },
    };
    cell.fill = fill('FFE97132');
    cell.alignment = {
      horizontal: 'center',
      vertical: 'middle',
      wrapText: true,
    };
    cell.border = THIN_BORDER;
  });
  ws.getRow(tableHeaderRow).height = 24;
  row += 1;

  // Row 13: Template group banner row (STT in col A, group name merged B:F)
  ws.mergeCells(`B${row}:F${row}`);
  const groupNumCell = ws.getCell(`A${row}`);
  groupNumCell.value = 1;
  groupNumCell.font = { name: FONT_NAME, size: 11, bold: true };
  groupNumCell.fill = fill('FFD6E4F0');
  groupNumCell.alignment = { horizontal: 'center', vertical: 'middle' };

  const groupCell = ws.getCell(`B${row}`);
  groupCell.value = 'NHÓM NỘI DUNG KIỂM ĐỊNH';
  groupCell.font = { name: FONT_NAME, size: 11, bold: true };
  groupCell.fill = fill('FFD6E4F0');
  groupCell.alignment = { horizontal: 'left', vertical: 'middle' };
  applyRowBorder(ws, row);
  ws.getRow(row).height = 20;
  row += 1;

  // Rows 14-15: Alternating template criterion rows (cloned & replaced by actual criteria on export)
  const sampleCriteria = [
    {
      stt: '1.1',
      name: 'Hạng mục kiểm định 1',
      detail: 'Nội dung chi tiết / tiêu chuẩn kiểm tra',
      alt: true,
    },
    {
      stt: '1.2',
      name: 'Hạng mục kiểm định 2',
      detail: 'Nội dung chi tiết / tiêu chuẩn kiểm tra',
      alt: false,
    },
  ];
  for (const item of sampleCriteria) {
    const c1 = ws.getCell(row, 1);
    const c2 = ws.getCell(row, 2);
    const c3 = ws.getCell(row, 3);
    const c4 = ws.getCell(row, 4);
    const c5 = ws.getCell(row, 5);
    const c6 = ws.getCell(row, 6);

    c1.value = item.stt;
    c2.value = item.name;
    c3.value = item.detail;

    c1.alignment = { horizontal: 'center', vertical: 'middle' };
    c2.alignment = { horizontal: 'left', vertical: 'middle', wrapText: true };
    c3.alignment = { horizontal: 'left', vertical: 'middle', wrapText: true };
    c4.alignment = { horizontal: 'center', vertical: 'middle' };
    c5.alignment = { horizontal: 'center', vertical: 'middle' };
    c6.alignment = { horizontal: 'left', vertical: 'middle', wrapText: true };

    [c1, c2, c3, c4, c5, c6].forEach((cell) => {
      cell.font = { name: FONT_NAME, size: 10.5 };
      cell.border = THIN_BORDER;
    });
    if (item.alt) {
      [c1, c2, c3].forEach((cell) => {
        cell.fill = fill('FFF2F6FA');
      });
    }
    ws.getRow(row).height = 24;
    row += 1;
  }

  // Row 16: Spacer
  ws.getRow(row).height = 8;
  row += 1;

  // Row 17: HÌNH ẢNH THIẾT BỊ
  ws.mergeCells(`A${row}:F${row}`);
  const imagesTitleCell = ws.getCell(`A${row}`);
  imagesTitleCell.value = 'HÌNH ẢNH THIẾT BỊ';
  imagesTitleCell.font = { name: FONT_NAME, size: 11, bold: true };
  imagesTitleCell.fill = fill('FFD6E4F0');
  imagesTitleCell.alignment = { horizontal: 'left', vertical: 'middle' };
  applyRowBorder(ws, row);
  ws.getRow(row).height = 20;
  row += 1;

  // Row 18: Image slots
  ws.mergeCells(`A${row}:B${row}`);
  ws.mergeCells(`D${row}:F${row}`);
  [ws.getCell(`A${row}`), ws.getCell(`C${row}`), ws.getCell(`D${row}`)].forEach(
    (cell) => {
      cell.value = '(Chèn ảnh)';
      cell.font = {
        name: FONT_NAME,
        size: 10,
        italic: true,
        color: { argb: 'FF808080' },
      };
      cell.alignment = { horizontal: 'center', vertical: 'middle' };
    },
  );
  applyRowBorder(ws, row);
  ws.getRow(row).height = 90;
  row += 1;

  // Row 19: Image captions
  ws.mergeCells(`A${row}:B${row}`);
  ws.mergeCells(`D${row}:F${row}`);
  [
    { cell: ws.getCell(`A${row}`), text: 'Ảnh 1: Tổng thể thiết bị' },
    {
      cell: ws.getCell(`C${row}`),
      text: 'Ảnh 2: Nhãn / mã nhận dạng (số seri)',
    },
    { cell: ws.getCell(`D${row}`), text: 'Ảnh 3: Ghi nhận kiểm định' },
  ].forEach(({ cell, text }) => {
    cell.value = text;
    cell.font = { name: FONT_NAME, size: 9.5, italic: true };
    cell.fill = fill('FFF2F2F2');
    cell.alignment = {
      horizontal: 'center',
      vertical: 'middle',
      wrapText: true,
    };
  });
  applyRowBorder(ws, row);
  ws.getRow(row).height = 20;
  row += 1;

  // Row 20: Spacer
  ws.getRow(row).height = 8;
  row += 1;

  // Row 21-22: KẾT LUẬN
  ws.mergeCells(`A${row}:B${row}`);
  const conclusionLabel = ws.getCell(`A${row}`);
  conclusionLabel.value = 'KẾT LUẬN';
  conclusionLabel.font = { name: FONT_NAME, size: 11, bold: true };
  conclusionLabel.alignment = { horizontal: 'left', vertical: 'middle' };
  for (let c = 3; c <= 6; c += 1) {
    const cell = ws.getCell(row, c);
    cell.font = { name: FONT_NAME, size: 11, bold: true };
    cell.alignment = { horizontal: 'left', vertical: 'middle' };
  }
  applyRowBorder(ws, row);
  ws.getRow(row).height = 22;
  row += 1;

  ws.mergeCells(`A${row}:F${row}`);
  const conclusionBody = ws.getCell(`A${row}`);
  conclusionBody.font = { name: FONT_NAME, size: 10.5 };
  conclusionBody.alignment = {
    horizontal: 'left',
    vertical: 'top',
    wrapText: true,
  };
  applyRowBorder(ws, row);
  ws.getRow(row).height = 36;
  row += 1;

  // Row 23: Spacer
  ws.getRow(row).height = 10;
  row += 1;

  // Rows 24-25: Signature
  ws.mergeCells(`A${row}:C${row}`);
  ws.mergeCells(`D${row}:F${row}`);
  const sigTitle = ws.getCell(`D${row}`);
  sigTitle.value = 'NGƯỜI KIỂM TRA';
  sigTitle.font = { name: FONT_NAME, size: 11, bold: true };
  sigTitle.alignment = { horizontal: 'center', vertical: 'middle' };
  ws.getRow(row).height = 20;
  row += 1;

  ws.mergeCells(`A${row}:C${row}`);
  ws.mergeCells(`D${row}:F${row}`);
  const sigSubtitle = ws.getCell(`D${row}`);
  sigSubtitle.value = '(Ký, ghi rõ họ tên)';
  sigSubtitle.font = { name: FONT_NAME, size: 10, italic: true };
  sigSubtitle.alignment = { horizontal: 'center', vertical: 'middle' };
  ws.getRow(row).height = 18;
}

async function main() {
  const templatesDir = path.resolve(process.cwd(), 'public/templates');
  await fs.mkdir(templatesDir, { recursive: true });
  const wb = new ExcelJS.Workbook();
  wb.creator = 'EPS QRCode';
  wb.created = new Date('2026-12-17T00:00:00Z');
  buildStandardSheet(wb);

  const buffer = await wb.xlsx.writeBuffer();
  await fs.writeFile(
    path.join(templatesDir, 'phieu-kiem-dinh-nhap.xlsx'),
    Buffer.from(buffer),
  );
  await fs.writeFile(
    path.join(templatesDir, 'phieu-kiem-dinh-xuat.xlsx'),
    Buffer.from(buffer),
  );
  console.log('Generated standardized 1-sheet safety inspection Excel templates.');
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
