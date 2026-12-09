import json, re, sys
from pypdf import PdfReader, PdfWriter
heads = json.load(open('heads.json', encoding='utf-8'))
texts = [re.sub(r'\s+', '', (pg.extract_text() or '')) for pg in PdfReader('body.pdf').pages]
norm = lambda t: re.sub(r'\s+', '', re.sub(r'^\d+(\.\d+)?', '', t))
# Skip the contents pages: start after the last page that holds the "Contents" title.
start = max(i for i, t in enumerate(texts) if t.startswith('Contents') or 'Contents1Introduction' in t[:60]) + 1
out, i = {}, start
for h in heads:
    key = norm(h['text'])
    while i < len(texts) and key not in texts[i]:
        i += 1
    if i >= len(texts):
        print('NOT FOUND', h['text']); i = start; continue
    out[h['id']] = i + 1
json.dump(out, open('toc.json', 'w'))
print('pages', len(texts), 'found', len(out), 'of', len(heads))
if len(sys.argv) > 1:
    w = PdfWriter()
    for f in ('cover.pdf', 'body.pdf'):
        for pg in PdfReader(f).pages: w.add_page(pg)
    w.add_metadata({'/Title': 'BreathDx User Manual', '/Author': 'BreathDx Team – Davao del Norte State College', '/Subject': 'User manual for the BreathDx diabetes monitoring system'})
    w.write(sys.argv[1]); print('wrote', sys.argv[1])
