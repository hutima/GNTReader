"""twoverb.py BATCH... : clauses holding two or more words tagged v/vc, with 1-based indexes."""
import json,sys,re,collections
sys.path.insert(0,'scripts/generate'); import swete_retag as RT
for b in sys.argv[1:]:
    S=RT.sentences(json.load(open(f'.generate-cache/lxx-syntax/extracted/{b[:3]}.json')))
    for r in json.load(open('.generate-cache/lxx-syntax/swete-wave-backup/'+b.split('_')[1]+'/work/'+b+'.out.json'))['sentences']:
        W=S[r['id']]['words'];t=r['tags'].split(); g=collections.defaultdict(list)
        for i,x in enumerate(t):
            m=re.fullmatch(r'(\d+)(v|vc)',x)
            if m: g[m[1]].append(i)
        for c,v in g.items():
            if len(v)>1:
                a=min(i for i,x in enumerate(t) if re.match(c+r'\D',x)); z=max(i for i,x in enumerate(t) if re.match(c+r'\D',x))
                print(b[:3]+b[-6:],r['id'],' '.join(f"{i+1}{W[i]['surface']}{W[i]['after'].strip()}[{t[i]}]" for i in range(a,min(z+1,a+40))))
