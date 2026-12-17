"""Stage the unmodified QPC Hafs artwork from the pinned Quran.ws release.
Usage: python3 scripts/build-print-pages.py hafs-kfqc-svg.zip source-manifest.json
The ZIP and CDN SHA-256 manifest must both be the v1.1.1 release.
"""
import gzip
import hashlib
import json
from pathlib import Path
import sys
import xml.etree.ElementTree as ET
import zipfile

root=Path(__file__).resolve().parents[1]
release='v1.1.1'
source=json.loads(Path(sys.argv[2]).read_text())
assert source['release']==release
files={f['name']:f for f in source['files']}
out=root/'data/print/hafs-v1_1_1'; out.mkdir(parents=True,exist_ok=True)
rows=[]; starts=[]; ordered=[]
with zipfile.ZipFile(sys.argv[1]) as z:
    for p in range(1,605):
        num=f'{p:03}'
        raw=z.read(f'svg/{num}.svg')
        digest=hashlib.sha256(raw).hexdigest()
        ref=files[f'hafs-kfqc/{num}.svg']
        assert ref['sha256']==digest and ref['bytes']==len(raw),p
        svg=ET.fromstring(raw)
        verses=[int(e.get('number')) for e in svg.iter() if e.get('class')=='ayahPolygon' and e.get('number')]
        assert verses,p
        starts.append(verses[0]);ordered.extend(verses)
        for e in svg.iter():
            assert e.tag.split('}')[-1] in {'svg','g','path','defs','clipPath','rect','title','desc'},(p,e.tag)
            assert not any(k.lower().split('}')[-1].startswith(('on','href')) or 'url(' in v for k,v in e.attrib.items()),p
        page_file=out/f'{num}.svg.gz'
        compressed=page_file.read_bytes() if page_file.exists() else None
        if compressed is None or gzip.decompress(compressed)!=raw:
            compressed=gzip.compress(raw,compresslevel=8,mtime=0)
            page_file.write_bytes(compressed)
        rows.append([digest,len(compressed)])
quran=json.loads((root/'data/quran.json').read_text())
assert ordered==[s['n']*1000+a for s in quran for a in range(1,len(s['ayahs'])+1)]
(out/'manifest.json').write_text(json.dumps({'edition':'KFGQPC Madinah Hafs','release':release,'source':source['base'],'pages':rows,'starts':starts,'bytes':sum(row[1] for row in rows)},separators=(',',':'))+'\n')
print(len(rows),'pages, bytes:',sum(row[1] for row in rows))
