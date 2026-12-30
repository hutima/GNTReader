#!/usr/bin/env python3
"""Aligned accept/reject review of witness differences. Code places every edit; the worker only judges it.

prep WORK...    align current text (manifest + auto_apply + NN-resolved.json) with Wong, write review prompts
check BATCH...  validate BATCH.out.json
gaps WORK...    extra batch WORK_vg: verses whose text also holds verses numbered separately by Wong.
                Run after prep. Its answers replace the ordinary ones for those verses.
audit BATCH...   list rejected edits and accepted long deletions with context, for the orchestrator to check
fix BATCH accept|reject N...   change verdicts after an audit
fix BATCH set N TEXT   accept edit N with TEXT as its new wording (the witness form has a misprint)
stray WORK...   extra batch WORK_vs: verses no other batch covers that still differ from Wong, located by their text
                (lettered or differently numbered verses). Run after the other batches are answered.
hand WORK VERSE TEXT   set the whole verse by hand (badly damaged verses); overrides every batch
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
ACCEPT an edit when our text is damaged: OCR errors, wrong or missing accents, breathings or iota subscripts, split or merged words, mechanical repetition, or words that dropped out. Wong transcribes the same edition, so a word it has and we lack is normally a word our scan lost: accept an insertion even if the sentence can be read without it.
REJECT an edit when our reading is sound Greek and could be Swete's own (different but valid spelling of a name, a real variant, word order), when the new text itself looks like a misprint, when an insertion is only a psalm title, a heading or διάψαλμα and our line is not cut off, or when a deletion would remove sensible words that are not a repetition.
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
    """Reader text after the not-yet-applied plan. Pairs an earlier wave shipped (they stand in the manifest) are skipped."""
    ex=J(C/'swete'/f'{w}.json'); b=dict(ex['base']); plan=J(P/f'{w}.json'); rf=P/f'{w}-resolved.json'
    pairs=[(v,x) for v,ps in plan['auto_apply'].items() for x in ps]+[(i['verse'],i['pair']) for i in (J(rf)['accepted'] if rf.exists() else [])]
    import apply_wave as aw
    have={v:aw.normalize_correction_pairs(p) for v,p in aw.run_tsx_manifest_info(R,[w])[w]['textCorrections'].items()}; miss=0
    for v,(x,y) in pairs:
        if [x,y] in have.get(v,[]): continue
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
def gather(w,partial=False):
    """Accepted edits by verse. A verse set by hand (_vh) beats the gap batch (_vg), which beats the ordinary batches."""
    own={}
    for tag in('vg','vh'):
        f=D/f'{w}_{tag}.verses.json'
        if f.exists() and (D/f'{w}_{tag}.out.json').exists():
            for v in J(f): own[v]=tag
    by={}; tot=0
    for f in files(w):
        if partial and not (D/f.name.replace('.cand.','.out.')).exists(): continue
        c,acc=verdict(f); tot+=len(c); tag=f.name.split('.')[0].split('_')[1]
        for i in acc:
            x=c[str(i)]
            if x['a']==x['b'] and not x['new']: continue   # trimmed to nothing
            if own.get(x['verse'],tag)==tag: by.setdefault(x['verse'],[]).append((x['a'],x['b'],x['new']))
    return by,tot
def edited(w,base):
    """Every verse with all accepted edits applied, for the audit."""
    out={v:ud.normalize('NFC',t) for v,t in base.items()}
    for v,xs in gather(w,True)[0].items():
        for x,y,n in sorted(xs,reverse=True): out[v]=out[v][:x]+n+out[v][y:]
    return out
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
    elif cmd=='gaps':
        W,rep,JA=witnesses()
        for w in a:
            ex=state(w); b=ex['base']; order=list(b); wm,_,g,_=pl.build_alignment(ex,W[w],JA.get(w),w in JA,None); wm,g,_=pl.detect_non_gaps_and_recover_aligned(ex,W[w],wm,g)
            plan=pl.plan_work(export=ex,wong_witness=W[w],jasinski_witness=JA.get(w),jasinski_safe=w in JA,audit_report=None,wong_books=rep[w]['books'])
            add={}; absent=[]
            for u in plan['unresolved']:
                m=re.match(r'\(after (.+)\)',u['reader']) if u['kind']=='missing_passage' else None
                if not m: continue
                num=lambda z:tuple(int(k) for k in re.findall(r'\d+',z)[-2:]) if re.search(r'\d',z) else ()
                lo,hi=(u['verse'].split('..')*2)[:2]; full=[t for k,t in W[w].items() if len(num(k))==2 and num(lo)<=num(k)<=num(hi) and k.split('.')[-1].split(':')[0]==lo.split(':')[0]]
                if full and pl.plain_key(''.join(' '.join(full).split()))[:12]==pl.plain_key(''.join(u['wong'].split()))[:12]: u['wong']=' '.join(full)
                q=pl.plain_key(''.join(u['wong'].split())); best=(0,None,None)
                i=order.index(m[1]) if m[1] in order else -1
                for v,side in [(order[k],'post' if num(order[k])<num(lo) else 'pre') for k in range(max(0,i-1),min(len(order),i+3))]:
                    t=pl.plain_key(''.join(b[v].split())); n=sum(x.size for x in difflib.SequenceMatcher(None,q,t,autojunk=False).get_matching_blocks() if x.size>7)/max(1,len(q)); best=max(best,(n,v,side),key=lambda z:z[0])
                if best[0]>=.35 and best[1] in wm: add.setdefault(best[1],[]).append((best[2],u['wong']))
                else: absent.append(f"{u['verse']} {u['reader']} best {best[0]:.2f} {best[1]}: {u['wong'][:90]}")
            lines=[];cs={};n=9000
            for v,xs in add.items():
                wt=' '.join([t for s_,t in xs if s_=='pre']+[wm[v]]+[t for s_,t in xs if s_=='post']); rt=ud.normalize('NFC',b[v]); line='';pos=0
                for x,y,new in hunks(rt,wt):
                    n+=1; old=rt[x:y].strip(); q=f'«{n}: + {new.strip()}» ' if not old else f'«{n}: - {old}» ' if not new else f'«{n}: {old} → {new.strip()}»'
                    line+=rt[pos:x]+q; pos=y; cs[n]={'verse':v,'a':x,'b':y,'new':new}
                lines.append(f'[{v}] '+line+rt[pos:])
            for f in D.glob(f'{w}_vg*'): f.unlink()
            if cs: (D/f'{w}_vg.prompt.txt').write_text(PROMPT+f'\n=== {w} gap verses ===\n'+'\n'.join(lines)+'\n')
            (D/f'{w}_vg.cand.json').write_text(json.dumps(cs,ensure_ascii=False)) ; (D/f'{w}_vg.verses.json').write_text(json.dumps(list(add)))
            if not cs: (D/f'{w}_vg.out.json').write_text('{"accept":[],"reject":[]}')
            print(w,'gap verses',list(add),'edits',len(cs),'ABSENT',absent)
    elif cmd=='stray':
        W,_,_=witnesses(); 
        strict=lambda t:''.join(c for c in ud.normalize('NFC',ud.normalize('NFD',t.lower()).replace('\u0300','\u0301')) if c.isalpha()).replace('ς','σ')
        for w in a:
            for f in [*D.glob(f'{w}_vs.*'),*D.glob(f'{w}_va.*')]: f.unlink()
            st=state(w); b=st['base']; n=edited(w,b); done=set()
            for f in files(w): done|={x['verse'] for x in J(f).values()}
            clean=lambda t:' '.join(re.sub(r'\[\d+\]|[⸂⸆⸃]','',t).split())
            T='';starts=set()
            for t in W[w].values(): starts.add(len(T)); T+=clean(t)+' '
            K=[];I=[]
            for i,ch in enumerate(T):
                for z in pl.plain_key(ch) if ch.strip() else '': K.append(z);I.append(i)
            K=''.join(K); G={}
            for i in range(len(K)-7): G.setdefault(K[i:i+8],[]).append(i)
            S_=strict(T); cs={};lines=[];no=[];m=8000
            for v,t in n.items():
                if v in done or strict(t) in S_ or len(strict(t))<4: continue
                rt=ud.normalize('NFC',b[v]); q=pl.plain_key(''.join(rt.split())); votes={}
                for i in range(len(q)-7):
                    g=G.get(q[i:i+8],[])
                    if len(g)<6:
                        for y in g: votes[(y-i)//25]=votes.get((y-i)//25,0)+1
                if not votes: no.append(v); continue
                d=max(votes,key=lambda z:votes[z]+votes.get(z+1,0))*25; lo=max(0,d-60); hi=min(len(K),d+len(q)+90)
                bl=[z for z in difflib.SequenceMatcher(None,q,K[lo:hi],autojunk=False).get_matching_blocks() if z.size>3]
                if sum(z.size for z in bl)<.5*len(q): no.append(v); continue
                x=I[max(0,lo+bl[0].b-bl[0].a)]; e=lo+bl[-1].b+bl[-1].size+len(q)-bl[-1].a-bl[-1].size; y=I[min(len(I)-1,e-1)]+1
                near=[z for z in starts if abs(z-x)<=12]
                if near: x=min(near,key=lambda z:abs(z-x))
                else:
                    while x>0 and T[x-1]!=' ': x-=1
                while y<len(T) and T[y]!=' ': y+=1
                wt=T[x:y].strip(); line='';pos=0;hit=False
                for i,j,new in hunks(rt,wt):
                    m+=1; old=rt[i:j].strip(); qn=f'«{m}: + {new.strip()}» ' if not old else f'«{m}: - {old}» ' if not new else f'«{m}: {old} → {new.strip()}»'
                    line+=rt[pos:i]+qn; pos=j; cs[m]={'verse':v,'a':i,'b':j,'new':new}; hit=True
                if hit: lines.append(f'[{v}] '+line+rt[pos:])
            # Same letters and Wong's form is common in its whole corpus: a scan slip in breathing or accent, accepted by code.
            if 'FREQ' not in locals():
                FREQ={}
                for x in W.values():
                    for t in x.values():
                        for z in re.findall(r'[^\W\d_]+',ud.normalize('NFC',t)): FREQ[z]=FREQ.get(z,0)+1
            def auto(x):
                o=re.findall(r'[^\W\d_]+',ud.normalize('NFC',b[x['verse']])[x['a']:x['b']]); z=re.findall(r'[^\W\d_]+',x['new'])
                return bool(o) and len(o)==len(z) and all(pl.plain_key(c)==pl.plain_key(e) and (c==e or FREQ.get(e,0)>=5 and (FREQ.get(c,0)*10<FREQ[e] or FREQ[e]>=100)) for c,e in zip(o,z))
            au={k:x for k,x in cs.items() if auto(x)}; rest={k:x for k,x in cs.items() if k not in au}
            if au: (D/f'{w}_va.cand.json').write_text(json.dumps(au,ensure_ascii=False)); (D/f'{w}_va.out.json').write_text(json.dumps({'accept':list(map(int,au)),'reject':[]})); (D/f'{w}_va.prompt.txt').write_text(PROMPT+'\n=== accepted by code ===\n'+'\n'.join(lines)+'\n')
            if rest:
                keep={x['verse'] for x in rest.values()}; lines=[z for z in lines if z[1:z.index(']')] in keep]
                for k in au: lines=[re.sub(rf'«{k}: [^»]*→ ([^»]*)»',r'\1',z) for z in lines]
                (D/f'{w}_vs.prompt.txt').write_text(PROMPT+f'\n=== {w} strays ===\n'+'\n'.join(lines)+'\n'); (D/f'{w}_vs.cand.json').write_text(json.dumps(rest,ensure_ascii=False))
            print(w,'stray verses',len(lines),'edits',len(cs),'for a worker',len(rest),'NOT FOUND in Wong',no,flush=True)
    elif cmd=='check':
        bad=0
        for b in a:
            try: c,acc=verdict(D/f'{b}.cand.json'); print(b,'OK accepted',len(acc),'of',len(c))
            except Exception as e: print(b,'ERROR',e); bad=1
        sys.exit(bad)
    elif cmd=='audit':
        for b in a:
            c,acc=verdict(D/f'{b}.cand.json')
            if not c: continue
            t=(D/f'{b}.prompt.txt').read_text(); print(b,'accepted',len(acc),'of',len(c)); base=state(b[:3])['base']; order=list(base); nx=lambda q:pl.plain_key(''.join(q.split())); new=edited(b[:3],base)
            for i in sorted(int(k) for k in c):
                m=re.search(rf'(.{{0,45}})«{i}: ([^»]*)»(.{{0,35}})',t.split('===',2)[2]); x=c[str(i)]; long=i in acc and x['b']-x['a']-len(x['new'])>12
                if i not in acc or long: 
                    where=''
                    if long:
                        x=c[str(i)]; q=nx(base[x['verse']][x['a']:x['b']])[1:-1]; k=order.index(x['verse'])
                        near={v:nx(new[v]) for v in order[max(0,k-2):k+3]}
                        f=max((sum(z.size for z in difflib.SequenceMatcher(None,q,t2,autojunk=False).get_matching_blocks() if z.size>4)/max(1,len(q)),v) for v,t2 in near.items()); where=f'[{f[0]:.0%} also in {f[1]}]'
                    print(' ','DEL'+where if long else 'rej',i,c[str(i)]['verse'],m[1][-40:],'«',m[2][:170],'»',m[3][:30])
                x=c[str(i)]; q=nx(x['new'])
                if i in acc and len(q)>14:   # an inserted passage that also remains somewhere close by
                    k=order.index(x['verse']); hits=[v for v in order[max(0,k-2):k+3] if nx(new[v]).count(q[1:-1])>(v==x['verse'])]
                    if hits: print(' ','DUP',i,x['verse'],'also in',hits,'«',x['new'][:120],'»')
    elif cmd=='hand':
        w,v,text=a; rt=ud.normalize('NFC',state(w)['base'][v]); f=D/f'{w}_vh.cand.json'; c=J(f) if f.exists() else {}
        c={k:x for k,x in c.items() if x['verse']!=v}; m=max([7000,*map(int,c)])
        c[str(m+1)]={'verse':v,'a':0,'b':len(rt.rstrip()),'new':ud.normalize('NFC',text)}
        vf=D/f'{w}_vh.verses.json'; vs=sorted({*(J(vf) if vf.exists() else []),v}); vf.write_text(json.dumps(vs))
        f.write_text(json.dumps(c,ensure_ascii=False)); (D/f'{w}_vh.out.json').write_text(json.dumps({'accept':list(map(int,c)),'reject':[]})); print(edited(w,state(w)['base'])[v])
    elif cmd=='fix':
        if a[1]=='set':   # accept with corrected wording, for a witness edit that carries a misprint
            cf=D/f'{a[0]}.cand.json'; c=J(cf); c[a[2]]['new']=ud.normalize('NFC',a[3]); cf.write_text(json.dumps(c,ensure_ascii=False)); a=a[:3]
        f=D/f'{a[0]}.out.json'; o=J(f); to,fr=(o['accept'],o['reject']) if a[1]!='reject' else (o['reject'],o['accept'])
        for i in map(int,a[2:]):
            if i in fr: fr.remove(i); to.append(i)
            elif i not in to: sys.exit(f'unknown {i}')
        f.write_text(json.dumps(o)); verdict(D/f'{a[0]}.cand.json')
    elif cmd=='finish':
        for w in a:
            base=state(w)['base']; by,tot=gather(w)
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
