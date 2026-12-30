"""Whole-book safeguard after a wave: python3 -B losses.py WAVE WORK...
Compares each book's running text before (swete-wave-backup/WAVE) and after, ignoring verse boundaries and accents,
and lists every run of 2+ words that disappeared and every run of 4+ words that was added twice. Read each line:
a loss is right only if the words were a scan repetition or were replaced by the correct reading."""
import sys,json,difflib
from pathlib import Path
S=Path(__file__).resolve().parents[1]; sys.path.insert(0,str(S)); import swete_wong_plan as pl
C=S.parents[1]/'.generate-cache/lxx-syntax'; wave,*works=sys.argv[1:]
def words(p):
    out=[]
    for v,t in json.loads(p.read_text())['base'].items():
        for w in t.split():
            k=pl.plain_key(w)
            if k and not w.strip('.,;·').isupper(): out.append((k,v,w))
    return out
for w in works:
    a=words(C/'swete-wave-backup'/wave/'.generate-cache/lxx-syntax/swete'/f'{w}.json'); b=words(C/'swete'/f'{w}.json')
    print(w,'words',len(a),'->',len(b)); nb=''.join(x[0] for x in b)
    for op,i,j,k,l in difflib.SequenceMatcher(None,[x[0] for x in a],[x[0] for x in b],autojunk=False).get_opcodes():
        old=''.join(x[0] for x in a[i:j]); new=''.join(x[0] for x in b[k:l])
        if j-i>=2 and difflib.SequenceMatcher(None,old,new,autojunk=False).ratio()<.6 and len(old)-len(new)>5:
            c=' '.join(x[2] for x in b[max(0,k-6):l+6]); print(' LOST',a[i][1],' '.join(x[2] for x in a[i:j]),'| now:',c)
        if l-k>=4:
            near=''.join(x[0] for x in b[max(0,k-60):k])+'|'+''.join(x[0] for x in b[l:l+60])
            if new in near: print(' TWICE',b[k][1],' '.join(x[2] for x in b[k:l]))
