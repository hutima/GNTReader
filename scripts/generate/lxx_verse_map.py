"""Verse map from Swete's Greek Old Testament to the English BSB -> public/lxx-verse-map.json

    python3 scripts/generate/lxx_verse_map.py                  write the map, list the weakest chapters
    python3 scripts/generate/lxx_verse_map.py --sample SEED    also print 80 random verses beside their English
    (needs .generate-cache/lxx-syntax/extracted, like english_lxx.py)

Each Greek verse is compared with every BSB verse of its book: the glosses of its words and its names, and, in a
second pass, the English words that the first pass found with the same lemma. A path through the verses (next verse,
same verse again, one verse skipped, a jump to another place, or no English) is then chosen for the whole book, so
moved passages (Jeremiah, Proverbs, Exodus 35-40) are followed and Greek pluses stay without English.

Format: {"version": 1, "works": {WORK: {"code": CODE, "map": {chapter: items}, "none": {chapter: verses}}}}
  WORK     Swete work number ("001"). Works not listed have no map.
  chapter  Greek chapter label ("1", "prologue", "iva").
  items    space-separated "V[-W]=TARGET[+TARGET]"; V and W are Greek verse labels.
  TARGET   "[CODE:]c.v[*]". CODE defaults to the work's "code". In a range V-W the English verse number rises
           with the Greek one (V+n -> v+n); with "*" every verse of the range has the same English verse.
  none     comma-separated Greek verses or ranges that have no English verse.
A verse named in neither has the same chapter and verse in "code". A range covers whole numbers only; labels
such as "35a" are always named one by one.
"""
import collections, json, math, random, re, sys, unicodedata as U
from multiprocessing import Pool
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
import english_lxx as L

WORKS = dict(zip('001 002 003 004 005 006 008 010 011 012 013 014 015 016'.split(),
                 'GEN EXO LEV NUM DEU JOS JDG RUT 1SA 2SA 1KI 2KI 1CH 2CH'.split()))
WORKS |= {'018': 'EZR NEH', '019': 'EST', '027': 'PSA', '029': 'PRO', '030': 'ECC', '031': 'SNG', '032': 'JOB', '048': 'ISA', '049': 'JER', '051': 'LAM', '053': 'EZK', '056': 'DAN', '057': 'DAN'}
WORKS |= dict(zip('036 037 038 039 040 041 042 043 044 045 046 047'.split(), 'HOS AMO MIC JOL OBA JON NAM HAB ZEP HAG ZEC MAL'.split()))
SKIP_POS = {'article', 'conjunction', 'preposition', 'particle', 'pronoun'}
STOP = L.STOP | set('then there said says say when one all who into out upon over also may let has him his now behold came come'.split())
EXTRA = {'κύριος': 'lord', 'θεός': 'god', 'εἶπον': 'said say', 'λέγω': 'said say saying', 'υἱός': 'son sons children', 'γῆ': 'land earth', 'οἶκος': 'house temple family',
         'ἀνήρ': 'man men husband', 'γυνή': 'woman wife wives women', 'ψυχή': 'soul life', 'ἔθνος': 'nation nations gentiles', 'λαός': 'people', 'διαθήκη': 'covenant',
         'ἔλεος': 'mercy devotion love', 'δίδωμι': 'give gave given', 'ποιέω': 'made make did', 'γίνομαι': 'became', 'ἔρχομαι': 'went'}


def stem(x):
    x = re.sub(r'(ing|ed|es|s|ly|eth)$', '', x) if len(x) > 4 else x
    return x[:6]


def english(text):
    return {stem(x) for x in re.findall(r'[a-z]+', text.lower().replace('’s', '')) if x not in STOP and len(x) > 2}


def skeleton(name):
    """Consonants of a name, so that Greek and Hebrew spellings meet."""
    t = name.lower().replace('ph', 'f').replace('th', 't').replace('ch', 'k').replace('kh', 'k').replace('sh', 's').replace('c', 'k').replace('z', 's').replace('j', 'i').replace('h', '')
    t = re.sub(r'(os|as|es|us|is|on|an)$', '', t) if len(t) > 4 else t
    t = t[:1] + re.sub(r'[aeiouyw]', '', t[1:])
    if t[:1] in 'aeiouy': t = 'a' + t[1:]
    return re.sub(r'(.)\1+', r'\1', t)


