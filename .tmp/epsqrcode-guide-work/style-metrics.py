from docx import Document
from pathlib import Path
import sys, json, hashlib
for path in sys.argv[1:]:
 d=Document(path)
 print('\n',Path(path).name)
 for nm in ['Title','Heading 1','Heading 2','Heading 4','Normal','Eyebrow','Manual Page Title','Figure Caption','List Paragraph','List Number']:
  try:s=d.styles[nm]
  except KeyError:continue
  f=s.font;p=s.paragraph_format
  print(nm, 'font',f.name,'size',f.size.pt if f.size else None,'bold',f.bold,'color',f.color.rgb if f.color else None,'align',p.alignment,'spaceBefore',p.space_before.pt if p.space_before else None,'spaceAfter',p.space_after.pt if p.space_after else None,'keepNext',p.keep_with_next)
 print('section geom',[(round(s.page_width.inches,2),round(s.page_height.inches,2),round(s.top_margin.inches,2),round(s.bottom_margin.inches,2),round(s.left_margin.inches,2),round(s.right_margin.inches,2),s.start_type) for s in d.sections])
