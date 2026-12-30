"""wit.py WORK/VERSE...   one verse side by side: B = shipped text, N = as planned, W = Wong, J = Jasinski."""
import sys,pickle,re
sys.path.insert(0,'scripts/generate/swete_wave'); av=sys.argv[1:]; sys.argv=['x']
import review as R, warnings; warnings.filterwarnings('ignore')
W,JA=pickle.loads((R.C/'witnesses.pickle').read_bytes())
for a in av:
    w,v=a.split('/'); b=R.J(R.C/'swete'/f'{w}.json')['base']; st=R.state(w)['base']; print('==',w,v); print(' B',b.get(v)); print(' N',st.get(v))
    m=re.search(r'(\w+:)?(\d+)\w*$',v); 
    for nm,X in(('W',W),('J',JA)):
        for k,t in X.get(w,{}).items():
            z=re.search(r'(\w+:)?(\d+)\w*$',k)
            if z and z[2]==m[2] and (z[1] or '').split('.')[-1]==(m[1] or '').split('.')[-1]: print(' '+nm,k,t)
