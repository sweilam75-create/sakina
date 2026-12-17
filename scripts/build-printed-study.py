"""Pack licensed Arabic study data for the Hafs reader. See study-sources.md."""
import collections, gzip, hashlib, html, json, re, sys
from pathlib import Path

root=Path(__file__).resolve().parents[1]
q=json.loads((root/'data/quran.json').read_text())
out=root/'data/study/v1'; out.mkdir(parents=True,exist_ok=True)
source=Path(sys.argv[1]); manifest=json.loads((source/'manifest.json').read_text())
assert manifest['version']=='2026-12-16', manifest['version']
for filename in ['asbab-book-2919.json.gz','meanings.json.gz']:
    raw=(source/filename).read_bytes()
    ref=next(f for f in manifest['files'] if f['name']==filename)
    assert len(raw)==ref['bytes'] and hashlib.sha256(raw).hexdigest()==ref['sha256'],filename
files={}
def pack(name,body):
    raw=gzip.compress(json.dumps(body,ensure_ascii=False,separators=(',',':')).encode(),mtime=0)
    (out/name).write_bytes(raw)
    files[name]=[len(raw),hashlib.sha256(raw).hexdigest()]
def load(path):
    return json.loads((gzip.open(path,'rt') if path.suffix=='.gz' else path.open()).read())
def valid(s,a): return 1<=s<=114 and 1<=a<=len(q[s-1]['ayahs'])
def plain(t):
    t=re.sub(r'<br\s*/?>','\n',t,flags=re.I)
    t=re.sub(r'</?(?:span|strong)\b[^>]*>','',t,flags=re.I)
    if re.search(r'</?[a-zA-Z]+\b',t):raise ValueError('Unrecognised HTML in source')
    return html.unescape(t).replace('\r','').strip()
books={}
for sid,code in zip(['moyassar','katheer','tabary','baghawy','saadi'],'mktbs'):
    path=next((root/'data/tafsir').glob(sid+'.json*')); book=load(path)
    assert len(book)==114 and sum(map(len,book))==6236
    for row, surah in zip(book,q):
        assert len(row)==len(surah['ayahs'])
        for i,x in enumerate(row):
            if isinstance(x,int):assert x==i-1
            else:assert x is None or isinstance(x,str) and x.strip()
    books[code]=book
asbab=load(source/'asbab-book-2919.json.gz'); assert asbab['book']['id']==2919
reports=collections.defaultdict(dict)
for record in asbab['ayahs']:
    s,a=record['surah'],record['ayah'];assert valid(s,a) and a not in reports[s]
    p=[plain(item['text']) for item in record['content'] if item.get('text')]
    if p: reports[s][a]=p
meanings=load(source/'meanings.json.gz'); words=[]; withheld=0
for r in meanings['data']:
    s,a=r['surah'],r['ayah']; assert valid(s,a)
    for work in r['meanings']:
        if work['book_info']['id']!=327:continue
        for entry in work['words']:
            # Do not copy bracketed critical-editor additions; exclude stray editorial notes or cross references.
            g=plain(entry['meaning']); g=re.sub(r'\[[^\[\]]*\]','',g)
            g=re.sub(r'(?<=[.،؛])(?:[0-9٠-٩]+)(?=\s|$)','',g)
            g=re.sub(r'[ \t]+([،.؛])',r'\1',g);g=re.sub(r'[ \t]{2,}',' ',g).strip()
            if not g or re.search(r'[\[\]]|(?:انظر|ينظر|في النسخة|في الأصل|في المطبوعة|ساقط)|\(\d+\)',g):withheld+=1;continue
            words.append([s*1000+a,plain(entry['text']),g])
assert len({x[0]//1000 for x in words})>=110 and len(words)>2500
pack('words.json.gz',words)
for s in range(1,115):
    pack(f'{s:03}.json.gz',{**{code:data[s-1] for code,data in books.items()},'asbab':reports[s]})
(out/'manifest.json').write_text(json.dumps({'version':1,'bytes':sum(v[0] for v in files.values()),'files':files,'quranpedia':'2026-12-16','asbab':sum(map(len,reports.values())),'words':len(words)},separators=(',',':'))+'\n');print('Glossary rows',len(words),'withheld',withheld,'Asbab records',sum(map(len,reports.values())),'bytes',sum(v[0] for v in files.values()),'largest',max(files.items(),key=lambda t:t[1][0]))
