from __future__ import annotations

import posixpath
import re
import shutil
import zipfile
from pathlib import Path

from docx import Document
from docx.enum.table import WD_CELL_VERTICAL_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.opc.constants import RELATIONSHIP_TYPE as RT
from docx.shared import Inches, Pt, RGBColor
from lxml import etree


ROOT = Path(r"C:\Users\PC\Vacom\EPS\EpsQRCode")
SOURCE = Path(r"C:\Users\PC\Vacom\EPS\PLEpsClient\docs\guide\Cam-nang-EPS-Training.docx")
WORK = ROOT / ".tmp" / "epsqrcode-guide-work"
OUT_DIR = ROOT / "docs" / "guide"
OUT = OUT_DIR / "Cam-nang-su-dung-EpsQRCode-ban-xem-truoc.docx"
SCREENSHOTS = WORK
UPDATED_HEADER_IMAGE = Path(r"C:\Users\PC\.codex\generated_images\01a27245-f21d-77e1-9f62-48cfe46f8ce4\exec-3d30671f-0e86-4a43-aa1e-aa60981c5111.png")

NAVY = "082C58"
BLUE = "0759B8"
MID_BLUE = "4F81BD"
PALE_BLUE = "EAF2F8"
ROW_BLUE = "F4F8FC"
GRID = "D2DFEC"
TEXT = "20364E"


def set_cell_shading(cell, fill: str) -> None:
    tc_pr = cell._tc.get_or_add_tcPr()
    shd = tc_pr.find(qn("w:shd"))
    if shd is None:
        shd = OxmlElement("w:shd")
        tc_pr.append(shd)
    shd.set(qn("w:fill"), fill)
    shd.set(qn("w:val"), "clear")


def set_cell_margins(cell, top=90, start=115, bottom=90, end=115) -> None:
    tc = cell._tc
    tc_pr = tc.get_or_add_tcPr()
    margins = tc_pr.first_child_found_in("w:tcMar")
    if margins is None:
        margins = OxmlElement("w:tcMar")
        tc_pr.append(margins)
    for edge, value in (("top", top), ("start", start), ("bottom", bottom), ("end", end)):
        tag = f"w:{edge}"
        node = margins.find(qn(tag))
        if node is None:
            node = OxmlElement(tag)
            margins.append(node)
        node.set(qn("w:w"), str(value))
        node.set(qn("w:type"), "dxa")


def set_cell_border(cell, color=GRID, size="5") -> None:
    tc_pr = cell._tc.get_or_add_tcPr()
    borders = tc_pr.first_child_found_in("w:tcBorders")
    if borders is None:
        borders = OxmlElement("w:tcBorders")
        tc_pr.append(borders)
    for edge in ("top", "left", "bottom", "right", "insideH", "insideV"):
        tag = f"w:{edge}"
        node = borders.find(qn(tag))
        if node is None:
            node = OxmlElement(tag)
            borders.append(node)
        node.set(qn("w:val"), "single")
        node.set(qn("w:sz"), size)
        node.set(qn("w:space"), "0")
        node.set(qn("w:color"), color)


def set_row_no_split(row) -> None:
    tr_pr = row._tr.get_or_add_trPr()
    if tr_pr.find(qn("w:cantSplit")) is None:
        tr_pr.append(OxmlElement("w:cantSplit"))


def repeat_table_header(row) -> None:
    tr_pr = row._tr.get_or_add_trPr()
    marker = OxmlElement("w:tblHeader")
    marker.set(qn("w:val"), "true")
    tr_pr.append(marker)


def format_cell(cell, text, *, header=False, alternate=False, size=10.2, bold=False, color=None):
    cell.vertical_alignment = WD_CELL_VERTICAL_ALIGNMENT.CENTER
    set_cell_margins(cell)
    set_cell_border(cell, color="FFFFFF" if header else GRID, size="5")
    if header:
        set_cell_shading(cell, NAVY)
    elif alternate:
        set_cell_shading(cell, ROW_BLUE)
    p = cell.paragraphs[0]
    p.clear()
    p.paragraph_format.space_before = Pt(0)
    p.paragraph_format.space_after = Pt(0)
    p.paragraph_format.line_spacing = 1.12
    run = p.add_run(str(text))
    run.font.name = "Arial"
    run.font.size = Pt(size)
    run.font.bold = header or bold
    run.font.color.rgb = RGBColor.from_string("FFFFFF" if header else (color or TEXT))
    return p


