import sys
sys.path.insert(0, '.tmp/epsqrcode-guide-work/pydeps')
from docx import Document
from docx.shared import Inches
p='docs/guide/Cam-nang-phan-mem-quan-ly-thiet-bi-QR-Code-ban-xem-truoc-cap-nhat.docx'
d=Document(p)
s=d.sections[0]
print('page',round(s.page_width/Inches(1),2),round(s.page_height/Inches(1),2),'margins',round(s.left_margin/Inches(1),2),round(s.right_margin/Inches(1),2))
for i,shape in enumerate(d.inline_shapes):
 print(i,shape.type,round(shape.width/Inches(1),2),round(shape.height/Inches(1),2))
