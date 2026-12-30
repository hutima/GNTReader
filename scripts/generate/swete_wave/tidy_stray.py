"""After workers answer WORK_vs: python3 -B tidy_stray.py WORK...  Accepts enclitic accents (πτώσεώς σου) that workers
reject, removes stray sub-verse letters, and trims words that belong to the previous or the next verse."""
import sys,re,json,unicodedata as ud; sys.path.insert(0,sys.path[0]); works=sys.argv[1:]; sys.argv=['x']
import review as R
EN=re.compile(r'^\s*(μου|μοι|με|σου|σοι|σε|ἐστιν|ἐστίν|εἰσιν|εἰσίν|ἐστε|τις|τι|τινα|τινες|τε|γε|εἰμι|ἐσμεν|φησιν)(?!\w)')
pre=lambda t:ud.normalize('NFD',t)
for w in works:
    for tag in [f.name.split('.')[0].split('_')[1] for f in R.files(w)]:
        cf=R.D/f'{w}_{tag}.cand.json'; of=R.D/f'{w}_{tag}.out.json'
        if not of.exists() or tag in('va','vh'): continue
        c=R.J(cf); o=R.J(of); b=R.state(w)['base']; ch=[]
        for i in list(o['reject']):
            x=c[str(i)]; t=ud.normalize('NFC',b[x['verse']]); old=t[x['a']:x['b']]; new=x['new']; hit=None
            if EN.match(t[x['b']:]) and pre(old).replace('\u0301','')==pre(new).replace('\u0301','') and pre(new).count('\u0301')==pre(old).count('\u0301')+1 and pre(new).count('\u0301')+pre(new).count('\u0342')==2: hit=new
            elif x['a']==0 and re.search(r'\d[a-e]$',x['verse']) and re.match(r'[a-eᵃᵇᶜᵈᵉ]\s*',old): hit=re.sub(r'^[a-eᵃᵇᶜᵈᵉ]\s*','',old).replace('ἵνᾷ','ἵνα').replace('ἰβοὺ','ἰδοὺ')
            if hit is not None: x['new']=hit; o['reject'].remove(i); o['accept'].append(i); ch.append((i,x['verse'],old,hit))
        if ch: cf.write_text(json.dumps(c,ensure_ascii=False)); of.write_text(json.dumps(o)); R.verdict(cf); print(w,tag,ch)
k=lambda t:R.pl.plain_key(''.join(t.split()))
for w in works:
    cf=R.D/f'{w}_vs.cand.json'; of=R.D/f'{w}_vs.out.json'
    if not of.exists(): continue
    c=R.J(cf); o=R.J(of); b=R.state(w)['base']; order=list(b); ch=[]
    for i in o['accept']:
        x=c[str(i)]; t=ud.normalize('NFC',b[x['verse']])
        if t[:x['a']].strip(): continue
        old=re.sub(r'^[a-eᵃᵇᶜᵈᵉ§*]\s*','',t[x['a']:x['b']]) if re.search(r'\d[a-e]$',x['verse']) else t[x['a']:x['b']]
        n=x['new'].split(); m=max(1,len(old.split())); j=order.index(x['verse']); prev=k(' '.join(b[order[j-1]].split()[-4:])) if j else ''
        lead=n[:-m] if old.split() else n
        if lead and k(' '.join(lead)) and prev.endswith(k(' '.join(lead))): ch.append((i,x['verse'],x['new'],' '.join(n[len(lead):]))); x['new']=' '.join(n[len(lead):])
        if not x['new']:
            while x['b']<len(t) and t[x['b']]==' ': x['b']+=1
    for i in o['accept']:   # the same at the end of a verse: words that open the next one
        x=c[str(i)]; t=ud.normalize('NFC',b[x['verse']]); j=order.index(x['verse'])
        if any(z.isalpha() for z in t[x['b']:]) or j+1>=len(order): continue
        old=t[x['a']:x['b']].split(); n=x['new'].split(); extra=n[len(old):]; nxt=k(' '.join(b[order[j+1]].split()[:6]))
        while extra and k(' '.join(extra)) and not nxt.startswith(k(' '.join(extra))): extra=extra[1:]
        if extra and k(' '.join(extra)): new=' '.join(n[:len(n)-len(extra)]); ch.append((i,x['verse'],x['new'],new)); x['new']=new
    cf.write_text(json.dumps(c,ensure_ascii=False)); 
    if ch: print(w,ch)