def new_table(doc, headers, rows, widths):
    table = doc.add_table(rows=1, cols=len(headers))
    table.style = "Normal Table"
    table.autofit = False
    for idx, width in enumerate(widths):
        table.columns[idx].width = Inches(width)
    for idx, heading in enumerate(headers):
        cell = table.rows[0].cells[idx]
        cell.width = Inches(widths[idx])
        format_cell(cell, heading, header=True, size=10.2)
    repeat_table_header(table.rows[0])
    set_row_no_split(table.rows[0])
    for ridx, values in enumerate(rows):
        row = table.add_row()
        set_row_no_split(row)
        for idx, value in enumerate(values):
            row.cells[idx].width = Inches(widths[idx])
            format_cell(row.cells[idx], value, alternate=(ridx % 2 == 1), size=10.0)
    spacer = doc.add_paragraph()
    spacer.paragraph_format.space_after = Pt(1)
    spacer.paragraph_format.space_before = Pt(0)
    spacer.paragraph_format.line_spacing = 0.75
    return table


def add_eyebrow(doc, text):
    p = doc.add_paragraph(style="Eyebrow")
    p.add_run(text)
    return p


def add_heading(doc, text, level=1, page_start=False):
    p = doc.add_paragraph(style=f"Heading {level}")
    p.add_run(text)
    p.paragraph_format.keep_with_next = True
    if page_start:
        p.paragraph_format.page_break_before = True
    return p


def add_para(doc, text, *, bold_lead=None):
    p = doc.add_paragraph(style="Normal")
    if bold_lead and text.startswith(bold_lead):
        lead = p.add_run(bold_lead)
        lead.bold = True
        p.add_run(text[len(bold_lead):])
    else:
        p.add_run(text)
    p.paragraph_format.widow_control = True
    return p


def add_hyperlink(paragraph, label: str, url: str):
    relationship_id = paragraph.part.relate_to(url, RT.HYPERLINK, is_external=True)
    hyperlink = OxmlElement("w:hyperlink")
    hyperlink.set(qn("r:id"), relationship_id)
    run = OxmlElement("w:r")
    properties = OxmlElement("w:rPr")
    style = OxmlElement("w:rStyle")
    style.set(qn("w:val"), "Hyperlink")
    properties.append(style)
    color = OxmlElement("w:color")
    color.set(qn("w:val"), BLUE)
    properties.append(color)
    underline = OxmlElement("w:u")
    underline.set(qn("w:val"), "single")
    properties.append(underline)
    run.append(properties)
    text = OxmlElement("w:t")
    text.text = label
    run.append(text)
    hyperlink.append(run)
    paragraph._p.append(hyperlink)
    return hyperlink


def add_bullets(doc, items):
    for item in items:
        p = doc.add_paragraph(style="List Bullet")
        p.add_run(item)
        p.paragraph_format.keep_together = True


def add_steps(doc, items):
    for index, item in enumerate(items, 1):
        p = doc.add_paragraph(style="Normal")
        p.paragraph_format.left_indent = Inches(0.22)
        p.paragraph_format.first_line_indent = Inches(-0.22)
        p.paragraph_format.space_after = Pt(4)
        p.paragraph_format.keep_together = True
        lead = p.add_run(f"{index}.  ")
        lead.bold = True
        lead.font.color.rgb = RGBColor.from_string(BLUE)
        p.add_run(item)


def add_note(doc, title, body, fill=PALE_BLUE):
    table = doc.add_table(rows=1, cols=1)
    table.style = "Normal Table"
    table.autofit = False
    table.columns[0].width = Inches(7.18)
    cell = table.cell(0, 0)
    cell.width = Inches(7.18)
    cell.vertical_alignment = WD_CELL_VERTICAL_ALIGNMENT.CENTER
    set_cell_margins(cell, top=135, start=170, bottom=135, end=170)
    set_cell_shading(cell, fill)
    set_cell_border(cell, color="CAD9E8", size="6")
    p = cell.paragraphs[0]
    p.clear()
    p.paragraph_format.space_after = Pt(0)
    p.paragraph_format.line_spacing = 1.15
    a = p.add_run(title + "  ")
    a.bold = True
    a.font.name = "Arial"
    a.font.size = Pt(10.5)
    a.font.color.rgb = RGBColor.from_string(NAVY)
    b = p.add_run(body)
    b.font.name = "Arial"
    b.font.size = Pt(10.5)
    b.font.color.rgb = RGBColor.from_string(TEXT)
    set_row_no_split(table.rows[0])
    spacer = doc.add_paragraph()
    spacer.paragraph_format.space_after = Pt(1)
    spacer.paragraph_format.space_before = Pt(0)
    spacer.paragraph_format.line_spacing = 0.75
    return table


figure_no = 0


def add_figure(doc, filename, caption):
    global figure_no
    figure_no += 1
    path = SCREENSHOTS / filename
    if not path.exists():
        raise FileNotFoundError(path)
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p.paragraph_format.space_before = Pt(2)
    p.paragraph_format.space_after = Pt(0)
    p.paragraph_format.keep_together = True
    p.add_run().add_picture(str(path), width=Inches(7.08))
    c = doc.add_paragraph(style="Figure Caption")
    c.alignment = WD_ALIGN_PARAGRAPH.CENTER
    c.paragraph_format.keep_with_next = False
    c.add_run(f"Hình {figure_no}. {caption}")
    return p


