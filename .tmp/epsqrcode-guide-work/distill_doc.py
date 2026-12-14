from docx import Document
from pathlib import Path
import sys, hashlib, zipfile, json
for path in sys.argv[1:]:
 d=Document(path)
 print('\nFILE',Path(path).name,'sha256',hashlib.sha256(Path(path).read_bytes()).hexdigest())
 print('sections',len(d.sections),'paragraphs',len(d.paragraphs),'nonempty',sum(bool(p.text.strip()) for p in d.paragraphs),'tables',len(d.tables),'pictures',sum(len(p._element.xpath('.//w:drawing')) for p in d.paragraphs))
 for i,p in enumerate(d.paragraphs):
  if p.text.strip() and (i<50 or p.style.name.lower().startswith(('heading','title'))): print(i,repr(p.text[:135]),'style=',p.style.name)
 print('headers/footers:',[(i,[p.text for p in s.header.paragraphs if p.text.strip()],[p.text for p in s.footer.paragraphs if p.text.strip()]) for i,s in enumerate(d.sections)])
 print('styles:',[(s.name,s.type) for s in d.styles if s.type==1][:35])
 with zipfile.ZipFile(path) as z: print('parts',[(n,z.getinfo(n).file_size) for n in z.namelist() if n.startswith('word/') and n.split('/')[-1] in ('document.xml','styles.xml','numbering.xml','header1.xml','footer1.xml','settings.xml')])