def norm(lemma):
    return U.normalize('NFC', (lemma or '').lower()).replace('ς', 'σ')


def lemmas(words):
    """{key: word} of the words that carry meaning."""
    return {f"{ {'participle': 'verb', 'infinitive': 'verb'}.get(w['pos'], w['pos'])}|{norm(w['lemma'])}": w for w in words.values() if w['pos'] not in SKIP_POS and w['lemma']}


def bsb(code):
    out = collections.OrderedDict()
    for c, verses in json.load(open(f'public/bsb-interlinear/{code}.json', encoding='utf-8'))['chapters'].items():
        for v, phrases in verses.items(): out[code, int(c), int(v)] = ' '.join(p[0] for p in phrases if p[0])
    return out


def prior(work, c, v, code, ec, ev):
    """A small preference for the expected place."""
    if not c.isdigit(): return 0.0
    c = int(c); n = int(re.match(r'\d*', v)[0] or 0)
    if work == '018': ec += 10 if code == 'NEH' else 0; code = 'EZR'
    if work == '027':
        chapters = [c] if c <= 8 or c >= 148 else [9, 10] if c == 9 else [c + 1] if c <= 112 else [114, 115] if c == 113 else [116] if c <= 115 else [c + 1] if c <= 145 else [147]
        return (.05 + (.03 if 0 <= n - ev <= 2 else 0)) if ec in chapters else 0.0
    if work == '049':
        moved = {25: 49, 26: 46, 27: 50, 28: 51, 29: 47, 30: 49, 31: 48, 32: 25, 49: 42, 50: 43, 51: 44}
        want = moved.get(c, c + 1 if 33 <= c <= 50 else c)
        return (.06 if ec == want else 0.0) + (.02 if ec == want and ev == n else 0)
    return (.05 if ec == c else 0.0) + (.04 if ec == c and ev == n else 0)


def features(G, gl, learned, E, skeletons):
    """sim[j] = {i: similarity} of Greek verse j and BSB verse i."""
    df = collections.Counter(s for t in E for s in t[1]); n = len(E)
    idf = {s: math.log(1 + n / k) for s, k in df.items()}
    where = collections.defaultdict(set)
    for i, (_, ss, _) in enumerate(E):
        for s in ss: where[s].add(i)
    names = collections.defaultdict(set)
    for i, (_, _, sk) in enumerate(E):
        for s in sk: names[s].add(i)
    hits = {}
    def lookup(key, w):
        if key not in hits:
            stems = english(gl.get(key, '') + ' ' + EXTRA.get(w['lemma'], '')) | learned.get(key, set())
            found = set().union(set(), *(where.get(s, ()) for s in stems))
            if w['pos'] == 'propernoun':
                sk = skeleton(L.latin(w))
                if len(sk) >= 2: found |= names.get(sk, set())
            weight = math.log(1 + n / len(found)) if found else (3.0 if w['pos'] == 'propernoun' else 1.5)
            if len(found) > n / 4: weight *= .4
            hits[key] = found, weight
        return hits[key]
    total = [max(sum(idf[s] for s in ss), 4.0) for _, ss, _ in E]
    sim = []
    for _, words in G:
        row = collections.defaultdict(float); mine = 0.0
        for key, w in lemmas(words).items():
            found, weight = lookup(key, w); mine += weight
            for i in found: row[i] += weight
        mine = max(mine, 3.0)
        sim.append({i: min(x / math.sqrt(mine * total[i]), 1.0) for i, x in row.items()})
    return sim


def path(sim, pri, n):
    """The best English verse (or None) for every Greek verse. State i = on verse i; n + i = no English, last on i."""
    FLOOR, JUMP, NONE = .13, .30, 0.0
    best = [-.02 * min(i, 20) for i in range(n)] + [-1e9] * n; back = []
    for j, row in enumerate(sim):
        new = [0.0] * (2 * n); step = [0] * (2 * n)
        top = max(range(2 * n), key=best.__getitem__); jump = best[top] - JUMP
        for i in range(n):
            v, s = jump, top
            for d, cost in ((1, .06), (0, -.05), (2, -.02), (3, -.10), (4, -.14), (5, -.15), (6, -.16)):
                if i >= d:
                    for k in (i - d, n + i - d):
                        x = best[k] + (cost if k < n else min(cost, .01) - .01)
                        if x > v: v, s = x, k
            new[i] = v + row.get(i, 0.0) + pri(j, i) - FLOOR; step[i] = s
            s = i if best[i] - .04 >= best[n + i] else n + i
            new[n + i] = max(best[i] - .04, best[n + i]) + NONE; step[n + i] = s
        best = new; back.append(step)
    k = max(range(2 * n), key=best.__getitem__); out = [None] * len(sim)
    for j in range(len(sim) - 1, -1, -1):
        out[j] = k if k < n else None; k = back[j][k]
    return out


