"""Correct the text of a wave whose batches are already tagged, without tagging again:
port.py save WAVE WORK...    keep every answered sentence, and set the batches of these works aside (work-ported/)
   then patch.py / pending.py, and `wave.py resume WAVE WORK...`
port.py fill WAVE WORK...    answer the new _b batches from the saved tags. A sentence that only lost its first or last words keeps the other tags.
   It prints those, and what is left to tag, as word[tag]: read them. Save new tags by hand with settag.py."""
import sys,json
from pathlib import Path
R=Path(__file__).resolve().parents[3]; C=R/'.generate-cache/lxx-syntax'; J=lambda p:json.loads(Path(p).read_text()); sys.path.insert(0,str(R/'scripts/generate')); import swete_retag as RT
cmd,wave,*works=sys.argv[1:]; B=C/'swete-wave-backup'/wave; D=B/'work'; P=B/'work-ported'; sp=lambda t:t.split() if isinstance(t,str) else list(t)
if cmd=='save':
    P.mkdir(exist_ok=True)
    for w in works:
        F=P/f'{w}.saved.json'
        if F.exists(): sys.exit(f'{F} exists: this work was saved already')
        S=RT.sentences(J(C/f'extracted/{w}.json')); L=[]
        for f in sorted(D.glob(f'{w}_*.out.json')):
            for x in J(f)['sentences']:
                q=S[int(x['id'])]; assert len(q['words'])==len(sp(x['tags'])),(w,x['id']); L.append({'words':[z['surface'] for z in q['words']],'tags':sp(x['tags']),**({'ocr':x['ocr']} if 'ocr' in x else {})})
        F.write_text(json.dumps(L,ensure_ascii=False)); print(w,'saved',len(L))
        for f in D.glob(f'{w}_*'): f.rename(P/f.name)
else:
    for w in works:
        L=J(P/f'{w}.saved.json'); by={tuple(x['words']):x for x in L}; S=RT.sentences(J(C/f'extracted/{w}.json')); left=0
        for f in sorted(D.glob(f'{w}_*_b*.batch.json')):
            out=[]
            for q in (q for g in J(f)['paragraphs'] for q in g['sentences']):
                k=tuple(z['surface'] for z in q['words']); x=by.get(k)
                if x: out.append({'id':q['id'],'tags':' '.join(x['tags']),**({'ocr':x['ocr']} if 'ocr' in x else {})}); continue
                h=next((o for o in L if len(o['words'])-len(k) in(1,2) and (tuple(o['words'][-len(k):])==k or tuple(o['words'][:len(k)])==k)),None)
                t=(h['tags'][-len(k):] if tuple(h['words'][-len(k):])==k else h['tags'][:len(k)]) if h else ['?']*len(k); left+=not h
                out.append({'id':q['id'],'tags':' '.join(t)}); print('TRIMMED' if h else 'TO TAG',f.name[:-11],q['id'],' '.join(f'{a}[{b}]' for a,b in zip(k,t)))
            f.with_name(f.name.replace('.batch.json','.out.json')).write_text(json.dumps({'sentences':out},ensure_ascii=False))
        print(w,'left to tag',left)
