import re, sys
from pathlib import Path
sys.path.insert(0, '.tmp/epsqrcode-guide-work/pydeps')
from docx import Document
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Inches, Pt
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.text.paragraph import Paragraph

DOC_PATH = Path('docs/guide/Cam-nang-phan-mem-quan-ly-thiet-bi-QR-Code-ban-xem-truoc-cap-nhat.docx')
IMG_DIR = Path('.tmp/epsqrcode-guide-work/v2')
WIDTH_IN = 7.08

doc = Document(DOC_PATH)
paras = list(doc.paragraphs)

def find_para(needle, *, style=None, starts=False):
    matches=[]
    normalized_needle=' '.join(needle.split())
    for p in paras:
        if style and p.style.name != style:
            continue
        text=' '.join(p.text.split())
        if (text.startswith(normalized_needle) if starts else normalized_needle in text):
            matches.append(p)
    if len(matches)!=1:
        raise RuntimeError(f'Expected one paragraph for {needle!r}, found {len(matches)}')
    return matches[0]

def figure_text(number, description):
    return f'Hình {number}. {description}'

captions={}
for p in paras:
    m=re.match(r'Hình\s+(\d+)\.',p.text.strip())
    if m:
        captions[int(m.group(1))]=p
if set(captions)!={1,2,3,4,5,6,7}:
    raise RuntimeError(f'Unexpected existing figure captions: {sorted(captions)}')

def replace_figure(number, image_file, description, caption_number=None):
    caption=captions[number]
    prev=caption._p.getprevious()
    while prev is not None and prev.tag != qn('w:p'):
        prev=prev.getprevious()
    if prev is None or not prev.xpath('.//a:blip'):
        raise RuntimeError(f'No image paragraph immediately before figure {number}')
    image_para=Paragraph(prev, caption._parent)
    for child in list(image_para._p):
        if child.tag != qn('w:pPr'):
            image_para._p.remove(child)
    image_para.alignment=WD_ALIGN_PARAGRAPH.CENTER
    image_para.paragraph_format.space_before=Pt(3)
    image_para.paragraph_format.space_after=Pt(3)
    image_para.paragraph_format.keep_with_next=True
    image_para.add_run().add_picture(str(IMG_DIR/image_file),width=Inches(WIDTH_IN))
    caption.text=figure_text(caption_number or number,description)
    caption.paragraph_format.keep_together=True

def insert_pair_before(anchor, number, image_file, description):
    img_p=OxmlElement('w:p')
    anchor._p.addprevious(img_p)
    image_para=Paragraph(img_p,anchor._parent)
    image_para.alignment=WD_ALIGN_PARAGRAPH.CENTER
    image_para.paragraph_format.space_before=Pt(3)
    image_para.paragraph_format.space_after=Pt(3)
    image_para.paragraph_format.keep_with_next=True
    image_para.add_run().add_picture(str(IMG_DIR/image_file),width=Inches(WIDTH_IN))
    cap_p=OxmlElement('w:p')
    anchor._p.addprevious(cap_p)
    caption=Paragraph(cap_p,anchor._parent)
    caption.style=doc.styles['Figure Caption']
    caption.text=figure_text(number,description)
    caption.paragraph_format.keep_together=True

# Replace the seven existing figures, retaining their locations and caption styles.
replace_figure(1,'04-reports.png','Màn hình Báo cáo với mục Thống kê kiểm định thiết bị an toàn.',4)
replace_figure(2,'10-inspection-needed.png','Thiết bị cần kiểm định, gồm TB-01204-016 và kế hoạch theo năm.',10)
replace_figure(3,'13-handover-list.png','Danh sách Phiếu bàn giao, gồm BG-20261203-33 dùng trong các bước bên dưới.',13)
replace_figure(4,'18-receipt-list.png','Danh sách Phiếu nhập thiết bị, gồm PN-20261207-000012.',18)
replace_figure(5,'22-device-groups.png','Cây Nhóm thiết bị.',22)
replace_figure(6,'23-device-templates.png','Mẫu thiết bị Cần trục MauTB-01209.',23)
replace_figure(7,'24-role-permissions.png','Ma trận quyền của vai trò Quản trị hệ thống.',24)

