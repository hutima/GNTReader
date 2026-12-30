"""old_tag_audit.py [--list WORK]   how many compiled sentences have implausible tags, by batch (no model needed).
A sentence is implausible when one clause holds 2+ finite verbs that are not joined as one predicate, or καί is tagged as a role of its own
between differently tagged words in most places, or an unambiguous masculine/feminine accusative outside an infinitive clause is `s`."""
import sys,json,re,unicodedata as ud
from pathlib import Path
R=Path(__file__).resolve().parents[3]; sys.path.insert(0,str(R/'scripts/generate')); import swete_retag as RT
C=R/'.generate-cache/lxx-syntax'; J=lambda p:json.loads(Path(p).read_text())
FIN=re.compile(r'\b(ind|subj|opt|imperat)\b'); k=lambda t:''.join(c for c in ud.normalize('NFD',t.lower()) if c.isalpha())
def why(q,t):
    W=q['words']; cl={}; out=[]
    for i,y in enumerate(t):
        m=re.match(r'(\d+)(.*)',y)
        if m: cl.setdefault(m[1],[]).append((i,m[2]))
    for c,r in cl.items():
        f=[i for i,x in r if x in('v','vc') and FIN.search(W[i]['parsing'] or '')]
        if len(f)>1: out.append('verbs'); break
    kai=[i for i in range(1,len(t)-1) if k(W[i]['surface'])=='και']; odd=[i for i in kai if t[i]!='-' and t[i] not in(t[i-1],t[i+1])]
    if len(odd)>=2 and len(odd)*2>len(kai): out.append('kai')
    for i,y in enumerate(t):
        m=re.match(r'(\d+)s$',y); p=W[i]['parsing'] or ''
        if m and re.search(r'\b(masc|fem)\b[^/]* acc\b',p) and 'nom' not in p and not any(x[0] in('v',) and re.search(r'\binf\b|ptc',W[j]['parsing'] or '') for j,x in cl[m[1]]): out.append('acc'); break
    return out
if __name__=='__main__':
    lst=sys.argv[2] if '--list' in sys.argv else None; T=[0,0]
    for d in sorted((C/'chunks').glob('[0-9][0-9][0-9]')):
        w=d.name
        if lst and w!=lst: continue
        S=RT.sentences(J(C/f'extracted/{w}.json')); n=b=0; per=[]
        for f in sorted(d.glob('*.json')):
            x=y=0
            for s in J(f)['sentences']:
                q=S.get(s['id']); t=s['tags'].split() if isinstance(s['tags'],str) else s['tags']
                if q is None or len(q['words'])!=len(t): continue
                r=why(q,t); x+=1; y+=bool(r)
                if r and lst: print(w,s['id'],','.join(r),' '.join(f"{z['surface']}[{g}]" for z,g in zip(q['words'],t))[:300])
            n+=x; b+=y; per.append(round(100*y/max(1,x)))
        T[0]+=n; T[1]+=b
        if n and not lst: print(w,n,'sentences',b,f'{b/n:.1%}','per batch %:',*per)
    print('TOTAL',*T,f'{T[1]/max(1,T[0]):.1%}')
