"""List sentences whose tags pass the word count but probably mislabel a predicate as subject:
python3 -B scripts/generate/swete_wave/tag_lint.py D/BATCH...      (path without .out.json)
Flags a clause of 3+ words that is all `s`, or a clause with a copula (`vc`), a 2+ word subject and no `p`.
A hint, not an error: real lists and fragments are flagged too. The older, better tags run at about 2.5% of sentences;
a batch well above 5% needs its flagged sentences re-read. Exit status is always 0."""
import sys,json,re
from pathlib import Path
R=Path(__file__).resolve().parents[3]; sys.path.insert(0,str(R/'scripts/generate')); import swete_retag as RT
for a in sys.argv[1:]:
    p=Path(a); w=p.name.split('_')[0]; S=RT.sentences(json.loads((R/f'.generate-cache/lxx-syntax/extracted/{w}.json').read_text()))
    ss=json.loads(Path(a+'.out.json').read_text())['sentences']; n=0
    for x in ss:
        i=int(re.sub(r'\D','',str(x['id']))); t=x['tags'].split() if isinstance(x['tags'],str) else x['tags']
        if i not in S or len(S[i]['words'])!=len(t): print(p.name,i,'ID OR WORD COUNT DOES NOT MATCH',w); continue
        cl={}
        for y in t:
            m=re.match(r'(\d+)(.*)',y)
            if m: cl.setdefault(m[1],[]).append(m[2])
        bad=[c for c,r in cl.items() if (r.count('s')>=3 and not {'p','v','vc'}&set(r)) or ('vc' in r and 'p' not in r and r.count('s')>=2)]
        if bad: n+=1; print(p.name,f'S{i} clause',','.join(bad),' '.join(f"{q['surface']}[{y}]" for q,y in zip(S[i]['words'],t)))
    print(p.name,'sentences',len(ss),'flagged',n,f'{n/max(1,len(ss)):.1%}')
