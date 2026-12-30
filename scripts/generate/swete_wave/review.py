#!/usr/bin/env python3
"""Aligned accept/reject review of witness differences. Code places every edit; the worker only judges it.

prep WORK...    align current text (manifest + auto_apply + NN-resolved.json) with Wong, write review prompts
check BATCH...  validate BATCH.out.json
finish WORK...  append accepted edits to NN-resolved.json and print whole verses missing from the reader
"""
import difflib, json, re, sys, unicodedata as ud
from pathlib import Path
R=Path(__file__).resolve().parents[3]; C=R/'.generate-cache/lxx-syntax'; P=C/'swete-plans'; D=C/'swete-plans/review-work'
sys.dont_write_bytecode=True; sys.path.insert(0,str(R/'scripts/generate'))
import swete_wong_plan as pl
_ba=pl.build_alignment; _memo={}
def _once(ex,*r):  # plan_work and prep need the same slow alignment
    k=ex['work']
    if k not in _memo: _memo[k]=_ba(ex,*r)
    return _memo[k]
pl.build_alignment=_once
WORDS=3000  # Greek words shown per batch
J=lambda p:json.loads(Path(p).read_text())
PROMPT='''You are reviewing a digitised Septuagint (Swete's edition) against a second, independent digitisation of the same edition (Wong).
Do the reading yourself. Use no tools for the judgement itself.

Each line is one verse of OUR text. Proposed edits are numbered in place:
  «12: old → new»   replace old with new
  «12: + new»       insert new here (our text lacks it)
  «12: - old»       delete old
ACCEPT an edit when our text is damaged: OCR errors, wrong or missing accents, breathings or iota subscripts, split or merged words, mechanical repetition, or words that dropped out and that the sentence or its grammar needs.
REJECT an edit when our reading is sound Greek and could be Swete's own (different but valid spelling of a name, a real variant, word order), when the new text itself looks like a misprint, or when a deletion would remove sensible words that are not a repetition.
Never judge by Rahlfs, Brenton or the Hebrew.

Return JSON: {"accept": [numbers], "reject": [numbers]}. Every number shown must appear exactly once in one of the lists.
'''
_w=None
def witnesses():
    global _w
    if _w is None:
        import swete_inventory, swete_sources
        _w=(*swete_inventory.inspect(R),swete_sources.load(R))
    return _w
def state(w):
    """Reader text after the not-yet-applied plan. Pairs already in the text are skipped."""
    ex=J(C/'swete'/f'{w}.json'); b=dict(ex['base']); plan=J(P/f'{w}.json'); rf=P/f'{w}-resolved.json'
    pairs=[(v,x) for v,ps in plan['auto_apply'].items() for x in ps]+[(i['verse'],i['pair']) for i in (J(rf)['accepted'] if rf.exists() else [])]
    miss=0
    for v,(x,y) in pairs:
        if b[v].count(x)==1: b[v]=b[v].replace(x,y,1)
        else: miss+=1
    if miss: print(w,'pairs not applicable to current text:',miss)
    ex['base']=b; return ex
def hunks(rt,wt):
    rs,ws=pl.word_spans(rt),pl.word_spans(wt); K=lambda t:pl.accented_key(pl.fold_acute_grave(t))
    out=[]
    for tag,i1,i2,j1,j2 in difflib.SequenceMatcher(None,[K(x[2]) for x in rs],[K(x[2]) for x in ws],autojunk=False).get_opcodes():
        if tag=='equal': continue
        new=wt[ws[j1][0]:ws[j2-1][1]] if j2>j1 else ''
        new=re.sub(r'\s+',' ',re.sub(r'\[?\d+\]?|[\[\]⸂⸃⸆]','',new)).strip()
        if j2>j1 and not new: continue
        if i2>i1:
            a,b=rs[i1][0],rs[i2-1][1]
            if new and pl.is_editorial_only(rt[a:b],new): continue
            if not new and i2<len(rs): b=rs[i2][0]
        elif i1<len(rs): a=b=rs[i1][0]; new+=' '
        else: a=b=rs[-1][1] if rs else 0; new=' '+new
        out.append((a,b,ud.normalize('NFC',new)))
    return out
def cnt(t,q):
    """Occurrences including overlapping ones."""
    return sum(t.startswith(q,k) for k in range(len(t))) if q else 0
def merged(rt,hs):
    """Unique [before, after] pairs, right to left, so sequential replay reproduces the edits."""
    cur=rt; pairs=[]
    for a,b,new in sorted(hs,reverse=True):
        x,y=a,b
        while cnt(cur,cur[x:y])!=1 or x==y or (y-x<6 and (x>0 or y<len(cur))):
            if x==0 and y==len(cur): break
            x=max(0,cur.rfind(' ',0,max(0,x-1))+1) if x>0 else 0
            if cnt(cur,cur[x:y])==1 and y-x>=6: break
            n=cur.find(' ',y+1); y=len(cur) if n<0 else n
        before=cur[x:y]; after=cur[x:a]+new+cur[b:y]
        if cnt(cur,before)!=1: return None
        cur=cur.replace(before,after,1); pairs.append([before,after])
    return pairs
