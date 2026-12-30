"""List sentences whose tags pass the word count but probably mislabel a predicate as subject:
python3 -B scripts/generate/swete_wave/tag_lint.py D/BATCH...      (path without .out.json)
Flags a clause of 3+ words that is all `s`, or a clause with a copula (`vc`), a 2+ word subject and no `p`.
A hint, not an error: real lists and fragments are flagged too. The older, better tags run at about 2.5% of sentences;
a batch well above 5% needs its flagged sentences re-read. Exit status is always 0.
MERGED = two finite verbs under one clause number. GEN = a possessive or other genitive tagged adv after its noun. PTC = a participle tagged adv.
GENP = a possessive tagged p after its subject noun (never do this to silence a flag). VOC = a vocative, or the person a command addresses, tagged s (it is adv). VC = vc on a verb that is not a copula. Shipped books have about 0-3% of sentences with these ("drift"). Above 8% means the worker lost track."""
import sys,json,re,unicodedata as ud
from pathlib import Path
R=Path(__file__).resolve().parents[3]; sys.path.insert(0,str(R/'scripts/generate')); import swete_retag as RT
for a in sys.argv[1:]:
    p=Path(a); w=p.name.split('_')[0]; S=RT.sentences(json.loads((R/f'.generate-cache/lxx-syntax/extracted/{w}.json').read_text()))
    ss=json.loads(Path(a+'.out.json').read_text())['sentences']; n=dn=0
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
        # Drift: a tired worker merges clauses, turns possessives into adv and calls participles adv or vc. Good batches score near zero.
        fin={}; sp=[(re.match(r'\d*',y)[0],re.sub(r'^\d+','',y)) for y in t]; drift=[]
        for j,(q,(c,r)) in enumerate(zip(W,sp)):
            g=q['parsing'] or ''; ptc='ptc' in g or 'part' in g or q.get('pos')=='participle'
            if r in('v','vc') and re.search(r'\b(ind|subj|imp|opt|imper)\b',g): fin.setdefault(c,[]).append(q['surface'])
            if r=='vc' and k({'surface':q.get('lemma') or ''}) not in('ειμι','γινομαι','υπαρχω','καθιστημι'): drift.append(f"VC {q['surface']}")
            if ptc and r=='adv' and not (re.search('nom|voc',g) and any(u==(c,'v') and re.search('imperat',z['parsing'] or '') for z,u in zip(W,sp))) and not any(z.get('pos')=='preposition' and u==(c,r) for z,u in zip(W[max(0,j-12):j],sp[max(0,j-12):j])): drift.append(f"PTC {q['surface']}")
            if j and r=='adv' and re.search(r'\bgen\b',g) and not re.search('nom|acc|dat',g) and sp[j-1][0]==c and sp[j-1][1] in('s','o','p','io') and W[j-1].get('pos') in('noun','propernoun','adjective'): drift.append(f"GEN {W[j-1]['surface']} {q['surface']}")
            if j and r=='p' and sp[j-1]==(c,'s') and re.search(r'\bgen\b',g) and not re.search('nom|acc|dat',g): drift.append(f"GENP {W[j-1]['surface']} {q['surface']}")
            if r=='s' and re.search(r'\bvoc\b',g) and 'nom' not in g: drift.append(f"VOC {q['surface']}")
        for c in {c for (c,r),q in zip(sp,W) if r=='v' and re.search(r'imperat.*2nd',q['parsing'] or '')}:
            sub=[q for q,z in zip(W,sp) if z==(c,'s')]
            if sub and not any(k(q) in('συ','υμεισ','υμεις','εκαστος','παντες') for q in sub): drift.append(f"VOC {sub[0]['surface']}")
        drift=['MERGED '+'/'.join(v) for v in fin.values() if len(v)>1]+drift; dn+=bool(drift); bad+=drift[:5]
        if bad: n+=1; print(p.name,f'S{i} clause',','.join(bad),' '.join(f"{q['surface']}[{y}]" for q,y in zip(S[i]['words'],t)))
    print(p.name,'sentences',len(ss),'flagged',n,f'{n/max(1,len(ss)):.1%}','drift',dn,f'{dn/max(1,len(ss)):.1%}')
