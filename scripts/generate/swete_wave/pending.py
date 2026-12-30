"""pending.py WORK...   apply this machine's saved fixes (.generate-cache/lxx-syntax/pending-patches.json: [work, verse, before, after])
to books of the open wave with patch.py, and drop them from the list. Then run `wave.py resume WAVE WORK...`."""
import sys,json,subprocess
from pathlib import Path
R=Path(__file__).resolve().parents[3]; F=R/'.generate-cache/lxx-syntax/pending-patches.json'; q=json.loads(F.read_text()); left=[]; bad=0
for w,v,x,y in q:
    if w not in sys.argv[1:]: left.append([w,v,x,y]); continue
    p=subprocess.run([sys.executable,'-B',str(Path(__file__).with_name('patch.py')),w,v,x,y],cwd=R,capture_output=True,text=True)
    if p.returncode: bad=1; left.append([w,v,x,y]); print('NOT APPLIED',w,v,p.stderr.strip()[-200:])
    else: print(p.stdout.strip()[:160])
F.write_text(json.dumps(left,ensure_ascii=False,indent=0)); sys.exit(bad)
