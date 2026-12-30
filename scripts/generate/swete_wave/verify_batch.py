"""verify_batch.py D/BATCH...   the lead's check of a returned new-book batch, in one short report:
renumbers clauses 1..K by first appearance (workers often start at 2 or skip one), then runs wave.py check, tag_lint.py, lists
"there is" clauses tagged vc + p, and prints every 12th sentence as word[tag]. Read the sample: a clean lint is not proof.
Fix single sentences with splitclause.py. Never run it on a batch whose worker is still writing."""
import sys,json,re,subprocess,unicodedata as ud
from pathlib import Path
sys.dont_write_bytecode=True; S=Path(__file__).resolve().parent; sys.path.insert(0,str(S.parent)); import swete_retag as RT
R=S.parents[2]; k=lambda s:''.join(c for c in ud.normalize('NFD',s.lower()) if c.isalpha()).replace('ς','σ')
def renumber(t):
    m={}; return ['-' if y=='-' else str(m.setdefault(re.match(r'\d+',y)[0],len(m)+1))+re.sub(r'^\d+','',y) for y in t]
def existential(W,t):
    for c in dict.fromkeys(re.match(r'\d+',y)[0] for y in t if y!='-'):
        ix=[i for i,y in enumerate(t) if re.match(rf'{c}(?!\d)',y)]; w={k(W[i]['surface']) for i in ix}
        p=[i for i in ix if t[i]==c+'p']
        if w&{'ουκ','ουκετι'} and any(t[i]==c+'vc' and k(W[i]['surface']) in('εστιν','εστι','ην','εσται') for i in ix) and not any(t[i]==c+'s' for i in ix) and p and 'nom' in (W[p[0]]['parsing'] or ''):
            yield ' '.join(f"{W[i]['surface']}[{t[i]}]" for i in ix)
if __name__=='__main__':
    for a in sys.argv[1:]:
        f=Path(a+'.out.json'); b=f.name[:-9]; d=json.loads(f.read_text()); n=0
        for x in d['sentences']:
            s=isinstance(x['tags'],str); t=x['tags'].split() if s else x['tags']; u=renumber(t)
            if u!=t: n+=1; x['tags']=' '.join(u) if s else u
        if n: f.write_text(json.dumps(d,ensure_ascii=False))
        print(b,'renumbered',n,flush=True)
        for c in(['wave.py','check',a],['tag_lint.py',a]):
            for l in subprocess.run(['python3','-B',str(S/c[0]),*c[1:]],capture_output=True,text=True,cwd=R).stdout.splitlines(): print(l[:330])
        X=RT.sentences(json.loads((R/f'.generate-cache/lxx-syntax/extracted/{b[:3]}.json').read_text()))
        for j,x in enumerate(d['sentences']):
            i=int(re.sub(r'\D','',str(x['id']))); t=x['tags'].split() if isinstance(x['tags'],str) else x['tags']; W=X[i]['words']
            for e in existential(W,t): print('THERE IS',i,e[:200])
            if j%12==6: print('sample',i,' '.join(f"{q['surface']}[{y}]" for q,y in zip(W,t))[:280])
