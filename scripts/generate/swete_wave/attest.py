"""attest.py [--drop] BATCH|WORK ... : flag edits introducing words not attested by Wong/Jasinski at that verse (+-1), or deleting words the witness has, or not bringing the verse closer to a witness.
Run it before the edits are applied to the manifest.
WORK audits <work>-resolved.json; --drop removes flagged UNATTESTED edits there."""
import sys,json,re,difflib,pickle,unicodedata as ud
from pathlib import Path
R=Path(__file__).resolve().parents[3]; P=R/'.generate-cache/lxx-syntax/swete-plans'; S=R/'.generate-cache/lxx-syntax'
cf=S/'witnesses.pickle'
if cf.exists(): W,JA=pickle.loads(cf.read_bytes())
else:
    sys.path.insert(0,str(R/'scripts/generate')); import swete_inventory,swete_sources
    W=swete_inventory.inspect(R)[0]; JA=swete_sources.load(R); cf.write_bytes(pickle.dumps((W,JA)))
def key(s): return ''.join(c for c in ud.normalize('NFD',s) if ud.category(c)[0]=='L' and c not in 'ʼ').lower().replace('ς','σ')
def acc(s): return ''.join(c for c in ud.normalize('NFD',s).replace('\u0300','\u0301').lower() if ud.category(c)[0] in 'LM' and c not in 'ʼ').replace('ς','σ')
def toks(s): return [t for t in re.split(r"[\s,.;·:()\[\]—\-'’ʼ᾽᾿]+",re.sub(r"[IVXLC0-9⁰¹²³⁴⁵⁶⁷⁸⁹]+(?=[\u0370-\u1fff])",'',s)) if key(t)]
IX={}
def text(w,v):
    if w not in IX:
        ix={}
        for src in (W.get(w,{}),JA.get(w,{})):
            for k,t in src.items():
                m=re.search(r'(\d+:)?(\d+)\w*$',k)
                if m: ix.setdefault((m[1] or '',int(m[2])),[]).append(t)
        IX[w]=ix
    m=re.search(r'(\w+:)?(\d+)',v); c=m[1] or ''; n=int(m[2]); ix=IX[w]
    return ' '.join(t for x in range(n-1,n+2) for t in ix.get((c,x),[]))
def single(w,v):
    text(w,v); m=re.search(r'(\w+:)?(\d+)',v); return IX[w].get((m[1] or '',int(m[2])),[])
def near(cur,wits):
    ks=[key(t) for t in toks(cur)]
    return max((difflib.SequenceMatcher(None,ks,[key(t) for t in toks(x)],autojunk=False).ratio() for x in wits),default=0)
def base(w):
    b=dict(json.loads((R/f'.generate-cache/lxx-syntax/swete/{w}.json').read_text())['base'])
    for v,ps in json.loads((P/f'{w}.json').read_text())['auto_apply'].items():
        for x,y in ps:
            if b[v].count(x)==1: b[v]=b[v].replace(x,y,1)
    return b
def flag(w,u,b,a):
    wt=text(w,u['verse'])+' '+u.get('wong','')+' '+(u.get('jasinski') or ''); K={key(t) for t in toks(wt)}; A={acc(t) for t in toks(wt)}
    bk=[key(t) for t in toks(b)]; ba=[acc(t) for t in toks(b)]; at=toks(a); out=[]
    un=[t for t in at if key(t) not in bk and key(t) not in K]
    form=[t for t in at if acc(t) not in ba and acc(t) not in A and t not in un]
    if un: out.append('UNATTESTED '+' '.join(un))
    if form: out.append('FORM '+' '.join(form))
    ak=[key(t) for t in at]; lost=[t for t in set(bk) if bk.count(t)>ak.count(t) and t in K and bk.count(t)==1 and len(t)>1]
    if lost: out.append('DELETES '+' '.join(lost))
    return out
drop='--drop' in sys.argv
for x in [y for y in sys.argv[1:] if y!='--drop']:
    w=x[:3]; un=json.loads((P/f'{w}.json').read_text())['unresolved']; res=len(x)==3; f=P/f'{w}-resolved.json' if res else P/f'resolve-work/{x}.out.json'; d=json.loads(f.read_text())
    items=[(i['id'],i['verse'],*i['pair']) for i in d['accepted']] if res else [(i['id'],un[i['id']]['verse'],i['before'],i['after']) for i in d['apply']]
    bad=set(); n=0; cur=base(w)
    for i,v,b,a in items:
        u=un[i] if isinstance(i,int) and i<len(un) and un[i]['verse']==v else {'verse':v}
        o=flag(w,u,b,a)
        # Whole-verse test: catches attested words inserted in the wrong place. Needs unapplied text.
        N=lambda t:ud.normalize('NFC',t)
        cv=N(cur.get(v,'')); nb,na=N(b),N(a)
        if cv.count(nb)!=1: o.append('ANCHOR NOT UNIQUE')
        else:
            cur[v]=cv; b0,a0=b,a; b,a=nb,na; nxt=cv.replace(b,a,1); wits=[text(w,v),*(t for t in single(w,v))]; p0,p1=near(cur[v],wits[1:]),near(nxt,wits[1:]); cur[v]=nxt
            if p0>=0.5 and (p1<p0-1e-9 or (p1<=p0 and [key(t) for t in toks(b)]!=[key(t) for t in toks(a)])): 
                ins=[t for t in a.split() if t not in b.split()]; best=(p0,None)
                if len(ins)==1:
                    rest=[t for t in a.split() if t!=ins[0]]
                    for k in range(len(rest)+1):
                        c=' '.join(rest[:k]+ins+rest[k:]); best=max(best,(near(cv.replace(b,c,1),wits[1:]),c),key=lambda z:z[0])
                o.append(f'NOT CLOSER {p0:.3f}->{p1:.3f}'+(f' TRY {best[1]}' if best[1] else ''))
        if o: n+=1; print(x,i,v,'|',b,'=>',a,'||',' ; '.join(o),'|| W:',u.get('wong','')[:90])
        if any(q.startswith('UNATT') for q in o): bad.add((i,v,b))
    print(x,'edits',len(items),'flagged',n)
    if drop and res:
        d['accepted']=[i for i in d['accepted'] if (i['id'],i['verse'],i['pair'][0]) not in bad]; d['dropped_unattested']=len(bad); d['accepted_count']=len(d['accepted']); f.write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n')
