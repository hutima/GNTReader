#!/usr/bin/env python3
"""ledger.py '{"wave":..,"kind":"fix|base|syntax","works":[..],"tokens":{"label":n},"note":".."}'  ({} = rerender only)"""
import json,re,sys,datetime
from pathlib import Path
R=Path(__file__).resolve().parents[3]; C=R/'.generate-cache/lxx-syntax'
P=R/'scripts/generate/lxx-syntax-progress.json'; d=json.loads(P.read_text()); e=json.loads(sys.argv[1]); sw=d['swete']
L=sw.setdefault('waves',[])
now=datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%MZ')
if e:
    if e.get('kind'):
        L[:]=[x for x in L if x['wave']!=e['wave']]
        stats={}
        for w in e['works']:
            ex=json.loads((C/'extracted'/f'{w}.json').read_text()); n=sum(len(s['words']) for p in ex['paragraphs'] for s in p['sentences']); ch=C/'chunks'/w
            stats[w]={'words':n,**({'batches':len(list(ch.glob('*.json')))} if ch.is_dir() else {})}
            if e['kind']!='base':
                row=next((r for r in d['completed_works'] if r['work']==w),None)
                if row is None:
                    row={'work':w,'name':ex['name']}; d['completed_works'].append(row); row['ocr_review']='flagged'
                row.update(words=n,batches=stats[w]['batches'])
        L.append({**{k:e[k] for k in('wave','kind','works','note')},'completed_utc':now,'stats':stats})
        key={'fix':'compiled_works_fixed_and_shipped','base':'uncompiled_works_base_shipped'}.get(e['kind'])
        if key: sw[key]=sorted(set(sw.get(key,[]))|set(e['works']))
        sw['resolved_ready_works']=[w for w in sw['resolved_ready_works'] if w not in sw['compiled_works_fixed_and_shipped']]
    T=sw.setdefault('worker_tokens',{})
    for k,v in e.get('tokens',{}).items(): T[k]=v
    for w in e.get('resolved',[]):
        if w not in sw['resolved_ready_works']: sw['resolved_ready_works'].append(w)
done={r['work'] for r in d['completed_works']}; ex_all=sorted(p.stem for p in (C/'extracted').glob('*.json') if re.fullmatch(r'\d{3}',p.stem))
fixed=set(sw['compiled_works_fixed_and_shipped']); reopened={'012','027'}  # only passage insertions shipped so far
if any(set(x['works'])&{'012'} for x in L): reopened-={'012'}
if any(set(x['works'])&{'027'} for x in L): reopened-={'027'}
tofix=[w for w in ex_all if w<'042' and w in done and (w not in fixed or w in reopened)]
base=[w for w in ex_all if w not in done and w not in sw.get('uncompiled_works_base_shipped',[])]; tag=[w for w in ex_all if w not in done]
words=sum(r['words'] for r in d['completed_works']); tok=sum(sw.get('worker_tokens',{}).values())
d['pending_works_count']=len(tag); f=lambda x:', '.join(f'`{w}`' for w in x) or 'none'
nxt=f"(1) fix compiled works {', '.join(tofix) or 'none'}; (2) base text/morph/glosses for {', '.join(base) or 'none'}; (3) syntax tagging for {', '.join(tag) or 'none'}"
sw['next']=nxt; d['current_session'].update(status=f"{len(done)}/57 books compiled ({words:,} words). Next: {nxt}",updated_utc=now,date=now[:10],stage='Swete correction and syntax waves'); d['current_session']['next_batches']['swete']='See swete.next and swete.waves.'
d['swete'].pop('claude_waves',None); P.write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n')
rows=["| Stage | Works | Status | Notes |","| --- | --- | --- | --- |",
"| Missing passages, planner, tests | `012`, `027`, all plans | **Done** (`ee2a00e`, `0523c82`) | Planner output is local in `.generate-cache/lxx-syntax/swete-plans/` |",
"| Fixes wave1 | `013`, `014` | **Done** (`3667579`) | 638 + 804 repairs, Bucket B backlog cleared |","| Already clean | `039`, `040`, `045` | **Done** | 0 fixes needed |"]
lab={'fix':'Fixes','base':'Base text','syntax':'Syntax'}
rows+=[f"| {lab[x['kind']]} {x['wave']} | {f(x['works'])} | **Done** ({x['completed_utc'][:10]}) | {x['note']} |" for x in L]
rows+=[f"| 1. Remaining compiled-book fixes | {f(tofix)} | {'**Pending**' if tofix else '**Done**'} | Resolved on disk, awaiting apply: {f([w for w in sw['resolved_ready_works'] if w in tofix])} |",
f"| 2. Remaining base text, morphology, glosses | {f(base)} | {'**Pending**' if base else '**Done**'} | Must ship before step 3 |",f"| 3. Remaining syntax tagging | {f(tag)} | {'**Pending**' if tag else '**Done**'} | `batch_words=2200` |"]
txt=f"Updated {now}. Maximum 3 simultaneous workers; nested subagents disabled. Never restart `resume_luna.py` unchanged.\n\n#### Swete Correction & Syntax Progress\n"+'\n'.join(rows)+f"\n\n- **Totals:** {len(done)}/57 books compiled, **{words:,}** words.\n- **Tokens:** historical recorded Luna tokens **30,406,955**; Antigravity workflow tokens **{sw['workflow_tokens_total']:,}**; worker tokens since 2026-12-30 **{tok:,}** (as reported by each runtime, per worker in `swete.worker_tokens`; orchestrator usage is not included).\n"
D=R/'docs/restart.md'; s=D.read_text(); a,b='<!-- swete-ledger:start -->','<!-- swete-ledger:end -->'
D.write_text(s[:s.index(a)+len(a)]+'\n'+txt+s[s.index(b):])
A=R/'AGENTS.md'; s=A.read_text(); A.write_text(s[:s.index(a)+len(a)]+f"\nUpdated {now}. {len(done)}/57 LXX books compiled ({words:,} words).\n\n1. Compiled books still needing text fixes: {f(tofix)}\n2. Base text, morphology and gloss fixes pending: {f(base)}\n3. Syntax tagging pending: {f(tag)}\n"+s[s.index(b):]); print(nxt,'| tokens',tok)