# Add figures for screens that were not represented in the previous preview.
insertions=[
  (find_para('Khi mở mục Báo cáo'),1,'01-dashboard-handover.png','Màn hình Tổng quan thiết bị – tab Bàn giao.'),
  (find_para('Khi mở mục Báo cáo'),2,'02-dashboard-accounting.png','Màn hình Tổng quan thiết bị – tab Kế toán.'),
  (find_para('Khi mở mục Báo cáo'),3,'03-dashboard-inspection.png','Màn hình Tổng quan thiết bị – tab Kiểm định.'),
  (find_para('Thêm mới hoặc chỉnh sửa thiết bị',style='Heading 2'),5,'05-materials-list-advanced-filter.png','Bộ lọc nâng cao trên danh sách thiết bị với mã TB-01204-114.'),
  (find_para('Theo dõi mã QR, thiết lập mẫu tem',style='Heading 2'),6,'06-material-form.png','Biểu mẫu chỉnh sửa TB-01204-114, gồm thông tin chung và đơn vị sở hữu.'),
  (find_para('2.  Chuẩn bị mẫu tem nhãn',starts=True),7,'07-qr-tracking-detail.png','Xem QR của thiết bị TB-01204-114.'),
  (find_para('3.  In nhãn hàng loạt',starts=True),8,'08-label-template-lbx.png','Mẫu tem Layout.lbx với ánh xạ trường dữ liệu cho TB-01204-114.'),
  (find_para('4. Kiểm định, bàn giao và nhập thiết bị',style='Heading 1'),9,'09-label-print-page.png','Trang in nhãn QR của thiết bị TB-01204-114.'),
  (find_para('2. Hệ thống mở chi tiết phiếu kiểm định',starts=True),11,'11-inspection-detail-form.png','Phiếu kiểm định PhieuKD-KDAT-0019 của thiết bị TB-01204-016.'),
  (find_para('Quản lý phiếu kiểm định và Nhập/Xuất Excel',style='Heading 2'),12,'12-inspection-list-excel.png','Danh sách phiếu kiểm định và các thao tác Nhập Excel, Xuất Excel.'),
  (find_para('2.  Bên nhận hiệu chỉnh',starts=True),14,'14-handover-step1-sender.png','Bước 1 – Thiết bị bên giao trên phiếu BG-20261203-33.'),
  (find_para('2.  Bên nhận hiệu chỉnh',starts=True),15,'15-handover-qr-scan.png','Ghép quét mã QR bằng điện thoại trên phiếu BG-20261203-33.'),
  (find_para('3.  Ký xác nhận bàn giao',starts=True),16,'16-handover-step2-receiver-review.png','Bước 2 – Bên nhận hiệu chỉnh phiếu BG-20261203-33.'),
  (find_para('Nhập kho và phân bổ thiết bị',style='Heading 2'),17,'17-handover-step3-signing.png','Bước 3 – Ký xác nhận trên phiếu BG-20261203-33.'),
  (find_para('2. Ở bước 1 (Nhập danh sách thiết bị)',starts=True),19,'19-receipt-step1-items.png','Bước 1 – Nhập danh sách thiết bị của phiếu PN-20261207-000012.'),
  (find_para('3. Bấm Lưu và tiếp tục',starts=True),20,'20-receipt-step2-allocation.png','Bước 2 – Phân bổ thiết bị của phiếu PN-20261207-000012.'),
  (find_para('5. Danh mục và quản trị hệ thống',style='Heading 1'),21,'21-warehouse-stock.png','Hai thiết bị của PN-20261207-000012 đang được giữ tại Kho Hệ Thống.'),
  (find_para('6. Gửi góp ý và hỗ trợ',style='Heading 1'),25,'25-settings-data-config.png','Cài đặt quy tắc sinh mã tự động.'),
  (find_para('6. Gửi góp ý và hỗ trợ',style='Heading 1'),26,'26-settings-templates.png','Cài đặt 5 nhóm biểu mẫu Excel.'),
]
for anchor,number,image_file,description in insertions:
    insert_pair_before(anchor,number,image_file,description)

# Additional workflow figures belong after the step that introduces their screen.
# They use the same existing paragraph anchors, inserting them before the next step.
# Figure 13 and figures 18/22/23/24 are the preserved, replaced figure paragraphs above.

# Save and validate the output structure.
doc.save(DOC_PATH)
check=Document(DOC_PATH)
actual=[]
for p in check.paragraphs:
    m=re.match(r'Hình\s+(\d+)\.',p.text.strip())
    if m: actual.append(int(m.group(1)))
if actual!=list(range(1,27)):
    raise RuntimeError(f'Figure numbering is not 1..26: {actual}')
if len(check.inline_shapes)!=28:
    raise RuntimeError(f'Expected 28 inline images (26 figures plus 2 cover images), got {len(check.inline_shapes)}')
print('Saved',DOC_PATH)
print('Figures:',len(actual),'Inline images:',len(check.inline_shapes))
for p in check.paragraphs:
    if re.match(r'Hình\s+(1|2|3|4|5|6|7|8|9|10|11|12|13|14|15|16|17|18|19|20|21|22|23|24|25|26)\.',p.text.strip()):
        print(p.text)
