"""doubles.py WORK...   passages of 25+ letters that stand in two verses at most 4 apart now, but not in the source text.
Wong prints lettered verses (36:4a) inside the main verse, so an accepted insertion can repeat text we hold under the letter.
Uses the current text; --plan adds edits not yet applied. Real refrains also stood twice in the source, so they are not listed."""
import sys,json,difflib
from pathlib import Path
sys.dont_write_bytecode=True; a=sys.argv[1:]; plan='--plan' in a; works=[x for x in a if x!='--plan']; sys.argv=['x']; sys.path.insert(0,str(Path(__file__).resolve().parent))
import review as R
N=25; nx=lambda t:R.pl.plain_key(''.join(t.split()))
def grams(t): return {t[i:i+N]:i for i in range(len(t)-N,-1,-1)}
def doubles(d,cur):
    src=d['original']; ks=list(cur); new={v:nx(cur[v]) for v in ks}; old={v:nx(src.get(v,'')) for v in ks}; G=[grams(new[v]) for v in ks]; out=[]
    for i,v in enumerate(ks):
        for j in range(i,min(len(ks),i+5)):
            u=ks[j]; hit=[g for g in G[i] if new[v].count(g)>1] if i==j else G[i].keys()&G[j].keys()
            # a run that both source verses already had (12-letter probe, to allow scan errors) is a refrain
            hit=[g for g in hit if not (any(g[k:k+12] in old[v] for k in(0,6,13)) and any(g[k:k+12] in old[u] for k in(0,6,13)) and (i!=j or old[v].count(g[6:18])>1))]
            if hit: p=min(G[i][g] for g in hit); out.append((v,u,len(hit)+N-1,new[v][p:p+70]))
    return out
def lettered(x): return x[0]!=x[1] and x[1].startswith(x[0]) and x[1][len(x[0]):].isalpha()   # 36:4 = 36:4a is always a mistake
if __name__=='__main__':
    for w in works:
        d=R.J(R.C/'swete'/f'{w}.json'); o=doubles(d,R.state(w)['base'] if plan else d['base'])
        for x in o: print(w,x[0],'=',x[1],x[2],'letters:',x[3],'<< LETTERED VERSE, REMOVE' if lettered(x) else '')
        print(w,'doubled',len(o),flush=True)
