"""List sentences whose tags pass the word count but probably mislabel a predicate as subject:
python3 -B scripts/generate/swete_wave/tag_lint.py D/BATCH...      (path without .out.json)
Flags a clause of 3+ words that is all `s`, or a clause with a copula (`vc`), a 2+ word subject and no `p`.
A hint, not an error: real lists and fragments are flagged too. The older, better tags run at about 2.5% of sentences;
a batch well above 5% needs its flagged sentences re-read. Exit status is always 0."""
import sys,json,re,unicodedata as ud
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
        W=S[i]['words']; k=lambda q:''.join(c for c in ud.normalize('NFD',q['surface'].lower()) if c.isalpha()); hint=[]
        for q,y in zip(W,t):   # accusative noun or adjective tagged subject in a clause without an infinitive
            c=re.match(r'\d*',y)[0]
            if y.endswith('s') and re.search(r'\b(masc|fem)\b.* acc\b',q['parsing'] or '') and not re.search(r'\b(nom|voc)\b',q['parsing']) and not any(z[len(c):] in('v','vc') and z.startswith(c) and 'inf' in (r['parsing'] or '') for r,z in zip(W,t)): hint.append('ACC '+q['surface'])
        for j,(q,y) in enumerate(zip(W,t)):
            c=re.match(r'\d*',y)[0]; r=cl.get(c,[])
            # A shifted tag sequence can have the correct total length.
            verbal = y[len(c):] in ('v', 'vc', 'aux')
            pos = q.get('pos')
            if (pos in ('verb', 'infinitive') and not verbal) or (
                pos in ('noun', 'article', 'preposition', 'conjunction', 'propernoun') and verbal
            ):
                hint.append(f"CHECK {q['surface']}[{y}] ({pos})")
            if pos == 'article' and j + 1 < len(W) and W[j + 1].get('pos') in (
                'noun', 'propernoun', 'adjective'
            ) and y != t[j + 1]:
                hint.append(f"CHECK {q['surface']} {W[j + 1]['surface']} (article)")
            if k(q) in('τις','τι') and y==c+'s' and not {'v','p'}&set(r) and len(r)>1: hint.append('QUESTION WORD IS p')
            if k(q)=='ονομα' and y==c+'s' and not {'v','p'}&set(r) and len(r)>2: hint.append('THE NAME IS p')
        bad+=hint[:4]
        if bad: n+=1; print(p.name,f'S{i} clause',','.join(bad),' '.join(f"{q['surface']}[{y}]" for q,y in zip(S[i]['words'],t)))
    print(p.name,'sentences',len(ss),'flagged',n,f'{n/max(1,len(ss)):.1%}')
