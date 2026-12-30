"""stops.py [--queue] WORK...   commas the scan misread as full stops: ours has `.` before a lowercase word where Wong has `,`.
They split one sentence into two, so fix them before tagging. --queue adds them to pending-patches.json (then run pending.py, resume)."""
import sys,json,pickle,re,difflib,unicodedata as ud
from pathlib import Path
R=Path(__file__).resolve().parents[3]; C=R/'.generate-cache/lxx-syntax'; F=C/'pending-patches.json'
f=lambda t:''.join(c for c in ud.normalize('NFD',t.lower()) if c.isalpha()).replace('ς','σ')
def stops(w,W):
    X={k.split('.',1)[-1]:t for k,t in W.get(w,{}).items()}
    for v,t in json.loads((C/f'swete/{w}.json').read_text())['base'].items():
        if v not in X: continue
        T=list(re.finditer(r'\S+',t)); a=[m[0] for m in T]; c=X[v].split()
        for i,k,n in difflib.SequenceMatcher(None,[f(x) for x in a],[f(x) for x in c],False).get_matching_blocks():
            for d in range(n):
                j=i+d
                if a[j].endswith('.') and not a[j].endswith('..') and c[k+d].endswith(',') and j+1<len(a) and a[j+1][0].islower():
                    s=j   # widen to the left until the passage is unique in the verse
                    while s>0 and t.count(t[T[s].start():T[j+1].end()])>1: s-=1
                    x=t[T[s].start():T[j+1].end()]; p=T[j].end()-1-T[s].start()
                    if t.count(x)==1: yield [w,v,x,x[:p]+','+x[p+1:]]
if __name__=='__main__':
    a=sys.argv[1:]; q='--queue' in a; W,_=pickle.loads((C/'witnesses.pickle').read_bytes()); L=json.loads(F.read_text()); n=0
    for w in [x for x in a if x!='--queue']:
        h=[x for x in stops(w,W) if x not in L]; n+=len(h); print(w,'misread stops',len(h))
        if q: L+=h
        else: [print('  ',x[1],x[2],'=>',x[3]) for x in h[:400]]
    if q: F.write_text(json.dumps(L,ensure_ascii=False,indent=0)); print('queued',n)