def plus(work, c, v):
    """Greek verses known to have no English verse of their own: the large additions and the lettered pluses."""
    n = int(v) if v.isdigit() else None
    if work == '027': return c == '151'
    if work in ('056', '057'): return c == '3' and n is not None and 24 <= n <= 90
    if work == '019': return c == 'prologue' or (v not in ('1a', '2a', '3a') if c == '10' else n is None)
    if work in ('029', '032'): return n is None
    if work == '013': return n is None and (c == '2' and v[:2] in ('35', '46') or c == '12' and v[:2] == '24')
    return False


# Verses settled by reading, by Greek verse: "chapter:verse" of the English, "+" for two, "-" for none.
READ = {
    '001': '17:25=17:25 36:17=36:17 36:18=36:18 6:1=5:32+6:1 31:47=31:47 31:48=31:48+31:51 35:16=35:16+35:21 47:5=47:5+47:6',
    '002': '1:13=1:13 4:25=4:25 23:7=23:7 28:26=28:30 35:13=35:9 35:14=35:15 35:17=35:16 38:18=36:34+36:36 38:19=- 38:20=- 38:22=38:1 38:26=38:8 38:27=40:31+40:32 39:10=38:30 39:11=39:32 39:12=- 39:13=39:1 39:16=39:37+39:38 40:6=40:6 21:16=21:17 28:23=28:29 36:8=39:1 36:9=39:2 36:10=39:3 36:11=39:4 36:12=39:5 36:13=39:6 38:4=37:5 38:5=37:6 38:10=37:13+37:14 38:24=38:4+38:5+38:7 25:32=25:33 25:33=25:34 25:34=25:35 25:35=25:34 39:17=39:37 39:21=39:34+39:40 38:9=37:10+37:11',
    '003': '2:4=2:4 2:5=2:5 6:34=7:4 7:2=7:12 11:14=11:14 11:15=11:16 11:16=11:16 11:17=11:17 11:18=11:18 23:19=23:19 24:12=24:12 8:11=8:10+8:11',
    '004': '7:15=7:15 7:21=7:21 7:27=7:27 7:33=7:33 7:39=7:39 7:45=7:45 7:51=7:51 7:57=7:57 7:63=7:63 7:69=7:69 7:75=7:75 7:81=7:81 18:9=18:9 26:47=26:43 27:23=27:23 36:11=36:11 1:36=1:24 1:37=1:25 26:16=26:20 26:17=26:21 30:15=30:14 1:9=1:9+1:10',
    '005': '14:13=14:13 14:14=14:14 14:15=14:15 14:16=14:16 14:17=14:17 14:18=14:19 28:5=28:5 14:17=14:17+14:18 23:24=23:25',
    '006': '12:23=12:23 24:31=24:31 12:21=12:21+12:22 19:47=19:47 6:4=6:5',
    '008': '11:9=11:9 20:25=20:25',
    '011': '17:49=17:49 30:12=30:12 20:38=20:37+20:38 4:15=4:14+4:15',
    '012': '5:16=5:16',
    '013': '4:31=3:1 4:32=9:16 4:33=9:17 6:4=6:37 6:5=6:38 6:8=6:9 7:32=7:47 7:50=7:1 10:22=10:22 10:24=9:19 10:30=4:21 17:22=17:22 6:18=6:17+6:19 6:30=6:31 7:7=7:21 7:12=7:26 8:53a=8:12+8:13 10:24=9:19+9:20+9:21 11:1=11:1+11:3 11:5=11:7 11:14=11:14+11:23+11:24 11:43=11:43+12:2 16:28e=22:47 16:28g=22:49 10:23=9:15+9:17+9:18+9:19 16:28a=22:41+22:42',
    '014': '1:18d=3:3 23:1=22:20+23:1',
    '015': '1:17=1:17 8:10=8:10 16:27=16:27 1:51=1:48+1:51',
    '018': '17:28=NEH:7:28 21:17=NEH:11:17 21:18=NEH:11:18 21:27=NEH:11:27 17:14=NEH:7:14',
    '019': '9:30=9:31',
    '027': '3:2=3:1 11:4=12:3 11:5=12:4 83:2=84:1 129:6=130:6',
    '029': '1:26=1:26 11:3=- 12:13=12:13 15:27=15:27+16:6 15:28=15:28+16:7 15:29=15:29+16:8 16:1=16:9 16:2=15:30 16:3=15:32 16:4=15:33 16:5=16:4 16:6=16:5 16:7=- 16:8=- 16:9=16:4 18:17=18:17 18:18=18:18 24:8=24:8 29:45=31:26+31:27',
    '030': '7:16=7:15 7:17=7:16',
    '032': '9:14=9:14 16:3=16:3 31:11=31:11 9:15=9:15 10:21=10:21+10:22 41:2=41:10+41:11',
    '044': '3:2=3:1+3:2',
    '048': '3:20=3:20 13:22=13:22 38:14=38:14+38:15',
    '049': '5:16=5:16+5:17 10:5a=10:5 25:7=25:7 25:8=25:8 38:35=31:37 52:31=52:31 1:19=1:19 2:36=2:36+2:37',
    '051': '3:21=3:21',
    '053': '7:3=7:6 7:4=7:7 7:5=7:8 7:6=7:9 7:7=7:3 7:8=7:4 7:9=7:5 20:49=20:49 33:25=33:25 39:14=39:14 32:21=32:19+32:21 39:13=39:12+39:13 1:2=1:2+1:3 2:1=1:28+2:1',
    '056': '5:9=- 6:15=- 4:8=4:11 4:9=4:12',
}