def replace_paragraph_text(paragraph, text):
    if paragraph.runs:
        paragraph.runs[0].text = text
        for run in paragraph.runs[1:]:
            run.text = ""
    else:
        paragraph.add_run(text)


def set_preview_cover(doc):
    body = doc._element.body
    top_children = list(body)
    preserved = top_children[:9]
    for child in top_children:
        if child in preserved or child.tag == qn("w:sectPr"):
            continue
        body.remove(child)

    # Keep existing cover table runs, including the original logo and text styling.
    cover = doc.tables[0]
    middle = cover.cell(0, 1).paragraphs[0]
    for run in middle.runs:
        if "HỆ THỐNG EPS TRAINING" in run.text:
            run.text = run.text.replace("HỆ THỐNG EPS TRAINING", "HỆ THỐNG EPSQRCODE")
    right = cover.cell(0, 2).paragraphs[0]
    for run in right.runs:
        run.text = run.text.replace("DÀNH CHO NGƯỜI DÙNG", "DÀNH CHO ĐƠN VỊ EPS")
        run.text = run.text.replace("CẨM NANG", "CẨM NANG")
    # Retain the cover's typographic hierarchy and title positions.
    paragraphs = [
        p for p in doc.paragraphs
    ]
    replace_paragraph_text(paragraphs[2], "Hệ Thống")
    replace_paragraph_text(paragraphs[4], "EpsQRCode")
    replace_paragraph_text(paragraphs[6], "Quản lý thiết bị và tem QR  •  Bản xem trước  •  14/12/2026")
    paragraphs[6].style = doc.styles["Subtitle"]


