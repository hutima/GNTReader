"""speech.py BATCH... : quoted speech that shares the clause of its verb of saying; 1-based indexes."""
import json,sys,re
sys.path.insert(0,'scripts/generate'); import swete_retag as RT
for b in sys.argv[1:]:
    S=RT.sentences(json.load(open(f'.generate-cache/lxx-syntax/extracted/{b[:3]}.json')))
    for r in json.load(open('.generate-cache/lxx-syntax/swete-wave-backup/'+b.split('_')[1]+'/work/'+b+'.out.json'))['sentences']:
        W=S[r['id']]['words'];t=r['tags'].split()
        for i,w in enumerate(W):
            if t[i][-1:]!='v' or w['lemma'] not in('λέγω','εἶπον','εἴρω','ἐρῶ','φημί','λαλέω','βοάω','ἀναβοάω','κράζω','ἀποκρίνομαι','ἀνακράζω'): continue
            c=t[i][:-1]
            for j in range(i+1,min(i+9,len(t))):
                if W[j]['surface'][0].isupper() and W[j]['pos']!='propernoun' and not re.match('Κ[υύ]ρ[ίι]|Κυρί',W[j]['surface']):
                    if re.sub(r'\D+$','',t[j])==c: print(b,r['id'],W[0]['verseKey'],len(t),' '.join(f"{k+1}{W[k]['surface']}{W[k]['after'].strip()}[{t[k]}]" for k in range(i,min(j+14,len(t)))))
                    break
