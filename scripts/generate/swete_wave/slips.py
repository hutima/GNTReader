"""shifted.py : sentences where finite verbs are not tagged v/vc/aux or connectives are tagged as verbs (tags slipped along the words)."""
import sys,json,re
from pathlib import Path
sys.path.insert(0,'scripts/generate'); import swete_retag as RT
C=Path('.generate-cache/lxx-syntax'); out=[]; one=[]
for d in sorted((C/'chunks').iterdir()):
    w=d.name
    if not re.fullmatch(r'\d{3}',w): continue
    S=RT.sentences(json.load(open(C/f'extracted/{w}.json')))
    for f in sorted(d.glob('*.json')):
        for r in json.load(open(f))['sentences']:
            W=S[r['id']]['words']; t=r['tags'].split(); bad=[]
            for i,z in enumerate(W):
                m=json.dumps(z,ensure_ascii=False)
                fin=z['pos']=='verb' and re.search(r'\b(ind|subj|imperat|opt)\b',z['parsing'] or '')
                if fin and not re.search(r'\d(v|vc|aux)$',t[i]) and z['lemma'] not in('ἰδού','ὁράω','ἄγω'): bad.append(i)
                if z['lemma'] in('καί','δέ','ὁ','γάρ') and re.search(r'\d(v|vc)$',t[i]) and not (z['lemma']=='ὁ' and i+1<len(t) and re.search(r'\d(v|vc)$',t[i+1])) and not(z['lemma']=='ὁ'): bad.append(i)
            if len(bad)>=2: out.append((w,r['id'],len(bad),len(t)))
            elif bad: one.append((w,r['id'],bad[0]+1,W[bad[0]]['surface'],t[bad[0]]))
print(len(out),'sentences',sum(x[3] for x in out),'words'); print(out)
print(len(one),'with one'); print(one)