def add_content(doc):
    # Intro / navigation page.
    add_eyebrow(doc, "CẨM NANG BẢN XEM TRƯỚC")
    title = doc.add_paragraph(style="Manual Page Title")
    title.add_run("Mục lục và cách sử dụng")
    add_para(doc, "Tài liệu này hướng dẫn tester tại các đơn vị EPS làm quen với EpsQRCode, thử các quy trình chính và ghi lại phản hồi. Đây là bản xem trước; tên gọi, dữ liệu, quyền và bước xử lý có thể được điều chỉnh sau đợt thử nghiệm.")
    new_table(doc, ["Phần", "Nội dung"], [
        ("01 · Bắt đầu", "Đăng nhập, điều hướng và nguyên tắc dùng dữ liệu thử."),
        ("02 · Bản đồ chức năng", "Danh sách các màn hình hiện có theo nhóm menu."),
        ("03 · Quản lý thiết bị và QR", "Tra cứu thiết bị, thêm bản ghi thử và theo dõi mã QR."),
        ("04 · Quy trình phiếu", "Theo dõi kiểm định, bàn giao, nhập và phân bổ thiết bị."),
        ("05 · Danh mục và quản trị", "Nhóm, mẫu, cấu hình, tài khoản, phân quyền và cài đặt."),
        ("06 · Gửi phản hồi", "Mẫu thông tin giúp nhóm dự án tái hiện vấn đề nhanh hơn."),
    ], [1.65, 5.53])

    add_heading(doc, "1. Bắt đầu thử nghiệm", level=1, page_start=True)
    add_heading(doc, "Mục đích và phạm vi", level=2)
    add_para(doc, "EpsQRCode hỗ trợ quản lý thiết bị, mã QR, kiểm định an toàn, bàn giao, nhập thiết bị và các danh mục liên quan. Cẩm nang tập trung vào những thao tác mà tester có thể kiểm tra trên giao diện đang chạy; dữ liệu và quyền hiển thị phụ thuộc tài khoản được cấp.")
    add_note(doc, "Chỉ dùng môi trường thử nghiệm", "Đăng nhập theo địa chỉ và tài khoản do đầu mối EPS cung cấp. Không đưa thông tin thiết bị thật hoặc xác nhận giao dịch thật vào môi trường UAT. Hãy gắn tiền tố TEST vào tên và mã mẫu khi tạo dữ liệu.")
    add_heading(doc, "Đăng nhập và điều hướng", level=2)
    link_p = doc.add_paragraph(style="Normal")
    link_p.add_run("Liên kết test: ")
    add_hyperlink(link_p, "https://daint-vacom.github.io/EpsQRCode/", "https://daint-vacom.github.io/EpsQRCode/")
    link_p.paragraph_format.space_after = Pt(5)
    add_steps(doc, [
        "Mở liên kết test ở trên và đăng nhập bằng tài khoản thử nghiệm do đầu mối EPS cung cấp.",
        "Dùng menu bên trái để mở nhóm chức năng. Menu có thể khác nhau giữa các vai trò; chức năng không hiển thị có thể nằm ngoài quyền của tài khoản.",
        "Dùng ô tìm kiếm hoặc bộ lọc trên trang để khoanh đúng thiết bị, phiếu, kho hoặc đơn vị trước khi thao tác.",
        "Ghi lại vai trò tài khoản, tên trang, bộ lọc đang bật và mã bản ghi khi gửi phản hồi. Không chia sẻ mật khẩu trong ảnh chụp màn hình.",
    ])
    add_heading(doc, "Thói quen kiểm thử an toàn", level=2)
    add_bullets(doc, [
        "Tạo dữ liệu mới với tên hoặc số sê-ri có tiền tố TEST để phân biệt với dữ liệu UAT có sẵn.",
        "Trước khi cập nhật/xóa, đối chiếu mã bản ghi và đọc nội dung hộp thoại xác nhận.",
        "Các thao tác mở quy trình có thể tạo phiếu nháp hoặc chuyển trạng thái. Nếu không định kiểm thử tiếp, hoàn tất hoặc hủy theo hướng dẫn của đơn vị và ghi rõ mã phiếu.",
        "Chụp ảnh trước và sau thao tác; giữ nguyên bộ lọc để người nhận có thể tái hiện kết quả.",
    ])

    add_heading(doc, "2. Bản đồ chức năng", level=1, page_start=True)
    add_para(doc, "Menu bên trái được nhóm theo công việc. Bảng dưới đây tóm tắt các màn hình quan sát được trong phiên chuẩn bị cẩm nang; một số thao tác chỉ xuất hiện khi vai trò có quyền phù hợp.")
    features = [
        ("Báo cáo", "Tổng quan", "Xem chỉ số thiết bị, kiểm định và biểu đồ theo phạm vi dữ liệu."),
        ("Báo cáo", "Báo cáo", "Mở các báo cáo tổng hợp hiện có, bắt đầu với thống kê kiểm định an toàn."),
        ("Quản lý thiết bị", "Tất cả thiết bị", "Tìm kiếm, lọc, xem chi tiết, thêm và quản lý danh sách thiết bị."),
        ("Quản lý thiết bị", "Theo dõi mã QR", "Tra cứu mã QR, số lượt quét và thông tin in tem."),
        ("Quản lý thiết bị", "Thiết bị cần kiểm định", "Theo dõi danh sách đến hạn, trạng thái và tiến độ kiểm định."),
        ("Quản lý thiết bị", "Thiết bị kho", "Xem thiết bị đang được quản lý trong các kho."),
        ("Quản lý phiếu", "Phiếu kiểm định an toàn", "Theo dõi, mở và xử lý hồ sơ kiểm định theo quyền."),
        ("Quản lý phiếu", "Phiếu bàn giao", "Lập phiếu, nhập thiết bị bàn giao và theo dõi xác nhận hai bên."),
        ("Quản lý phiếu", "Nhập thiết bị", "Lập phiếu nhập, bổ sung thiết bị và phân bổ về đơn vị/kho."),
        ("Quản trị tổ chức", "Nhóm thiết bị", "Tổ chức cây nhóm để phân loại thiết bị."),
        ("Quản trị tổ chức", "Mẫu thiết bị", "Quản lý mẫu dùng khi tạo thiết bị và cấu hình dữ liệu theo mẫu."),
        ("Quản trị tổ chức", "Mẫu tem nhãn QR", "Thiết lập bố cục tem dùng để in mã QR."),
        ("Quản trị tổ chức", "Danh mục kiểm định", "Quản lý danh mục/checklist phục vụ kiểm định."),
        ("Quản trị tổ chức", "Thông số kỹ thuật", "Quản lý các trường thông số kỹ thuật có thể dùng trên thiết bị."),
        ("Quản trị tổ chức", "Đơn vị EPS", "Quản lý danh mục đơn vị nội bộ dùng cho chủ sở hữu và phân bổ."),
        ("Quản trị tổ chức", "Đơn vị ngoài", "Quản lý tổ chức bên ngoài có thể liên kết với thiết bị/phiếu."),
        ("Quản trị tổ chức", "Kho", "Khai báo kho và thông tin phục vụ nhập, quản lý thiết bị."),
        ("Quản trị tổ chức", "Tệp lưu trữ", "Tra cứu các tệp được lưu và liên kết trong nghiệp vụ."),
        ("Quản trị tổ chức", "Tài khoản", "Tra cứu tài khoản và các thông tin gán vai trò/đơn vị."),
        ("Quản trị tổ chức", "Phân quyền", "Xem quyền thao tác theo vai trò; chỉ quản trị viên được thay đổi nếu được cấp."),
        ("Hệ thống", "Cài đặt", "Xem các cấu hình tài khoản, dữ liệu, biểu mẫu và giao diện."),
    ]
    new_table(doc, ["Nhóm menu", "Chức năng", "Dùng để"], features, [1.45, 1.75, 3.98])

    add_heading(doc, "3. Quản lý thiết bị và mã QR", level=1, page_start=True)
    add_heading(doc, "Tổng quan và báo cáo", level=2)
    add_para(doc, "Trang Tổng quan gom các chỉ số thiết bị và kiểm định cùng biểu đồ theo thời gian/đơn vị. Hãy ghi lại thời điểm xem và năm/bộ lọc nếu có, vì số liệu tổng hợp có thể khác danh sách khi phạm vi hoặc trạng thái lọc không giống nhau.")
    add_figure(doc, "dashboard-overview.jpg", "Trang Tổng quan EpsQRCode với chỉ số thiết bị, biểu đồ và danh sách kiểm định theo phạm vi đang xem.")
    add_para(doc, "Trang Báo cáo hiện hiển thị mục thống kê kiểm định thiết bị an toàn. Mở mục báo cáo và ghi nhận các bộ lọc, kết quả, trạng thái không có dữ liệu hoặc nút xuất nếu phiên bản của bạn hiển thị.")
    add_figure(doc, "reports.jpg", "Danh sách báo cáo hiện có trong bản UAT tại thời điểm chụp.")

    add_heading(doc, "Tra cứu thiết bị", level=2)
    add_steps(doc, [
        "Mở Quản lý thiết bị > Tất cả thiết bị.",
        "Tìm theo mã thiết bị, tên, mẫu hoặc số sê-ri; nếu cần, thu hẹp bằng cây nhóm và các bộ lọc tình trạng, trạng thái hoặc đơn vị.",
        "Đối chiếu mã, tên thiết bị, chủ sở hữu và trạng thái trước khi mở xem chi tiết hoặc thực hiện thao tác tại dòng.",
        "Nếu dùng chế độ nhóm hoặc nhập/xuất Excel, ghi lại chế độ hiển thị, bộ lọc và tên tệp mẫu để phản hồi có thể được tái hiện.",
    ])
    add_figure(doc, "inventory-list.jpg", "Danh sách thiết bị với cây nhóm, tìm kiếm và bộ lọc.")

    add_heading(doc, "Tạo một thiết bị thử", level=2)
    add_steps(doc, [
        "Chọn Thêm thiết bị và chọn nhóm/mẫu phù hợp với kịch bản được giao.",
        "Nhập tên có tiền tố TEST, số sê-ri thử nghiệm và các trường bắt buộc theo mẫu; chọn tình trạng và loại chủ thể/chủ sở hữu phù hợp.",
        "Rà soát các tab thông tin chung, thông số kỹ thuật và kiểm định an toàn nếu mẫu có cấu hình tương ứng.",
        "Lưu bản ghi, sau đó tìm lại bằng mã hoặc tên để xác nhận dữ liệu đã được ghi nhận và mã QR được tạo.",
    ])
    add_note(doc, "Dữ liệu thử đã tạo", "Trong phiên chuẩn bị cẩm nang, một thiết bị TEST được thêm để chụp ảnh: TEST – Thiết bị cẩm nang QR 14/12/2026, sê-ri TEST-CAMNANG-20261214-01, mã hệ thống MVT-01213-002.")
    add_figure(doc, "device-create-form.jpg", "Biểu mẫu thiết bị tại phần tình trạng và chủ thể sở hữu.")
    add_figure(doc, "test-device-qr-row.jpg", "Dòng theo dõi mã QR của thiết bị TEST vừa tạo.")

    add_heading(doc, "Theo dõi và sử dụng mã QR", level=2)
    add_steps(doc, [
        "Mở Theo dõi mã QR, tìm theo mã thiết bị hoặc tên và kiểm tra dòng tương ứng.",
        "Đối chiếu trạng thái QR, số lượt quét và ngày in tem với dữ liệu bạn vừa tạo hoặc kịch bản được giao.",
        "Nếu thử in tem hoặc tải ảnh PNG, dùng thiết bị/đích in thử nghiệm và ghi lại mẫu tem đã chọn cùng kết quả hiển thị.",
        "Ghi nhận riêng trường hợp mã không mở đúng thiết bị, lượt quét không tăng hoặc nội dung tem không khớp.",
    ])

    add_heading(doc, "4. Kiểm định, bàn giao và nhập thiết bị", level=1, page_start=True)
    add_heading(doc, "Theo dõi thiết bị cần kiểm định", level=2)
    add_para(doc, "Trang Thiết bị cần kiểm định cho phép xem các nhóm trạng thái như cần kiểm định, chưa cần kiểm định và đang kiểm định. Dùng bộ lọc năm, trạng thái và thông tin thiết bị để đối chiếu phạm vi. Phiếu đã mở có thể xuất hiện thêm trong menu Phiếu kiểm định an toàn.")
    add_figure(doc, "inspection-needed.jpg", "Danh sách thiết bị cần kiểm định và các nhóm trạng thái.")
    add_heading(doc, "Lập và hoàn tất phiếu kiểm định", level=2)
    add_steps(doc, [
        "Từ thiết bị cần kiểm định, chọn Kiểm định ngay trên đúng dòng và xác nhận thiết bị trước khi tiếp tục.",
        "Kiểm tra ngày/giờ, người thực hiện và checklist hiển thị theo mẫu kiểm định.",
        "Đánh dấu kết quả cho từng hạng mục, ghi chú hạng mục cần xử lý, chọn kết luận cuối cùng và bổ sung nhận xét/tệp nếu cần.",
        "Lưu theo nút trên biểu mẫu; quay lại danh sách để xác nhận trạng thái và nội dung phiếu đã cập nhật.",
    ])
    add_note(doc, "Lưu ý về trạng thái", "Trong bản UAT hiện tại, thao tác Kiểm định ngay có thể tạo bản ghi ở trạng thái Đang kiểm định ngay khi mở biểu mẫu. Hãy tiếp tục xử lý phiếu hoặc hoàn tất/hủy theo quy trình của đơn vị để tránh để lại phiếu dở dang.", fill="FFF6E5")
    add_figure(doc, "inspection-form-loaded.png", "Biểu mẫu kiểm định đã tải đủ với ba hạng mục, kết quả, ghi chú và tệp đính kèm.")
    add_heading(doc, "Theo dõi phiếu kiểm định", level=2)
    add_para(doc, "Trong Phiếu kiểm định an toàn, dùng các nhóm Tất cả, Liên quan đến tôi hoặc Cần xử lý (nếu hiển thị), rồi lọc theo trạng thái, kết quả, loại kiểm định hoặc người thực hiện. Khi phản hồi sai lệch, gửi kèm mã thiết bị, mã phiếu và bộ lọc đang bật.")

    add_heading(doc, "Lập phiếu bàn giao", level=2)
    add_para(doc, "Danh sách Phiếu bàn giao cho biết ngày tạo, mã phiếu, loại phiếu, bên giao/bên nhận, số thiết bị và trạng thái xác nhận. Mở một dòng để kiểm tra hai bước nhập thiết bị và ký xác nhận.")
    add_figure(doc, "handover-list.jpg", "Danh sách phiếu bàn giao và trạng thái chờ xác nhận.")
    add_steps(doc, [
        "Chọn Lập phiếu bàn giao; chọn bên giao, bên nhận, ngày dự kiến và ghi chú theo kịch bản.",
        "Ở bước Nhập thiết bị bàn giao, thêm thiết bị phù hợp rồi kiểm tra số lượng, đơn vị nhận và thông tin phiếu.",
        "Chuyển sang Ký xác nhận bàn giao để kiểm tra trạng thái của từng bên.",
        "Chỉ xác nhận nhận đủ hoặc từ chối khi người tham gia được giao nhiệm vụ đã kiểm tra thiết bị thực tế trong kịch bản thử nghiệm.",
    ])
    add_figure(doc, "handover-signing.jpg", "Bước xác nhận bàn giao; trạng thái của bên giao và bên nhận được hiển thị riêng.")

    add_heading(doc, "Nhập và phân bổ thiết bị", level=2)
    add_para(doc, "Phiếu nhập thiết bị có danh sách, kho, ngày nhập, ngày tạo, tiến độ phân bổ và trạng thái. Mở một phiếu để xem hai bước nhập danh sách và phân bổ.")
    add_figure(doc, "intake-list.jpg", "Danh sách phiếu nhập và tiến độ phân bổ.")
    add_steps(doc, [
        "Chọn Lập phiếu nhập và điền kho, ngày nhập cùng thông tin phiếu.",
        "Thêm các dòng thiết bị theo mẫu phù hợp hoặc dùng Nhập từ Excel nếu kịch bản yêu cầu; rà soát số lượng và trường bắt buộc trước khi lưu.",
        "Chuyển sang Phân bổ thiết bị. Nếu hệ thống yêu cầu lưu phiếu trước, kiểm tra nội dung rồi xác nhận lưu.",
        "Chọn đơn vị/kho nhận cho từng dòng, kiểm tra tiến độ và hoàn tất theo quyền được giao.",
        "Mở Thiết bị kho để kiểm tra kết quả phân bổ; nếu kho chưa có thiết bị, xác nhận phiếu đã lưu và phân bổ xong trước khi báo lỗi.",
    ])
    add_figure(doc, "intake-allocation.jpg", "Bước phân bổ thiết bị trong chi tiết phiếu nhập.")
    add_figure(doc, "warehouse.jpg", "Danh sách thiết bị theo kho; trạng thái rỗng cần được đối chiếu với phiếu nhập/phân bổ.")

    add_heading(doc, "5. Danh mục và quản trị", level=1, page_start=True)
    add_heading(doc, "Nhóm và mẫu thiết bị", level=2)
    add_para(doc, "Nhóm thiết bị tạo cây phân loại. Mẫu thiết bị định nghĩa thông tin dùng lại khi thêm thiết bị, gồm các nhóm trường hiển thị và cấu hình liên quan. Khi kiểm thử, tạo mẫu có tên TEST và chỉ sửa/xóa đúng bản ghi thử do bạn tạo.")
    add_figure(doc, "device-groups.jpg", "Danh sách nhóm thiết bị.")
    add_figure(doc, "device-templates.jpg", "Danh sách mẫu thiết bị và bộ lọc theo nhóm/trạng thái.")
    add_heading(doc, "Các danh mục và cấu hình tổ chức", level=2)
    add_bullets(doc, [
        "Mẫu tem nhãn QR: kiểm tra bố cục, trường dữ liệu và cách áp dụng mẫu khi in tem.",
        "Danh mục kiểm định: kiểm tra hạng mục và cách checklist được đưa vào biểu mẫu kiểm định.",
        "Thông số kỹ thuật: kiểm tra kiểu dữ liệu và việc trường cấu hình xuất hiện trên thiết bị.",
        "Đơn vị EPS, đơn vị ngoài và Kho: kiểm tra cách chọn chủ sở hữu/đơn vị nhận trong thiết bị, phiếu bàn giao và phiếu nhập.",
        "Tệp lưu trữ: tra cứu tệp đã tải lên và kiểm tra việc mở/tải theo quyền được cấp.",
    ])
    add_heading(doc, "Tài khoản và phân quyền", level=2)
    add_para(doc, "Trang Tài khoản hỗ trợ quản trị viên tra cứu tài khoản, trạng thái và liên kết đơn vị/vai trò. Trang Phân quyền cho thấy chức năng nào được phép theo vai trò. Tester thông thường nên dùng đúng tài khoản được cấp và báo lại khi nút thao tác không khớp với vai trò đã giao; không tự nâng quyền để tiếp tục thử.")
    add_figure(doc, "permissions.jpg", "Ma trận quyền theo vai trò trong môi trường UAT.")
    add_heading(doc, "Cài đặt", level=2)
    add_para(doc, "Cài đặt hiện có các khu vực Tài khoản, Cấu hình dữ liệu, Biểu mẫu và Giao diện. Một số cấu hình quy tắc mã có thể ảnh hưởng đến mã nhóm, thiết bị hoặc thông số; chỉ quản trị viên được giao mới nên thay đổi các giá trị này trong UAT.")
    add_figure(doc, "settings.jpg", "Các khu vực cấu hình hệ thống đang hiển thị trong UAT.")

    add_heading(doc, "6. Ghi nhận và gửi phản hồi", level=1, page_start=True)
    add_para(doc, "Gửi góp ý qua Google Form khảo sát riêng do đầu mối EPS cung cấp. Cẩm nang không nhúng biểu mẫu; khi có đường dẫn, mở tại đây:")
    link_p = doc.add_paragraph(style="Normal")
    link_p.add_run("Liên kết khảo sát: ")
    link_p.add_run("[Bổ sung link Google Form sau khi tạo]").bold = True
    link_p.paragraph_format.space_after = Pt(8)
    add_para(doc, "Biểu mẫu chỉ có hai mục bắt buộc: Người lấy ý kiến (trả lời ngắn) và Nội dung đóng góp (đoạn văn bản). Trong ô Nội dung đóng góp, mô tả ngắn màn hình, thao tác và kết quả bạn gặp phải. Không gửi kèm mật khẩu hoặc dữ liệu cá nhân không cần thiết.")

    add_heading(doc, "7. Ghi chú phiên chuẩn bị UAT", level=1, page_start=True)
    add_para(doc, "Các ảnh và ghi chú dưới đây phản ánh môi trường UAT tại thời điểm 14/12/2026. Dữ liệu có thể đã thay đổi khi tester khác đăng nhập.")
    add_bullets(doc, [
        "Thiết bị minh họa được tạo cho cẩm nang: TEST – Thiết bị cẩm nang QR 14/12/2026; mã MVT-01213-002; sê-ri TEST-CAMNANG-20261214-01. Bản ghi vẫn nằm trong UAT.",
        "Khi mở Kiểm định ngay ở MVT-01204-015, hệ thống bắt đầu một phiếu ngày 14/12/2026 ở trạng thái Đang kiểm định. Phiếu chưa được hoàn tất và vẫn đang chờ xử lý.",
        "Phiếu bàn giao đang chờ bên nhận xác nhận được mở để xem; không xác nhận hoặc từ chối trong phiên chuẩn bị ảnh.",
        "Khi thử chuyển bước phân bổ của một phiếu nhập, hệ thống hỏi lưu trước khi tiếp tục; lựa chọn Hủy đã được chọn nên không lưu thay đổi từ bước đó.",
        "Số liệu tổng quan, danh sách thiết bị và báo cáo có thể khác nhau theo phạm vi/bộ lọc. Hãy ghi rõ điều kiện xem trước khi kết luận sai lệch.",
    ])
    add_note(doc, "Cảm ơn tester", "Phản hồi rõ màn hình, điều kiện và mã bản ghi giúp nhóm dự án xác nhận nhanh. Hãy gửi cả điểm gây nhầm lẫn trong cách gọi hoặc thứ tự thao tác, kể cả khi chưa phát sinh lỗi.")


