from docx import Document
from docx.oxml.ns import qn
import sys
p=sys.argv[1]; d=Document(p)
print('DOC',p,'paragraphs',len(d.paragraphs),'tables',len(d.tables),'sections',len(d.sections),'inline_shapes',len(d.inline_shapes))
for i,para in enumerate(d.paragraphs):
    txt=para.text.strip()
    rels=[]
    for rid in para._p.xpath('.//a:blip/@r:embed'):
        rel=d.part.rels[rid]
        rels.append(str(rel.target_part.partname))
    if txt and (para.style.name.startswith('Heading') or para.style.name in ('Title','Manual Page Title') or any(k in txt.lower() for k in ('https://','phản hồi','khảo sát','form','hình 7','eps training','đang tải'))):
        print(i,para.style.name,repr(txt[:240]),'IMAGES',rels)
    elif rels:
        print(i,'[IMAGE PARAGRAPH]',rels)
for ti,t in enumerate(d.tables):
    text=' / '.join(' | '.join(c.text.replace('\n','; ') for c in row.cells) for row in t.rows)
    if any(k in text.lower() for k in ('màn hình / menu','người lấy ý kiến','nội dung đóng góp','trường | nội dung phản hồi')):
        print('TABLE',ti,text[:1000])
for si,s in enumerate(d.sections):
    print('SECTION',si,'HEADER',[p.text for p in s.header.paragraphs if p.text.strip()],'FOOTER',[p.text for p in s.footer.paragraphs if p.text.strip()])
