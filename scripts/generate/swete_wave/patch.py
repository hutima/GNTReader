"""Add one correction to an open wave, on top of the text as it now stands:
python3 -B patch.py WORK VERSE BEFORE AFTER     BEFORE must occur exactly once in the current verse.
python3 -B patch.py --punct WORK...             removes doubled punctuation left at the end of a verse by a deletion.
Updates src/io/lxxManifest.ts and swete-plans/WORK-resolved.json. Then run `wave.py resume WAVE WORK...`."""
import sys,re,json
from pathlib import Path
R=Path(__file__).resolve().parents[3]; C=R/'.generate-cache/lxx-syntax'; M=R/'src/io/lxxManifest.ts'
def q(t): return "'"+t.replace('\\','\\\\').replace("'","\\'")+"'"
def patch(w,v,x,y):
    t=json.loads((C/'swete'/f'{w}.json').read_text())['base'][v]
    if t.count(x)!=1: sys.exit(f'{w} {v}: BEFORE occurs {t.count(x)} times')
    s=M.read_text(); i=s.index(f"work: '{w}'"); e=s.find("work: '",i+8); e=len(s) if e<0 else e; b=s[i:e]
    k=re.search(rf"^(\s*'{re.escape(v)}': )(.*),$",b,re.M); new=f'[{q(x)}, {q(y)}]'
    if k:
        old=k[2]; val=(old[:-1]+', '+new+']') if old.startswith('[[') else f'[{old}, {new}]'; b=b[:k.start()]+k[1]+val+','+b[k.end():]
    else:
        a=re.search(r'textCorrections: \{\n',b); b=b[:a.end()]+f"        '{v}': {new},\n"+b[a.end():]
    M.write_text(s[:i]+b+s[e:])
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
