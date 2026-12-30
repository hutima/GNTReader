#!/usr/bin/env python3
"""Resolve a plan's `unresolved` items with a worker. prep WORK... | check BATCH... | finish WORK..."""
import json,sys,unicodedata as ud
from pathlib import Path
R=Path(__file__).resolve().parents[3]; P=R/'.generate-cache/lxx-syntax/swete-plans'; SW=R/'.generate-cache/lxx-syntax/swete'
D=P/'resolve-work'; D.mkdir(exist_ok=True)
SKIP_KINDS={"boundary_uncertain","duplicate_label_quarantine","protected_verse"}

INSTRUCTIONS = """You are an expert Septuagint (LXX) Swete textual critic evaluating unresolved comparison differences between the First1KGreek reader text and Eliran Wong's LXX-Swete-1930 (plus Christoph Jasinski's LXX-Swete where available).
CRITICAL: Do NOT call any tools. Immediately call `finish` with JSON `{"apply": [...]}`.

RULES
1. Preserve Swete! Never substitute Rahlfs, Brenton, another recension, or MT.
2. Output ONLY items where the reader text has a clear transcription error, missing accent/iota-subscript/breathing making a wrong form, OCR corruption, duplicated word, split/merged word, or genuine omitted word/passage that the witness (Wong or Jasinski) reliably fixes in Greek context.
3. Omit items (keep reader) when:
   - The reader is already valid Swete Greek and Wong has an OCR typo, missing accent, or questionable variant.
   - The difference is purely a verse-boundary shift or extra words in reader that could belong to Swete or a neighboring verse (never delete authentic Swete words unless it is an obvious mechanical duplication like `καὶ καὶ`).
   - Witnesses disagree and the reader reading is already sensible.
4. For each item you include in `"apply"`:
   - `"id"`: exact integer id from the item.
   - `"before"`: exact substring copied verbatim from `reader` (include 1–2 adjacent words if the target word is very short like `καὶ` or `τὸ` or empty omission insertion point!). For an omitted word/passage, `"before"` MUST be a short 2–3 word exact anchor from `reader` surrounding the insertion point, and `"after"` MUST be that anchor with the missing word(s) inserted cleanly!
   - `"after"`: corrected Greek replacement in NFC Unicode matching reader punctuation/spacing.

Return ONLY `{"apply": [{"id": ..., "before": "...", "after": "..."}, ...]}`. Return `{"apply": []}` if none should change.
"""


def find_unique_pair(text: str, before: str, after: str) -> tuple[str, str] | None:
    if not before or before == after:
        return None
    if text.count(before) == 1:
        return (before, after)
    nfc_chars, raw_starts, raw_ends = [], [], []
    i = 0
    while i < len(text):
        j = i + 1
        while j < len(text) and ud.category(text[j]).startswith("M"):
            j += 1
        for ch in ud.normalize("NFC", text[i:j]):
            nfc_chars.append(ch)
            raw_starts.append(i)
            raw_ends.append(j)
        i = j
    nfc_str = "".join(nfc_chars)
    b_nfc = ud.normalize("NFC", before)
    if not b_nfc:
        return None
    matches = []
    pos = 0
    while True:
        idx = nfc_str.find(b_nfc, pos)
        if idx < 0:
            break
        matches.append(text[raw_starts[idx]:raw_ends[idx + len(b_nfc) - 1]])
        pos = idx + 1
    if len(matches) == 1:
        exact = matches[0]
        return None if exact == after else (exact, after)
    return None


J=lambda p:json.loads(Path(p).read_text())
def load(w):
    plan=J(P/f'{w}.json'); ev=dict(J(SW/f'{w}.json')['base'])
    for v,ps in plan['auto_apply'].items():
        for b,a in ps:
            if ev.get(v,'').count(b)==1: ev[v]=ev[v].replace(b,a,1)
    return plan,ev
def apply(w,files):
    plan,ev=load(w); acc=[];rej=[]
    for f in files:
        ids=set(J(str(f).replace('.out.json','.ids.json')))
        for it in J(f)['apply']:
            i=it.get('id')
            if i not in ids: rej.append({'id':i,'reason':'unknown_id'}); continue
            u=plan['unresolved'][i]; v=u['verse']; cur=ev.get(v,''); a=ud.normalize('NFC',it.get('after','')); pr=find_unique_pair(cur,it.get('before',''),a)
            if not pr: rej.append({'id':i,'verse':v,'before':it.get('before'),'after':a,'reason':'not_unique_or_missing'}); continue
            ev[v]=cur.replace(pr[0],pr[1],1); acc.append({'id':i,'verse':v,'kind':u['kind'],'pair':list(pr)})
    return acc,rej
def main():
    cmd,*a=sys.argv[1:]
    if cmd=='prep':
        N=80
        for w in a:
            plan,ev=load(w); items=[(i,u) for i,u in enumerate(plan['unresolved']) if u['kind'] not in SKIP_KINDS]
            bs=[items[i:i+N] for i in range(0,len(items),N)]; tot=0
            for n,b in enumerate(bs):
                L=[INSTRUCTIONS,f'=== WORK {w} BATCH {n+1}/{len(bs)} ===']
                for i,u in b:
                    full=ev.get(u['verse'],u.get('reader','')); r=full or u.get('reader',''); j=f" | J={u['jasinski']}" if u.get('jasinski') else ''
                    L.append(f"ID={i} [{u['verse']}] ({u['kind']}/{u.get('reason','')})\n  R: {r}\n  W: {u.get('wong','')}{j}")
                t='\n'.join(L); tot+=len(t); (D/f'{w}_r{n:02d}.prompt.txt').write_text(t); (D/f'{w}_r{n:02d}.ids.json').write_text(json.dumps([i for i,_ in b]))
            print(w,'items',len(items),'batches',len(bs),'chars',tot)
    elif cmd=='check':
        bad=0
        for b in a:
            f=D/f'{b}.out.json'
            try: acc,rej=apply(b[:3],[f])
            except Exception as e: print(b,'ERROR',repr(e)); bad=1; continue
            print(b,'usable',len(acc),'rejected',len(rej)); [print('  ',json.dumps(r,ensure_ascii=False)) for r in rej]; bad|=bool(rej)
        sys.exit(bad)
    elif cmd=='finish':
        for w in a:
            ids=sorted(D.glob(f'{w}_r*.ids.json')); files=[Path(str(p).replace('.ids.','.out.')) for p in ids]
            miss=[f.name for f in files if not f.exists()]
            if miss: sys.exit(f'{w} missing {miss}')
            acc,rej=apply(w,files); n=sum(len(J(p)) for p in ids)
            (P/f'{w}-resolved.json').write_text(json.dumps({'work':w,'reviewed_items':n,'accepted_count':len(acc),'rejected_count':len(rej),'accepted':acc,'rejected':rej},ensure_ascii=False,indent=2)+'\n'); print(w,'reviewed',n,'accepted',len(acc),'rejected',len(rej))
if __name__=='__main__': main()   # review.py imports this file: nothing may run then
