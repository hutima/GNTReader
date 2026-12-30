#!/usr/bin/env python3
"""Swete correction and syntax wave driver. See scripts/generate/swete_wave/README.md.

start WAVE WORK...    back up, apply plan + resolved repairs, regenerate, write retag prompts
resume WAVE WORK...   same, after a failed regeneration (repairs already applied)
check BATCH_PATH...   validate worker output (D/BATCH.out.json)
finish WAVE WORK...   merge tags, repack, compile, OCR flags, verify against the backup
                      (--reviewed-pilot-boundaries: 010/041 cuts whose flanking sentences were respelled, after checking them)
tagprep WORK...       write prompts for untagged batches of new books (.generate-cache/lxx-syntax/tag-work)
taginstall WORK...    install validated outputs as checkpoints, compile, flags, verify
status                report unfinished waves and batches from disk
"""
import json,subprocess,sys,shutil,re
from pathlib import Path
R=Path(__file__).resolve().parents[3]; C=R/'.generate-cache/lxx-syntax'; S=Path(__file__).resolve().parent
sys.dont_write_bytecode=True; sys.path.insert(0,str(R/'scripts/generate'))
src=(R/'scripts/generate/lxx-syntax-workflow.py').read_text()
W={'args':{'works':[]}}; exec(compile(src.split('async def run_batch(',1)[0],'wf','exec'),W)
def run(*a):
    p=subprocess.run(a,cwd=R,capture_output=True,text=True)
    if p.returncode: print(p.stdout[-3000:],p.stderr[-3000:]); sys.exit(f'FAILED {a}')
    return p.stdout
J=lambda p:json.loads(Path(p).read_text())
def dump(p,o): p=Path(p); t=p.with_suffix('.tmp'); t.write_text(json.dumps(o,ensure_ascii=False)); t.replace(p)
def prompts(d,batches):
    d.mkdir(parents=True,exist_ok=True)
    for b in batches:
        (d/f"{b['batchId']}.prompt.txt").write_text(W['build_prompt'](b['paragraphs'],f"{b['name']} ({b['work']}) {b['batchId']}"))
        dump(d/f"{b['batchId']}.batch.json",b); print(b['batchId'],b['wordCount'],'words',sum(len(p['sentences']) for p in b['paragraphs']),'sents')
def check(bf):
    b=J(bf); out=Path(str(bf).replace('.batch.json','.out.json')); exp={s['id']:s for p in b['paragraphs'] for s in p['sentences']}
    if not out.exists(): return exp,{},[(0,'no output file')],{}
    try: o=J(out)
    except Exception as e: return exp,{},[(0,f'bad JSON: {e}')],{}
    v,e,ocr=W['validate_sentences'](exp,o.get('sentences',[])); return exp,v,e,ocr
def regen(works,wave):
    run('node','--import','tsx','scripts/generate/swete-export.ts')
    if wave: print(run('python3','-B',str(S/'reanchor.py'),wave,*works))
    print(run('npm','run','-s','generate:lxx','--',*works)); print(run('npm','run','-s','generate:lxx-glosses').splitlines()[-1])
    run('npm','run','-s','generate:lxx-syntax:extract','--',*works)
def wd(w): return C/'swete-wave-backup'/w
reviewed='--reviewed-pilot-boundaries' in sys.argv; cmd,*a=[x for x in sys.argv[1:] if x!='--reviewed-pilot-boundaries']
if cmd in('start','resume'):
    wave,*works=a
    if cmd=='start': s=json.loads(run('python3','-B',str(S/'apply_wave.py'),'--wave',wave,'--works',*works))
    else: s={'works':{}}
    for w,x in s['works'].items(): print(w,{k:v for k,v in x.items() if k not in('new_verses','name')})
    regen(works,wave)
    if all((C/'chunks'/w).is_dir() for w in works):
        s=json.loads(run('python3','-B',str(S/'apply_wave.py'),'--wave',wave,'--works',*works,'--retag-plan'))
        for w,x in s['works'].items():
            print(w,'sents',x['new_sentences'],'pending',x['pending_changed_count'],'words',x['union_word_count'])
            bs=W['pack_batches'](J(wd(wave)/f'retag-plan-{w}.json'))
            for b in bs: b['batchId']=b['batchId'].replace('_b',f'_{wave}_b')
            prompts(wd(wave)/'work',bs)
