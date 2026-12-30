"""reanchor.py WAVE W... : move reviewed morphology corrections onto the repaired text. Spelling-only (same letters) or pure position shifts are automatic; all else is listed and fails."""
import json,sys,difflib,unicodedata as ud
from pathlib import Path
R=Path(__file__).resolve().parents[3]; C='.generate-cache/lxx-syntax/swete'
J=lambda p:json.loads(Path(p).read_text())
strip=lambda s:''.join(c for c in s if ud.category(c)[0] in 'LM')
plain=lambda s:''.join(c for c in ud.normalize('NFD',s).lower() if ud.category(c)[0]=='L' and c not in 'ʼ').replace('ς','σ')
wave,*works=sys.argv[1:]; bad=0
for w in works:
    f=R/f'scripts/generate/lxx-corrections/{w}.json'
    if not f.exists(): continue
    raw=f.read_text(); c=json.loads(raw); old=J(R/'.generate-cache/lxx-syntax/swete-wave-backup'/wave/C/f'{w}.json')['base']; new=J(R/C/f'{w}.json')['base']; n=0
    for x in c:
        a=old[x['ref']].split(); b=new[x['ref']].split(); i=x['index']-1
        if (i>=len(a) or plain(a[i])!=plain(x['word'])) and i<len(b) and plain(b[i])==plain(x['word']): continue   # moved by an earlier run
        if plain(a[i])!=plain(x['word']): print(w,x['ref'],x['index'],x['word'],'TOKENIZATION?',a[i]); bad=1; continue
        if a==b: continue
        m={}
        for t,i1,i2,j1,j2 in difflib.SequenceMatcher(None,[plain(t) for t in a],[plain(t) for t in b],autojunk=False).get_opcodes():
            if t=='equal': m.update(zip(range(i1,i2),range(j1,j2)))
        if i not in m: print(w,'MANUAL',json.dumps(x,ensure_ascii=False),'NEW:',new[x['ref']]); bad=1; continue
        j=m[i]; nw=x['word'] if a[i]==b[j] else None
        if nw is None:
            nw=b[j].strip('.,;··:()[]⁰¹²³⁴⁵⁶⁷⁸⁹0123456789')
        if (j+1,nw)!=(x['index'],x['word']): print(w,x['ref'],x['index'],x['word'],'->',j+1,nw); x['index'],x['word']=j+1,nw; n+=1
    if n:
        style={'ensure_ascii':False}
        cand=[json.dumps(json.loads(raw),ensure_ascii=False,indent=k)+e for k in(None,1,2) for e in('','\n')]
        if raw in cand: q=cand.index(raw); out=json.dumps(c,ensure_ascii=False,indent=(None,1,2)[q//2])+('','\n')[q%2]
        else: out='[\n'+',\n'.join('  '+json.dumps(x,ensure_ascii=False) for x in c)+'\n]\n'; print(w,'(reformatted)')
        f.write_text(out)
sys.exit(bad)
