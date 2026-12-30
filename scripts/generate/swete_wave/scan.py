"""scan.py [--plan] WORK...   mechanical scan damage left in the current text (--plan: with edits not yet applied).
Lists junk characters, doubled punctuation, capitals or final sigma inside a word, medial sigma at a word end, doubled words.
Doubled words (πρωὶ πρωὶ) are often genuine and never block. Fix the rest with patch.py BEFORE tagging: a later text fix means paying again."""
import sys,re,unicodedata as ud
from pathlib import Path
sys.dont_write_bytecode=True
P=dict(junk=r'[A-Za-z+<>=#{}|]+|(?<=\S)\*|[ᵃ-ᵇ]',punct=r'[.,;·:]\s*[.,;·:]',sigma=r"\w*ς(?=\w)\w*|\w+σ(?![\wʼ’᾽'\]\[])",double=r'(?<!\w)(\w{2,}) \1(?!\w)')
def scan(base):
    for v,t in base.items():
        t=ud.normalize('NFC',t)
        for n,p in P.items():
            for m in re.finditer(p,t): yield v,n,t[max(0,m.start()-18):m.end()+18]
        for m in re.finditer(r'\S*[^\W\d_][,.·;][^\W\d_]\S*',t): yield v,'nospace',m[0]
        for m in re.finditer(r'\w+',t):
            if any(c.isupper() for c in m[0][1:]) and not m[0].isupper(): yield v,'capital',m[0]
def blocking(base): return [x for x in scan(base) if x[1]!='double']
if __name__=='__main__':
    a=sys.argv[1:]; sys.argv=['x']; sys.path.insert(0,str(Path(__file__).resolve().parent)); import review as R
    for w in [x for x in a if x!='--plan']:
        for v,n,c in scan(R.state(w)['base'] if '--plan' in a else R.J(R.C/'swete'/f'{w}.json')['base']): print(w,v,n+':',c)
