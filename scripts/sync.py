import json, csv, io, re, unicodedata, urllib.request
from pathlib import Path
BASE='https://raw.githubusercontent.com/pierreewenlemetayer-dev/'
def get(url):
    with urllib.request.urlopen(url,timeout=90) as r: return r.read().decode('utf-8-sig')
def norm(s):
    return ''.join(c for c in unicodedata.normalize('NFD',s.upper().replace('œ','oe').replace('Œ','OE').replace('æ','ae').replace('Æ','AE')) if not unicodedata.combining(c))
def valid(s): return s.isalpha() and re.fullmatch('[A-Z]{5,}',norm(s))
raw=get(BASE+'natures/main/js/data.js')
data=json.JSONDecoder().raw_decode(raw.split('window.NATURES_DATA =',1)[1].lstrip())[0]
lex=json.loads(get(BASE+'lexilab/main/data/lexique.json'))
entries=lex['entries']
allowed={norm(w) for w in entries if valid(w)}
allowed.update(norm(w) for w in lex['excluded'] if valid(w))
lemmas={v[0].lower() for v in entries.values() if isinstance(v,list) and v and isinstance(v[0],str)}
targets={}
for word,classes in data:
    if not valid(word) or word.lower() not in lemmas: continue
    key=norm(word)
    if key in targets:
        continue
    targets[key]={'key':key,'word':word,'classes':classes}
    allowed.add(key)
assert len(targets)>2000 and len(allowed)>100000,(len(targets),len(allowed))
assert {'MANGEAIENT','MANGER','OISEAU'} <= allowed
Path('data').mkdir(exist_ok=True)
Path('data/targets.json').write_text(json.dumps(list(targets.values()),ensure_ascii=False,separators=(',',':'))+'\n')
Path('data/allowed.json').write_text(json.dumps(sorted(allowed),separators=(',',':'))+'\n')
print(len(targets),'cibles',len(allowed),'formes autorisées')
