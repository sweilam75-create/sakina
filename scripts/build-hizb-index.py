"""Build the 60 Hizb start references from Tanzil v1.0; compare with Quran.com.

Input: original https://tanzil.net/res/text/metadata/quran-data.xml (CC BY)
and https://api.quran.com/api/v4/hizbs (verification only).
Usage: python scripts/build-hizb-index.py quran-data.xml hizbs.json
"""
import bisect, gzip, json, re, sys
from pathlib import Path
from xml.etree import ElementTree as ET

root = Path(__file__).resolve().parents[1]
source = ET.parse(sys.argv[1]).getroot()
assert source.attrib['version'] == '1.0' and source.attrib['license'] == 'cc-by'
quarters = source.findall('./hizbs/quarter')
assert [int(e.attrib['index']) for e in quarters] == list(range(1, 241))
refs = [int(e.attrib['sura']) * 1000 + int(e.attrib['aya']) for e in quarters[::4]]
validation = json.loads(Path(sys.argv[2]).read_text())['hizbs']
assert [x['hizb_number'] for x in validation] == list(range(1, 61))
for ref, h in zip(refs, validation):
    positions = h['verse_mapping']
    s = min(positions, key=int)
    assert ref == 1000 * int(s) + int(positions[s].split('-')[0]), h['hizb_number']
plates = root/'data/print/hafs-v1_1_1'
starts = json.loads((plates/'manifest.json').read_text())['starts']
assert len(starts) == 604 and sorted(set(refs)) == refs
for ref in refs:
    p = bisect.bisect_right(starts, ref)
    svg = gzip.decompress((plates/f'{p:03}.svg.gz').read_bytes())
    assert re.search(rb'<path\b(?=[^>]*\bclass="ayahPolygon")(?=[^>]*\bnumber="'+f'{ref:06}'.encode()+rb'")', svg), (ref, p)
(root/'data/hizb-starts.json').write_text(json.dumps(refs,separators=(',', ':'))+'\n')
print('All 60 Tanzil references corroborated by Quran.com and located on the actual Madina plates.')
