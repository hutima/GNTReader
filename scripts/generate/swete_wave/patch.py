"""Add one correction to an open wave, on top of the text as it now stands:
python3 -B patch.py WORK VERSE BEFORE AFTER     BEFORE must occur exactly once in the current verse.
python3 -B patch.py --punct WORK...             removes doubled punctuation left at the end of a verse by a deletion.
Updates public/lxx/*.xml, lxx-scan-corrections.json and swete-plans/WORK-resolved.json. Then run `wave.py resume WAVE WORK...`."""
import sys,re,json
from pathlib import Path
R=Path(__file__).resolve().parents[3]; C=R/'.generate-cache/lxx-syntax'
sys.dont_write_bytecode=True; sys.path.insert(0,str(R/'scripts/generate'))
import lxx_text
def patch(w,v,x,y):
    try: lxx_text.replace_once(w,v,x,y)
    except (KeyError,ValueError) as e: sys.exit(f'not applied: {e}')
    f=C/'swete-plans'/f'{w}-resolved.json'; d=json.loads(f.read_text()); d['accepted'].append({'id':'patch','verse':v,'kind':'patch','pair':[x,y]}); d['accepted_count']=len(d['accepted']); f.write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n')
    for z in sorted((C/'swete-wave-backup').glob('*/applied-summary.json'),key=lambda z:-z.stat().st_mtime):   # the open wave must know the verse changed
        d=json.loads(z.read_text())
        if w in d['works']:
            n=d['works'][w]['new_verses']; n+=[v] if v not in n else []; z.write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n'); break
    print(w,v,x[-40:],'=>',y[-40:])
if sys.argv[1]=='--punct':
    for w in sys.argv[2:]:
        for v,t in json.loads((C/'swete'/f'{w}.json').read_text())['base'].items():
            m=re.search(r'\S+[.·;,]\s+[.,·;]\s*$',t)
            if m: patch(w,v,m[0].rstrip(),re.sub(r'\s+[.,·;]$','',m[0].rstrip()))
else: patch(*sys.argv[1:])