def solve(job):
    work, learned = job
    gl = json.load(open('src/io/lxx-glosses/corpus.json', encoding='utf-8'))
    G = list(L.swete(work).items()); text = {}
    for code in WORKS[work].split(): text |= bsb(code)
    E = [(k, english(t), {skeleton(x) for x in re.findall(r'\b[A-Z][a-z]+', t)}) for k, t in text.items()]
    keys = [e[0] for e in E]; n = len(E)
    sim = features(G, gl, learned, E, None)
    cache = {}
    def pri(j, i):
        if (j, i) not in cache: cache[j, i] = prior(work, *G[j][0], *keys[i])
        return cache[j, i]
    for j, ((c, v), _) in enumerate(G):   # a lettered verse needs good evidence
        if plus(work, c, v): sim[j] = {}
        elif not v.isdigit(): sim[j] = {i: x for i, x in sim[j].items() if x >= .3}
    got = path(sim, pri, n)
    got = [None if plus(work, *k) or not k[1].isdigit() and not sim[j].get(got[j]) and not (work == '019') else got[j] for j, (k, _) in enumerate(G)]
    if work == '027':   # the first line of a psalm, title or not, belongs to an English verse 1
        for j in range(len(G) - 1, -1, -1):
            if G[j][0][1] == '1' and got[j] is None:
                k = next((got[x] for x in range(j + 1, min(j + 4, len(G))) if got[x] is not None), None)
                if k is not None and keys[k][2] == 1: got[j:j + 1] = [k]
    for j, (k, _) in enumerate(G):   # known places that the words alone do not settle
        if work == '019' and k[0] == '10' and k[1] in ('1a', '2a', '3a'): got[j] = keys.index(('EST', 10, int(k[1][0])))
        if work == '013' and k == ('8', '53a'): got[j] = keys.index(('1KI', 8, 12))
    for j in range(len(G)):   # a lone verse far from its neighbours needs more than a few common words
        i = got[j]
        if i is None or sim[j].get(i, 0) >= .8 and len(lemmas(G[j][1])) >= 5: continue
        near = [next((got[x] for x in xs if 0 <= x < len(G) and got[x] is not None), None) for xs in (range(j - 1, j - 4, -1), range(j + 1, j + 4))]
        if any(x is not None and abs(x - i) <= 6 for x in near) or sim[j].get(i, 0) >= .45 and len(lemmas(G[j][1])) >= 8: continue
        a, b = near
        got[j] = a + 1 if a is not None and b is not None and b - a == 2 else None
    res = [[i] if i is not None else [] for i in got]
    used = {i for i in got if i is not None}
    # Short verses without a common word: fill a gap of the same size on both sides of the same run.
    j = 0
    while j < len(G):
        if res[j]: j += 1; continue
        k = j
        while k < len(G) and not res[k]: k += 1
        if 0 < j and k < len(G) and k - j <= 3:
            a, b = res[j - 1][-1], res[k][0]
            if b - a - 1 == k - j and not any(plus(work, *G[x][0]) for x in range(j, k)) and all(G[x][0][1].isdigit() and keys[a + 1 + x - j][2] == int(G[x][0][1]) and sim[x].get(a + 1 + x - j, 0) > .03 for x in range(j, k)):
                for x in range(j, k): res[x] = [a + 1 + x - j]; used.add(a + 1 + x - j)
        j = k
    # One Greek verse that holds two English verses.
    for j in range(len(G)):
        if len(res[j]) != 1: continue
        mine = lemmas(G[j][1])
        for d in (1, -1):
            i = res[j][-1] + 1 if d == 1 else res[j][0] - 1
            if 0 <= i < n and i not in used and sim[j].get(i, 0) > .3 and not plus(work, *G[j][0]) and len(G[j][1]) > .75 * len((text[keys[i]] + ' ' + text[keys[res[j][0]]]).split()):
                res[j] = sorted(res[j] + [i]); used.add(i)
    read = dict(x.split('=') for x in READ.get(work, '').split())
    for j, ((c, v), _) in enumerate(G):
        t = read.get(f'{c}:{v}')
        if t:
            res[j] = [] if t == '-' else [keys.index((*(x.split(':')[:-2] or [WORKS[work].split()[0]]), int(x.split(':')[-2]), int(x.split(':')[-1]))) for x in t.split('+')]
    score = [max((sim[j].get(i, 0) for i in r), default=0) for j, r in enumerate(res)]
    return work, [k for k, _ in G], [[keys[i] for i in r] for r in res], score


