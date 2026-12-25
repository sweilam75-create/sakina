#!/usr/bin/env python3
"""Verify original page and companion data against a copy of the pinned manifest."""
from hashlib import sha256
from pathlib import Path
from xml.etree.ElementTree import fromstring
import gzip
import json
import sys
root=Path(__file__).resolve().parents[1]
base=root/'data/print/hafs-v1_1_1'
up={i['name']:i for i in json.loads(Path(sys.argv[1]).read_bytes())['files']}
pack=json.loads(gzip.decompress((base/'ayah-metadata.json.gz').read_bytes()))
local=json.loads((base/'manifest.json').read_bytes())
assert set(pack)=={f'{p:03}.json' for p in range(1,605)}
all_ids=[]
view_boxes={}
for p in range(1,605):
    name=f'{p:03}'
    j=pack[f'{name}.json'].encode()
    z=(base/f'{name}.svg.gz').read_bytes()
    svg=gzip.decompress(z)
    for ext,b in [('svg',svg),('json',j)]:
        ref=up[f'hafs-kfqc/{name}.{ext}']
        assert len(b)==ref['bytes'] and sha256(b).hexdigest()==ref['sha256'],(p,ext)
    assert [sha256(svg).hexdigest(),len(z)]==local['pages'][p-1]
    tree=fromstring(svg)
    view=tree.get('viewBox');view_boxes[view]=view_boxes.get(view,0)+1
    a=[int(x.get('number')) for x in tree.iter() if x.get('class')=='ayahPolygon']
    data=json.loads(j)
    b=[x['surahNumber']*1000+x['ayahNumber'] for x in data]
    assert a==b and a[0]==local['starts'][p-1],p
    assert all(x.get('polygon') and isinstance(x.get('x'),(int,float)) and isinstance(x.get('y'),(int,float)) for x in data)
    all_ids+=a
quran=json.loads((root/'data/quran.json').read_bytes())
assert all_ids==[c['n']*1000+i for c in quran for i in range(1,len(c['ayahs'])+1)]
assert len(all_ids)==len(set(all_ids))==6236
print('604 original SVGs, 604 original JSONs, all 6,236 ordered ayah IDs and page starts match:',view_boxes)
