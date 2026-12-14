from hashlib import sha256
from pathlib import Path
from zipfile import ZipFile
import sys

from docx import Document

output = Path(sys.argv[1])
source = Path(r"C:\Users\PC\Vacom\EPS\PLEpsClient\docs\guide\Cam-nang-EPS-Training.docx")
doc = Document(output)
template = Document(source)
all_text = [p.text for p in doc.paragraphs]
all_text += [cell.text for table in doc.tables for row in table.rows for cell in row.cells]
all_text += [p.text for section in doc.sections for p in (*section.header.paragraphs, *section.footer.paragraphs)]

print("document", output.name, "bytes", output.stat().st_size)
print("sections", len(doc.sections), "tables", len(doc.tables), "inline_shapes", len(doc.inline_shapes))
print("same_sections_as_template", len(doc.sections) == len(template.sections))
print("same_page_setup", all((a.page_width, a.page_height, a.top_margin, a.bottom_margin, a.left_margin, a.right_margin) == (b.page_width, b.page_height, b.top_margin, b.bottom_margin, b.left_margin, b.right_margin) for a, b in zip(doc.sections, template.sections)))
print("test_link_present", any("https://daint-vacom.github.io/EpsQRCode/" in text for text in all_text))
print("survey_placeholder_present", any("[Bổ sung link Google Form sau khi tạo]" in text for text in all_text))
print("survey_has_two_fields", all(any(label in text for text in all_text) for label in ("Người lấy ý kiến", "Nội dung đóng góp")))
print("old_product_text_present", any("EPS Training" in text or "EPS TRAINING" in text for text in all_text))
print("loading_copy_present", any("Đang tải" in text for text in all_text))

for index, paragraph in enumerate(doc.paragraphs):
    if paragraph.text.startswith("Hình 7."):
        image_para = doc.paragraphs[index - 1]
        relationship_ids = image_para._p.xpath(".//a:blip/@r:embed")
        image_data = doc.part.rels[relationship_ids[0]].target_part.blob if relationship_ids else b""
        source_image = Path(".tmp/epsqrcode-guide-work/inspection-form-loaded.png").read_bytes()
        print("figure_7_caption", paragraph.text)
        print("figure_7_matches_loaded_image", bool(image_data) and sha256(image_data).digest() == sha256(source_image).digest())
        break

with ZipFile(output) as package:
    settings = package.read("word/settings.xml").decode("utf-8", "ignore")
    body_xml = package.read("word/document.xml").decode("utf-8", "ignore")
    header_text = " ".join(package.read(name).decode("utf-8", "ignore") for name in package.namelist() if name.startswith("word/header") and name.endswith(".xml"))
    print("update_fields_enabled", 'w:updateFields w:val="true"' in settings or 'w:updateFields w:val="1"' in settings)
    print("source_body_replaced", "Quản lý đào tạo" not in body_xml and "Quản lý thiết bị" in body_xml)
    print("header_product_updated", "EPSQRCODE" in header_text and "EPS TRAINING" not in header_text)