def learn(results):
    """{lemma key: stems} that stand beside it in the verses the first pass is sure of."""
    with_lemma, together, all_stems = collections.Counter(), collections.defaultdict(collections.Counter), collections.Counter(); pairs = 0
    for work, greek, eng, score in results:
        G = L.swete(work); text = {}
        for code in WORKS[work].split(): text |= bsb(code)
        for k, targets, s in zip(greek, eng, score):
            if len(targets) != 1 or s < .2: continue
            stems = english(text[targets[0]]); pairs += 1; all_stems.update(stems)
            for key in lemmas(G[k]): with_lemma[key] += 1; together[key].update(stems)
    out = {}
    for key, c in together.items():
        total = with_lemma[key]
        good = {s for s, x in c.items() if x >= 2 and x / total >= .34 and x / total > 6 * all_stems[s] / pairs}
        if good: out[key] = set(sorted(good, key=lambda s: -c[s])[:6])
    return out


def ranges(items):
    """[(chapter, verse, value)] in Greek order -> runs [chapter, first, last, value] of numbers that follow."""
    out = []
    for c, v, value in items:
        p = out[-1] if out else None
        num = lambda x: int(x) if x.isdigit() else None
        if p and p[0] == c and num(v) is not None and num(p[2]) is not None and num(v) == num(p[2]) + 1:
            (code, ec, ev, mode) = p[3] or (None,) * 4
            if value is None and p[3] is None: p[2] = v; continue
            if value and p[3] and value[:2] == (code, ec):
                single = p[1] == p[2]; step = value[2] - ev
                if mode in (None, '+') and step == num(v) - num(p[1]): p[2] = v; p[3] = (code, ec, ev, '+'); continue
                if step == 0 and (mode == '*' or single): p[2] = v; p[3] = (code, ec, ev, '*'); continue
        out.append([c, v, v, value])
    return out


