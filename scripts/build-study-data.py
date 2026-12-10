"""Convert the cited Tafsir Center DB and AlQuran Cloud tajweed response to app data."""
import gzip, json, sqlite3, re, sys
from pathlib import Path

root = Path(__file__).resolve().parents[1] / 'data'
quran = json.loads((root / 'quran.json').read_text())
expected = [(s['n'], n) for s in quran for n in range(1, len(s['ayahs'])+1)]

def save(path, data):
    path.parent.mkdir(exist_ok=True, parents=True)
    payload = json.dumps(data, ensure_ascii=False, separators=(',', ':')).encode('utf-8')
    path.write_bytes(gzip.compress(payload, compresslevel=6, mtime=0) if path.suffix=='.gz' else payload)
    print(path.relative_to(root), path.stat().st_size)

with sqlite3.connect(Path(sys.argv[1]).resolve().as_uri()+'?mode=ro', uri=True) as db:
    for name in ('moyassar', 'saadi', 'baghawy', 'katheer', 'tabary'):
        rows = db.execute(f'SELECT sura,aya,tafsir FROM tafsir_{name} ORDER BY sura,aya').fetchall()
        assert [(s,a) for s,a,_ in rows] == expected, name
        surahs = [[] for _ in quran]
        prev = None
        for s,a,text in rows:
            text = re.sub(r'<br\s*/?>|</?p>|</div>', '\n', text.replace('\r\n','\n').replace('\r','\n'))
            text = text.replace('\ufeff','').replace('[as1]','').replace('[as2]','')
            text = text.replace('¬',' (').replace('¥',') ').strip()
            if not text:
                print('Source has only formatting markers:',name,s,a)
                text = None
            surahs[s-1].append(a-2 if a>1 and text==prev else text)
            prev = text
        save(root / 'tafsir' / (f'{name}.json'+('' if name in ('moyassar','saadi') else '.gz')),surahs)

surahs = json.loads(Path(sys.argv[2]).read_text())['data']['surahs']
assert [(s['number'],a['numberInSurah']) for s in surahs for a in s['ayahs']] == expected
# Keep this edition's spelling and diacritics. Do not project tags onto a different edition.
# Fall back to the regular Quran edition for 32:3, whose tajweed source has malformed editorial text.
for s in surahs:
    for a in s['ayahs']:
        if (s['number'],a['numberInSurah'])==(32,3):
            a['text'] = ''
        t = a['text']
        depth = 0
        for m in re.finditer(r'\[([hslnpmqocfwiaudbg])(?::\d+)?\[|[\[\]]', t):
            if m[1]: depth += 1
            elif m[0]==']':
                depth -= 1
                assert depth >= 0, (s['number'],a['numberInSurah'])
            else: raise ValueError((s['number'],a['numberInSurah']))
        assert depth == 0, (s['number'],a['numberInSurah'])
save(root/'tajweed.json',[[a['text'] for a in s['ayahs']] for s in surahs])
