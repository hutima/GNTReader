"""Compare new tags with the wave's backed-up old tags, for sentences whose letters did not change (accents or capitals only):
python3 -B scripts/generate/swete_wave/tag_compare.py WAVE WORK_WAVE_bNNNN...      each word prints as word[old|new]
python3 -B scripts/generate/swete_wave/tag_compare.py --restore WAVE BATCH ID...   put the old tags back for those sentence ids
Good batches agree on 85-95% of words. Sentences under 55% are printed: read them, since the old tags are often the better ones."""
import sys,json,re,unicodedata as ud
from pathlib import Path
R=Path(__file__).resolve().parents[3]; sys.path.insert(0,str(R/'scripts/generate')); import swete_retag as RT
C=R/'.generate-cache/lxx-syntax'; J=lambda p:json.loads(Path(p).read_text())
k=lambda t:''.join(c for c in ud.normalize('NFD',t.lower()) if c.isalpha()).replace('ς','σ')
key=lambda q:tuple(k(z['surface']) for z in q['words']); role=lambda t:re.sub(r'^\d+','',t); sp=lambda t:t.split() if isinstance(t,str) else t
a=sys.argv[1:]; res=a[0]=='--restore'; a=a[1:] if res else a; wave=a[0]; B=C/'swete-wave-backup'/wave; O=B/'.generate-cache/lxx-syntax'
for b in ([a[1]] if res else a[1:]):
    w=b.split('_')[0]; o=RT.sentences(J(O/f'extracted/{w}.json')); n=RT.sentences(J(C/f'extracted/{w}.json'))
    old={s['id']:sp(s['tags']) for f in (O/'chunks'/w).glob('*.json') for s in J(f)['sentences']}; by={key(q):i for i,q in o.items()}
    p=B/f'work/{b}.out.json'; d=J(p); eq=tot=sn=0; low=[]
    for x in d['sentences']:
        i=int(re.sub(r'\D','',str(x['id']))); j=by.get(key(n[i])); t=sp(x['tags'])
        if j not in old or len(old[j])!=len(t): continue
        if res and str(i) in a[2:]: x['tags']=' '.join(old[j]); print('restored',i); continue
        m=sum(role(y)==role(z) for y,z in zip(t,old[j])); eq+=m; tot+=len(t); sn+=1
        if m/len(t)<.55 and len(t)>4: low.append(f'  S{i} '+' '.join(f"{q['surface']}[{y}|{z}]" for q,y,z in zip(n[i]['words'],old[j],t)))
    if res: p.write_text(json.dumps(d,ensure_ascii=False))
    else: print('\n'.join([f'{b} comparable {sn} same role {eq/max(1,tot):.0%}',*low]))