def build(results):
    works = {}
    for work, greek, eng, _ in sorted(results):
        code = WORKS[work].split()[0]; items = []; same = set()
        for (c, v), targets in zip(greek, eng):
            if len(targets) == 1 and targets[0][0] == code and f'{targets[0][1]}' == c and f'{targets[0][2]}' == v: same.add((c, v))
        singles = []
        for (c, v), targets in zip(greek, eng):
            if (c, v) in same: singles.append((c, v, 'same'))
            elif len(targets) > 1: singles.append((c, v, tuple(targets)))
            else: singles.append((c, v, (*targets[0], None) if targets else None))
        mapping, none = collections.defaultdict(list), collections.defaultdict(list)
        # "same" and several targets break a run.
        run = []
        def flush():
            for c, a, b, value in ranges(run):
                span = a if a == b else f'{a}-{b}'
                if value is None: none[c].append(span); continue
                ecode, ec, ev, mode = value
                mapping[c].append(f"{span}={'' if ecode == code else ecode + ':'}{ec}.{ev}{'*' if mode == '*' else ''}")
            run.clear()
        for c, v, value in singles:
            if value == 'same' or value and isinstance(value[0], tuple):
                flush()
                if value != 'same': mapping[c].append(v + '=' + '+'.join(f"{'' if t[0] == code else t[0] + ':'}{t[1]}.{t[2]}" for t in value))
            else: run.append((c, v, value))
        flush()
        works[work] = {'code': code}
        if mapping: works[work]['map'] = {c: ' '.join(x) for c, x in mapping.items()}
        if none: works[work]['none'] = {c: ','.join(x) for c, x in none.items()}
    return works


def differs(work, k, targets):
    return not (len(targets) == 1 and targets[0][0] == WORKS[work].split()[0] and (str(targets[0][1]), str(targets[0][2])) == k)


def sample(results, seed):
    """A third of 80 verses from chapters where some verse changes its place."""
    changed, plain = [], []
    for work, greek, eng, _ in sorted(results):
        chapters = {k[0] for k, t in zip(greek, eng) if differs(work, k, t)}
        for k, t in zip(greek, eng): (changed if k[0] in chapters else plain).append((work, k, t))
    rng = random.Random(seed)
    for no, (work, k, targets) in enumerate(rng.sample(changed, 27) + rng.sample(plain, 53), 1):
        text = {}
        for code in WORKS[work].split(): text |= bsb(code)
        print(f"\n#{no} {work} {WORKS[work]} {k[0]}:{k[1]} -> {' + '.join(f'{a} {b}:{c}' for a, b, c in targets) or 'NONE'}")
        print(' G', ' '.join(w['surface'] + w['after'] for w in L.swete(work)[k].values())[:260])
        print(' E', ' '.join(text[t] for t in targets)[:260])


if __name__ == '__main__':
    with Pool(8) as pool:
        first = pool.map(solve, [(w, {}) for w in WORKS], chunksize=1)
        learned = learn(first)
        results = pool.map(solve, [(w, learned) for w in WORKS], chunksize=1)
    Path('public/lxx-verse-map.json').write_text(json.dumps({'version': 1, 'works': build(results)}, separators=(',', ':')) + '\n', encoding='utf-8')
    groups = {'Law': '001 002 003 004 005', 'History': '006 008 010 011 012 013 014 015 016 018 019', 'Poetry': '027 029 030 031 032',
              'Prophets': '036 037 038 039 040 041 042 043 044 045 046 047 048 049 051 053 056 057'}
    for name, ids in groups.items():
        rows = [(w, k, t) for w, greek, eng, _ in results if w in ids.split() for k, t in zip(greek, eng)]
        print(name, 'verses', len(rows), 'mapped', sum(bool(t) for *_, t in rows), 'other number', sum(bool(t) and differs(w, k, t) for w, k, t in rows), 'unmatched', sum(not t for *_, t in rows))
    chapters = collections.defaultdict(list)
    for w, greek, eng, score in results:
        for k, t, s in zip(greek, eng, score): chapters[w, k[0]].append((s, not t))
    low = sorted((sum(s for s, _ in x) / len(x), w, c, sum(u for _, u in x), len(x)) for (w, c), x in chapters.items() if len(x) > 4)
    print('weakest chapters (work chapter score unmatched/verses):', '; '.join(f'{w} {c} {s:.2f} {u}/{n}' for s, w, c, u, n in low[:20]))
    print('file', Path('public/lxx-verse-map.json').stat().st_size, 'bytes; learned lemmas', len(learned))
    if '--sample' in sys.argv: sample(results, int(sys.argv[sys.argv.index('--sample') + 1]))