def patch_cover_running_labels(path: Path):
    ns = {"w": "http://schemas.openxmlformats.org/wordprocessingml/2006/main"}
    rel_ns = {"r": "http://schemas.openxmlformats.org/package/2006/relationships"}
    tmp = path.with_suffix(".patched.docx")
    with zipfile.ZipFile(path, "r") as zin:
        package = {item.filename: zin.read(item.filename) for item in zin.infolist()}

    # Replace the old product name baked into the shared header banner artwork.
    if UPDATED_HEADER_IMAGE.exists() and "word/media/image3.png" in package:
        package["word/media/image3.png"] = UPDATED_HEADER_IMAGE.read_bytes()

    # The source manual places its running header label in drawing/text-box XML.
    for name, data in list(package.items()):
        if not (name.startswith("word/header") or name.startswith("word/footer")) or not name.endswith(".xml"):
            continue
        root = etree.fromstring(data)
        changed = False
        for node in root.xpath("//w:t", namespaces=ns):
            text = node.text or ""
            updated = text.replace("TÀI LIỆU HƯỚNG DẪN SỬ DỤNG PHẦN MỀM", "TÀI LIỆU HƯỚNG DẪN SỬ DỤNG EPSQRCODE")
            updated = updated.replace("Hệ Thống EPS Training", "EpsQRCode")
            updated = updated.replace("HỆ THỐNG EPS TRAINING", "HỆ THỐNG EPSQRCODE")
            if updated != text:
                node.text = updated
                changed = True
        if changed:
            package[name] = etree.tostring(root, xml_declaration=True, encoding="UTF-8", standalone=True)

    # Remove unused legacy screenshots left in the cloned package after replacing the old body.
    # Keep every image relationship that is still referenced by a story part, including the cover logo.
    for rel_name, data in list(package.items()):
        if not rel_name.endswith(".rels") or "/_rels/" not in rel_name:
            continue
        source_part = rel_name.replace("/_rels/", "/")[:-5]
        source_xml = package.get(source_part, b"")
        used_ids = set(re.findall(rb"(?:r:id|r:embed|r:link)=[\"']([^\"']+)[\"']", source_xml))
        root = etree.fromstring(data)
        changed = False
        for rel in list(root):
            if rel.get("Type", "").endswith("/image") and rel.get("Id", "").encode("utf-8") not in used_ids:
                root.remove(rel)
                changed = True
        if changed:
            package[rel_name] = etree.tostring(root, xml_declaration=True, encoding="UTF-8", standalone=True)

    live_targets = set()
    for rel_name, data in package.items():
        if not rel_name.endswith(".rels"):
            continue
        source_part = rel_name.replace("/_rels/", "/")[:-5]
        base_dir = posixpath.dirname(source_part)
        try:
            root = etree.fromstring(data)
        except etree.XMLSyntaxError:
            continue
        for rel in root:
            if rel.get("Type", "").endswith("/image") and rel.get("TargetMode") != "External":
                target = rel.get("Target", "")
                resolved = posixpath.normpath(target.lstrip("/") if target.startswith("/") else posixpath.join(base_dir, target))
                live_targets.add(resolved)
    for name in list(package):
        if name.startswith("word/media/") and name not in live_targets:
            del package[name]

    with zipfile.ZipFile(tmp, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=6) as zout:
        for name, data in package.items():
            zout.writestr(name, data)
    tmp.replace(path)


