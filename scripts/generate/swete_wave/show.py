"""show.py D WORK REGEX   word[tag] of the answered sentences matching REGEX. Keep REGEX narrow: output is long."""
import sys,json,re
from pathlib import Path
sys.path.insert(0,'scripts/generate'); import swete_retag as RT
D,w,rx=sys.argv[1:4]; S=RT.sentences(json.loads(Path(f'.generate-cache/lxx-syntax/extracted/{w}.json').read_text()))
for f in sorted(Path(D).glob(f'{w}_*.out.json')):
    for x in json.loads(f.read_text())['sentences']:
        q=S.get(x['id']); t=x['tags'].split() if isinstance(x['tags'],str) else x['tags']
        if q is None: print('no',x['id'],f.name); continue
        s=' '.join(z['surface'] for z in q['words'])
        if re.search(rx,s): print(f.name.split('_')[-1][:5],x['id'],' '.join(f"{z['surface']}[{y}]" for z,y in zip(q['words'],t))[:600])
