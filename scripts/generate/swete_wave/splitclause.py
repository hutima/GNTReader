"""splitclause.py D/BATCH ID OP...   correct one sentence without counting tags, then renumber clauses by first appearance. Prints the result.
OPs run left to right; A..B is a range of words by surface (A alone = one word, A#2 = its second occurrence); `-` tags stay as they are:
  A..B          these words become a new clause          A..B=role     change their role only (A=- unroles a conjunction)
  A..B@C        they join the clause of word C           A..B@C=role   both"""
import sys,json,re,unicodedata as ud
from pathlib import Path
sys.dont_write_bytecode=True; sys.path.insert(0,str(Path(__file__).resolve().parents[1])); import swete_retag as RT
def ops(words,tags,a):
    words=[ud.normalize('NFC',q) for q in words]; a=[ud.normalize('NFC',o) for o in a]
    sp=[None if y=='-' else [re.match(r'\d+',y)[0],re.sub(r'^\d+','',y)] for y in tags]
    def at(w,lo=0):
        s,_,n=w.partition('#'); ix=[i for i,q in enumerate(words) if q==s and (n or i>=lo)]
        if not ix: sys.exit(f'word not found: {w}')
        if int(n or 1)>len(ix): sys.exit(f'{w}: only {len(ix)} found')
        return ix[int(n or 1)-1]
    for k,o in enumerate(a):
        o,_,role=o.partition('='); o,_,to=o.partition('@'); x,_,y=o.partition('..'); i=at(x); j=at(y,i) if y else i
        if j<i: sys.exit(f'empty range {o}')
        c=sp[at(to)][0] if to else None if role else f'n{k}'
        if role=='-': sp[i:j+1]=[None]*(j+1-i); continue
        for z in sp[i:j+1]:
            if z: z[0]=c or z[0]; z[1]=role or z[1]
    num={}
    return ['-' if z is None else f"{num.setdefault(z[0],len(num)+1)}{z[1]}" for z in sp]
if __name__=='__main__':
    b,i,*a=sys.argv[1:]; f=Path(b+'.out.json'); d=json.loads(f.read_text()); w=f.name[:3]; i=int(re.sub(r'\D','',i))
    q=RT.sentences(json.loads(Path(f'.generate-cache/lxx-syntax/extracted/{w}.json').read_text()))[i]['words']
    x=next(x for x in d['sentences'] if int(re.sub(r'\D','',str(x['id'])))==i); s=isinstance(x['tags'],str)
    t=ops([z['surface'] for z in q],x['tags'].split() if s else x['tags'],a); x['tags']=' '.join(t) if s else t
    f.write_text(json.dumps(d,ensure_ascii=False)); print(i,' '.join(f"{z['surface']}[{y}]" for z,y in zip(q,t)))