def main():
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    if not SOURCE.exists():
        raise FileNotFoundError(SOURCE)
    shutil.copy2(SOURCE, OUT)
    doc = Document(OUT)
    set_preview_cover(doc)
    add_content(doc)

    doc.core_properties.title = "Cẩm nang hướng dẫn sử dụng EpsQRCode — Bản xem trước"
    doc.core_properties.subject = "Hướng dẫn thử nghiệm EpsQRCode dành cho các đơn vị EPS"
    doc.core_properties.author = "EVN GENCO3"
    doc.core_properties.keywords = "EpsQRCode, hướng dẫn, bản xem trước, tester"
    settings = doc.settings.element
    update = settings.find(qn("w:updateFields"))
    if update is None:
        update = OxmlElement("w:updateFields")
        settings.append(update)
    # Let Word refresh PAGE / SECTIONPAGES after the replacement body is paginated.
    update.set(qn("w:val"), "true")
    doc.save(OUT)
    patch_cover_running_labels(OUT)
    print(f"created={OUT}")
    print(f"paragraphs={len(Document(OUT).paragraphs)} tables={len(Document(OUT).tables)} sections={len(Document(OUT).sections)} figures={figure_no}")
    print(f"size_bytes={OUT.stat().st_size}")


if __name__ == "__main__":
    main()