elif cmd=='check':
    bad=0
    for f in a:
        f=Path(f); f=f.parent/(f.name.split('.')[0]+'.batch.json'); exp,v,e,_=check(f); bad+=bool(e)
        print(f.name.split('.')[0],'valid',len(v),'of',len(exp),'ERRORS' if e else 'OK',*[m for _,m in e[:40]],sep=' | ')
    sys.exit(bool(bad))
elif cmd=='finish':
    import swete_retag as RT, swete_repack as RP
    wave,*works=a; B=wd(wave)
    staged={}
    for w in works:
        new=J(C/'extracted'/f'{w}.json'); old=J(B/'.generate-cache/lxx-syntax/extracted'/f'{w}.json')
        chunks=[J(p) for p in sorted((B/'.generate-cache/lxx-syntax/chunks'/w).glob('*.json'))]
        sents=RT.sentences(new); rep={}
        for bf in sorted((B/'work').glob(f'{w}_*.batch.json')):
            exp,v,e,ocr=check(bf)
            if e: sys.exit(f'{bf.name}: {e[:5]}')
            for sid in v: rep[sid]={'id':sid,'tags':v[sid],**({'ocr':ocr[sid]} if sid in ocr else {}),'wordFingerprint':RT.fingerprint(sents[sid])}
        staged[w]=RP.build(old,new,chunks,rep,RT,R/'scripts/generate',reviewed)
        dump(B/f'retag-result-{w}.json',{'work':w,'wave':wave,'sentences':[{k:x for k,x in r.items() if k!='wordFingerprint'} for r in rep.values()]})
    for w,bs in staged.items():
        d=C/'chunks'/w; shutil.rmtree(d); d.mkdir()
        for b in bs: dump(d/f"{b['batchId']}.json",b)
        print(w,len(bs),'batches')
    print(run('npm','run','-s','generate:lxx-syntax:compile','--',*works)); print(run('npm','run','-s','generate:lxx-syntax:ocr-flags','--',*works))
    print(run('python3','-B','scripts/generate/swete_verify.py','--root','.','--prior',str(B),*works))
elif cmd=='status':
    done={x['wave'] for x in J(R/'scripts/generate/lxx-syntax-progress.json')['swete'].get('waves',[])}|{'wave1'}
    for d in sorted((C/'swete-wave-backup').glob('*')):
        if d.name in done or not (d/'applied-summary.json').exists(): continue
        bs=sorted((d/'work').glob('*.batch.json')); todo=[b.name.split('.')[0] for b in bs if check(b)[2]]
        print('OPEN WAVE',d.name,'works',*J(d/'applied-summary.json')['works'],'|','batches',len(bs),'| untagged or invalid:',*(todo or ['none, run finish']))
    for label,d,suf in(('REVIEW',C/'swete-plans/review-work','.cand.json'),('RESOLVE',C/'swete-plans/resolve-work','.ids.json'),('TAG',C/'tag-work','.batch.json')):
        by={}
        for f in sorted(d.glob('*'+suf)):
            b=f.name[:-len(suf)]
            if label=='RESOLVE' and (C/'swete-plans'/f'{b[:3]}-resolved.json').exists(): continue
            if label=='TAG' and (C/'chunks'/b[:3]/f'{b}.json').exists(): continue
            by.setdefault(b[:3],[]).append((b,(d/f'{b}.out.json').exists()))
        for w,x in by.items(): print(label,w,'done',sum(o for _,o in x),'of',len(x),'| missing:',*([b for b,o in x if not o] or [{'REVIEW':'none, run review.py finish','RESOLVE':'none, run resolve.py finish','TAG':'none, run taginstall'}[label]]))
elif cmd=='tagprep':
    for w in a: prompts(C/'tag-work',[b for b in W['pack_batches'](J(C/'extracted'/f'{w}.json')) if not (C/'chunks'/w/f"{b['batchId']}.json").exists()])
elif cmd=='taginstall':
    for w in a:
        (C/'chunks'/w).mkdir(parents=True,exist_ok=True)
        for bf in sorted((C/'tag-work').glob(f'{w}_*.batch.json')):
            exp,v,e,ocr=check(bf); bid=J(bf)['batchId']
            if e: sys.exit(f'{bf.name}: {e[:5]}')
            dump(C/'chunks'/w/f'{bid}.json',{'work':w,'batchId':bid,'sentences':[{'id':i,'tags':v[i],**({'ocr':ocr[i]} if i in ocr else {})} for i in sorted(v)]})
    print(run('npm','run','-s','generate:lxx-syntax:compile','--',*a)); print(run('npm','run','-s','generate:lxx-syntax:ocr-flags','--',*a)); print(run('python3','-B','scripts/generate/swete_verify.py','--root','.',*a))
