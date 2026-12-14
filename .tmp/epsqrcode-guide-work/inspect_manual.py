from docx import Document
from pathlib import Path
import sys, json
for path in sys.argv[1:]:
 doc=Document(path)
 paras=[p.text.strip() for p in doc.paragraphs if p.text.strip()]
 pics=sum(len(p._element.xpath('.//w:drawing')) for p in doc.paragraphs)
 print(json.dumps({'file':Path(path).name,'bytes':Path(path).stat().st_size,'sections':len(doc.sections),'paragraphs':len(doc.paragraphs),'nonempty':len(paras),'tables':len(doc.tables),'tableRows':sum(len(t.rows) for t in doc.tables),'images':pics,'first':paras[:55]},ensure_ascii=False))
