"""carry.py WORK...   a verse that begins by repeating the last word of the verse before it, where Wong does not (mostly before lettered verses)."""
import sys,json,pickle,unicodedata as ud
from pathlib import Path
C=Path(__file__).resolve().parents[3]/'.generate-cache/lxx-syntax'; W,_=pickle.loads((C/'witnesses.pickle').read_bytes())
f=lambda t:''.join(c for c in ud.normalize('NFD',t.lower()) if c.isalpha()).replace('ς','σ')
def carries(w,b):   # (verse before, verse, words) ; b = {verse: text}
    wong=' '.join(f(x) for t in W.get(w,{}).values() for x in t.split()); K=list(b)
    for p,k in zip(K,K[1:]):
        x=b[p].split(); y=b[k].split()
        if x and y and f(x[-1]) and f(x[-1])==f(y[0]) and f'{f(x[-1])} {f(y[0])} {f(y[1]) if len(y)>1 else ""}' not in wong: yield p,k,' '.join(x[-3:])+' | '+' '.join(y[:4])
if __name__=='__main__':
    for w in sys.argv[1:]:
        for p,k,t in carries(w,json.loads((C/f'swete/{w}.json').read_text())['base']): print(w,p,k,t,'<- LETTERED VERSE, REMOVE ONE' if k[-1].isalpha() else '')