def files(w): return sorted(D.glob(f'{w}_v*.cand.json'))
def verdict(f):
    c=J(f); o=J(str(f).replace('.cand.','.out.')); ids={int(i) for i in c}; a,r=o['accept'],o['reject']
    if len(a+r)!=len(set(a+r)) or set(a+r)!=ids: raise ValueError(f'missing {sorted(ids-set(a+r))[:20]} unknown {sorted(set(a+r)-ids)[:20]} repeated {sorted({x for x in a+r if (a+r).count(x)>1})[:20]}')
    return c,set(a)
def main():
    cmd,*a=sys.argv[1:]; D.mkdir(exist_ok=True)
    if cmd=='prep':
        W,rep,JA=witnesses()
        for w in a:
            for f in D.glob(f'{w}_v*'): f.unlink()
            ex=state(w); plan=pl.plan_work(export=ex,wong_witness=W[w],jasinski_witness=JA.get(w),jasinski_safe=w in JA,audit_report=None,wong_books=rep[w]['books'])
            wm,_,g,_=pl.build_alignment(ex,W[w],JA.get(w),w in JA,None); wm,_,_=pl.detect_non_gaps_and_recover_aligned(ex,W[w],wm,g)
            skip={u['verse'] for u in plan['unresolved'] if u['kind']=='duplicate_label_quarantine'}
            vs={u['verse'] for u in plan['unresolved']}|set(plan['auto_apply']); n=0; batch=[]; size=0; k=0; low=[]
            def flush():
                nonlocal batch,size,k
                if not batch: return
                (D/f'{w}_v{k:02d}.prompt.txt').write_text(PROMPT+f'\n=== {w} batch {k} ===\n'+'\n'.join(l for l,_ in batch)+'\n')
                (D/f'{w}_v{k:02d}.cand.json').write_text(json.dumps({i:c for _,cs in batch for i,c in cs.items()},ensure_ascii=False)); batch=[]; size=0; k+=1
            for v in ex['base']:
                if v not in vs or v not in wm or v in skip: continue
                rt=ud.normalize('NFC',ex['base'][v]); hs=hunks(rt,wm[v])
                if pl.token_dice(rt,wm[v])<.4: low.append(v); continue
                if not hs: continue
                line='';pos=0;cs={}
                for x,y,new in hs:
                    n+=1; old=rt[x:y].strip(); q=f'«{n}: + {new.strip()}» ' if not old else f'«{n}: - {old}» ' if not new else f'«{n}: {old} → {new.strip()}»'
                    line+=rt[pos:x]+q; pos=y; cs[n]={'verse':v,'a':x,'b':y,'new':new}
                batch.append((f'[{v}] '+line+rt[pos:],cs)); size+=len(rt.split())
                if size>=WORDS: flush()
            flush(); miss=[f"{u['verse']} {u['reader']}: {u['wong']}" for u in plan['unresolved'] if u['kind']=='missing_passage' and u['reader'].startswith('(after')]
            (D/f'{w}_missing.json').write_text(json.dumps(miss,ensure_ascii=False,indent=1)); print(w,'edits',n,'batches',k,'whole-verse gaps',len(miss),'poorly aligned verses',low)
    elif cmd=='check':
        bad=0
        for b in a:
            try: c,acc=verdict(D/f'{b}.cand.json'); print(b,'OK accepted',len(acc),'of',len(c))
            except Exception as e: print(b,'ERROR',e); bad=1
        sys.exit(bad)
    elif cmd=='finish':
        for w in a:
            base=state(w)['base']; by={}; tot=0
            for f in files(w):
                c,acc=verdict(f); tot+=len(c)
                for i in acc: x=c[str(i)]; by.setdefault(x['verse'],[]).append((x['a'],x['b'],x['new']))
            rf=P/f'{w}-resolved.json'; d=J(rf) if rf.exists() else {'work':w,'accepted':[],'rejected':[]}; n=0; bad=[]
            for v,hs in by.items():
                ps=merged(ud.normalize('NFC',base[v]),hs)
                if ps is None: bad.append(v); continue
                raw=base[v]
                if raw!=ud.normalize('NFC',raw):  # anchors must match the undecomposed source spelling
                    import resolve
                    q=[]
                    for x,y in ps:
                        z=resolve.find_unique_pair(raw,x,y)
                        if z is None: q=None; break
                        q.append(list(z)); raw=raw.replace(z[0],z[1],1)
                    if q is None: bad.append(v); continue
                    ps=q
                n+=len(hs); d['accepted']+=[{'id':'aligned','verse':v,'kind':'aligned_review','pair':p} for p in ps]
            d['aligned_reviewed'],d['aligned_accepted'],d['accepted_count']=tot,n,len(d['accepted']); rf.write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n')
            for f in files(w): f.rename(f.with_name(f.name.replace('.cand.','.done.')))
            print(w,'reviewed',tot,'accepted',n,'unanchored verses',bad)
if __name__=='__main__': main()
