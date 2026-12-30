"""settag.py D/BATCH ID "1s*3 1v - 2o*2"   replace one sentence's tags in an answered batch and print word[tag]: read it."""
import sys,json,re
from pathlib import Path
sys.path.insert(0,'scripts/generate'); import swete_retag as RT
b,i,t=sys.argv[1:4]; w=Path(b).name[:3]; i=int(i)
t=[x for p in t.split() for x in ([p.split('*')[0]]*int(p.split('*')[1]) if '*' in p else [p])]
q=RT.sentences(json.loads(Path(f'.generate-cache/lxx-syntax/extracted/{w}.json').read_text()))[i]
if len(q['words'])!=len(t): sys.exit(f'{i}: {len(q["words"])} words, {len(t)} tags')
p=Path(b+'.out.json'); d=json.loads(p.read_text()); h=[x for x in d['sentences'] if int(x['id'])==i]; assert len(h)==1
h[0]['tags']=' '.join(t); p.write_text(json.dumps(d,ensure_ascii=False)); print(i,' '.join(f"{z['surface']}[{y}]" for z,y in zip(q['words'],t)))
