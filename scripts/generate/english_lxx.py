"""English for the LXX books that the BSB lacks -> public/english-lxx/WORK.json

WEB books: the words of the World English Bible Updated (eBible.org, public domain; USFM in
.generate-cache/webu/usfm) unchanged, each verse under the Swete verse where it begins. The place is found by
comparing the English with the glosses of the Greek words. Machine books: .generate-cache/english/out/*.txt.

    python3 scripts/generate/english_lxx.py            write all
    python3 scripts/generate/english_lxx.py --map 034  show every verse that changes its number
"""
import collections, glob, hashlib, json, math, re, sys, unicodedata as U
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
import swete_retag as RT

WEB = {'017': [('1ES', None)], '019': [('ESG', None)], '020': [('JDT', None)], '021': [('TOB', None)], '023': [('1MA', None)],
       '024': [('2MA', None)], '025': [('3MA', None)], '026': [('4MA', None)], '033': [('WIS', None)], '034': [('SIR', None)],
       '050': [('BAR', range(1, 6))], '052': [('BAR', [6])], '055': [('DAG', [13])], '057': [('DAG', range(1, 13))], '059': [('DAG', [14])]}
MACHINE = {'022': 3, '028': 2, '035': 2, '054': 1, '056': 4, '058': 1}
STOP = set('the a an of to and in for it is be he she his her him they them their that this with on at by from as was were are not i you your my me we us our who which what will shall have has had do did but or so all'.split())
OUT = Path('public/english-lxx')


def usfm(code, marks=None):
    """{(chapter, label): (text, heading)} in order; notes and cross references are left out."""
    src = open(glob.glob(f'.generate-cache/webu/usfm/*-{code}engwebu.usfm')[0], encoding='utf-8').read()
    # One note stands between two words without a space.
    src = re.sub(r'(\w?)\\(f|x|fe)\s.*?\\\2\*(\w?)', lambda m: f"{m[1]}{' ' if m[1] and m[3] else ''}{m[3]}", src, flags=re.S)
    out, ch, label, head = collections.OrderedDict(), 0, None, []
    pending, gap = None, False
    for m in re.finditer(r'\\(\+?[a-z]+\d?)(\*|[ \n]?)([^\\]*)', src):
        tag, end, text = m[1].lstrip('+'), m[2] == '*', m[3]
        if tag == 'c':
            ch, label, pending, gap = int(text.split()[0]), None, None, False
            continue
        if tag == 'b': gap = True
        if tag in ('q1', 'q2', 'q3'): pending = int(tag[1])
        if tag in ('p', 'm', 'pi1'): pending = 0
        if tag == 'v':
            label, _, text = text.partition(' '); out[ch, label.strip()] = ['', ' '.join(head)]; head = []
        elif tag in ('s', 's1', 's2', 'd', 'sp', 'qa') and not end: head.append(text.strip()); label_open = False; continue
        elif tag in ('id', 'h', 'toc1', 'toc2', 'toc3', 'mt1', 'mt2', 'mt3', 'ip', 'ide', 'rem', 'cl', 'cp', 'cd', 'is', 'is1', 'r'): continue
        if tag == 'w': text = text.split('|')[0]
        if label is not None and text.strip() and (pending is not None or gap):
            if marks is not None:
                key = (ch, label.strip())
                marks.setdefault(key, []).append((out[key][0], pending or 0, gap))
            pending, gap = None, False
        if label is not None: out[ch, label.strip()][0] += (' ' if not end and tag not in ('w', 'wj', 'nd', 'add', 'bk', 'qs', 'it', 'tl') else '') + text
    clean = lambda s: re.sub(r'\s+([,.;:!?’”])', r'\1', re.sub(r'([“‘])\s+', r'\1', re.sub(r'\s+', ' ', s))).strip()
    if marks is not None:
        for key, starts in marks.items():
            marks[key] = [(len(clean(prefix).split()), indent, gap) for prefix, indent, gap in starts]
    assert len(out) == len(re.findall(r'\\v ', src)), code
    return collections.OrderedDict((k, (clean(t), clean(h))) for k, (t, h) in out.items() if clean(t))


def web_lines(work, chapters):
    """Carry USFM line starts through verse renumbering by counting words in the unchanged English."""
    source, starts = [], {}
    for code, selected in WEB.get(work, [('PS2', None)]):
        marks = {}
        for key, (text, _) in usfm(code, marks).items():
            if selected is not None and key[0] not in selected: continue
            for offset, indent, gap in marks.get(key, []):
                if indent or gap or offset:
                    starts[len(source) + offset] = (indent, gap)
            source.extend(text.split())
    pos = 0
    for chapter in chapters:
        layout = {}
        for v, text, *_ in chapter['verses']:
            words = text.split()
            assert source[pos:pos + len(words)] == words, (work, chapter['label'], v)
            lines = [[i, *starts[pos + i]] for i in range(len(words)) if pos + i in starts]
            if lines:
                if lines[0][0]: lines.insert(0, [0, 0, False])
                layout[v] = lines
            pos += len(words)
        if layout: chapter['lines'] = layout
    assert pos == len(source), work


def swete(work):
    """{(chapter label, verse label): {wordIndex: word}} in reading order."""
    data = json.load(open(f'.generate-cache/lxx-syntax/extracted/{work}.json', encoding='utf-8')); out = collections.OrderedDict()
    for s in RT.sentences(data).values():
        for w in s['words']:
            c, _, v = w['verseKey'].rpartition(':'); out.setdefault((c, v), {})[w['chunkIdx'] + 1] = w
    return out


def stems(text):
    return {re.sub(r'(ing|ed|es|s|ly|eth)$', '', x)[:6] for x in re.findall(r'[a-z]+', U.normalize('NFD', text.lower())) if x not in STOP and len(x) > 2}


def latin(w):
    """A name in Latin letters."""
    if w['pos'] != 'propernoun': return ''
    t = U.normalize('NFD', (w['lemma'] or '').lower()).replace('ς', 'σ')
    return ''.join({'θ': 'th', 'φ': 'ph', 'χ': 'ch', 'ψ': 'ps', 'ξ': 'x', 'η': 'e', 'ω': 'o', 'υ': 'u', 'σ': 's', 'ρ': 'r', 'λ': 'l', 'μ': 'm', 'ν': 'n', 'π': 'p', 'τ': 't',
                    'κ': 'k', 'γ': 'g', 'δ': 'd', 'β': 'b', 'α': 'a', 'ε': 'e', 'ι': 'i', 'ο': 'o', 'ζ': 'z'}.get(c, c) for c in t if not U.combining(c))


def pieces(work, text):
    """A very long verse (the additions of Esther stand inside one verse) falls into its sentences.
    The verses of the Letter of Jeremiah break at other places than Swete's, also within a sentence."""
    if work == '052': return re.split(r'(?<=[.?!;,:—]) ', text)
    return re.split(r'(?<=[.?!”’\]—]) (?=[“‘\[A-Z])', text) if len(text) > 900 else [text]


def align(work, books):
    """[(web key, swete key)] in order: each WEB verse with the Swete verse where it begins."""
    glosses = json.load(open('src/io/lxx-glosses/corpus.json', encoding='utf-8'))
    def gloss(w):
        l = U.normalize('NFC', (w['lemma'] or '').lower()).replace('ς', 'σ'); p = {'participle': 'verb', 'infinitive': 'verb'}.get(w['pos'], w['pos'])
        g = glosses.get(f'{p}|{l}')
        if g: return g
        return latin(w)
    G = [(k, stems(' '.join(gloss(w) for w in ws.values())), len(ws)) for k, ws in swete(work).items()]
    E = [((code, *k, piece), stems(piece), len(piece.split())) for code, chs in books for k, (t, _) in usfm(code).items()
         if chs is None or k[0] in chs for piece in pieces(work, t)]
    df = collections.Counter(s for _, ss, _ in G + E for s in ss); N = len(G) + len(E)
    idf = lambda ss: sum(math.log(1 + N / df[s]) for s in ss)
    def sim(a, b):
        x = idf(a & b); return x / math.sqrt((idf(a) or 1) * (idf(b) or 1))
    n, m = len(E), len(G); INF = -1e9; band = 90
    best = [[INF] * (m + 1) for _ in range(n + 1)]; back = [[None] * (m + 1) for _ in range(n + 1)]; best[0][0] = 0
    for i in range(n + 1):
        mid = i * m // max(n, 1)
        for j in range(max(0, mid - band), min(m, mid + band) + 1):
            if best[i][j] == INF: continue
            for di, dj in ((1, 1), (1, 0), (0, 1), (2, 1), (1, 2), *(((3, 1), (4, 1), (5, 1), (6, 1), (7, 1), (8, 1)) if work == '052' else ())):
                if i + di > n or j + dj > m: continue
                if di and dj:
                    s = sim(set().union(*(e[1] for e in E[i:i + di])), set().union(*(g[1] for g in G[j:j + dj])))
                    le, lg = sum(e[2] for e in E[i:i + di]), sum(g[2] for g in G[j:j + dj])
                    s = s * (di + dj) / 2 - 0.12 * abs(math.log((le + 3) / (lg * 1.35 + 3))) - 0.12 * (di + dj - 2)
                    if work == '052': s = 2 * sim(set().union(*(e[1] for e in E[i:i + di])), G[j][1]) - 0.5 * abs(math.log((le + 3) / (lg * 1.35 + 3)))
                    if di == dj == 1 and E[i][0][2] == G[j][0][1]: s += 0.05
                else: s = -3 if work == '052' else -0.25
                if best[i][j] + s > best[i + di][j + dj]: best[i + di][j + dj] = best[i][j] + s; back[i + di][j + dj] = (di, dj)
    i, j, pairs = n, m, []
    while i or j:
        di, dj = back[i][j]
        if di: pairs += [(E[k][0], G[j - dj][0] if dj else None, sim(E[k][1], G[j - dj][1]) if dj else 0, (di, dj)) for k in range(i - 1, i - di - 1, -1)]
        i, j = i - di, j - dj
    return pairs[::-1]


def labels(work):
    """Chapter labels in reader order."""
    return list(dict.fromkeys(c for c, _ in swete(work)))


# Hand-checked starts in Swete. The WEB sometimes puts a clause on the
# other side of a verse or chapter boundary. Keep the English in reading order.
VERSE_STARTS = {
    '023': {
        '8:8': 'from the best of their provinces:', '9:8': 'and he became faint.',
        '9:13': 'and the earth shook', '9:55': 'At that time was Alcimus',
        '9:67': 'Then Simon and those', '10:76': 'The people of the city were afraid',
        '14:27': 'This is the copy of the writing:', '14:43': 'and that he should take charge',
    },
    '024': {
        '1:10': 'in the one hundred eighty-eighth year.', '1:21': 'When they declared to us',
        '4:28': 'even though Sostratus', '6:20': 'but first spat out', '13:8': 'and that justly;',
        '13:11': 'those who were at the point', '13:23': 'attacked the forces', '13:24': 'and graciously received',
    },
    '026': {'5:11': 'give up the folly', '18:7': '“I was a pure virgin'},
    '034': {
        '35:22': 'and he judges righteously', '39:1': 'He will seek out the wisdom',
        '41:4': 'This is the sentence from the Lord', '42:1': 'of repeating and speaking',
        '45:1': 'a man loved by God', '46:6': 'he caused war to break',
    },
}


def adjust_boundaries(work, out):
    if work == '034':
        # Swete interleaves 16a, 17a, 16b, 17b. The WEB keeps the halves together.
        out['7'] = collections.OrderedDict(('17a' if v == '16b' else v, pair) for v, pair in out['7'].items())
    starts = VERSE_STARTS.get(work, {})
    if work == '052':
        starts = {f':{v}': start for v, start in STARTS_052.items()}
    previous = None
    for c, verses in out.items():
        for v, current in verses.items():
            start = starts.get(f'{c}:{v}')
            if start:
                both = previous[0] + ' ' + current[0]
                assert both.count(start) == 1, (work, c, v)
                at = both.index(start)
                previous[0], current[0] = both[:at].strip(), both[at:]
            previous = current


def web(work):
    heads = {(code, *k): h for code, _ in WEB[work] for k, (_, h) in usfm(code).items()}
    out, last, seen = {c: collections.OrderedDict() for c in labels(work)}, None, set()
    for (code, c, v, piece), at, _, _ in align(work, WEB[work]):
        at = at or last; last = at
        head = '' if (code, c, v) in seen else heads[code, c, v]; seen.add((code, c, v))
        old = out[at[0]].get(at[1])
        out[at[0]][at[1]] = [f'{old[0]} {piece}', old[1]] if old else [piece, head]
    adjust_boundaries(work, out)
    chapters = [{'label': c, 'verses': [[v, t] + ([h] if h else []) for v, (t, h) in vs.items()]} for c, vs in out.items()]
    linked = links(work, out)
    for ch in chapters:
        if ch['label'] in linked: ch['pairs'] = linked[ch['label']]
    return {'chapters': chapters}


# Letter of Jeremiah: where a verse of Swete's starts, read by hand where the comparison is a phrase off.
STARTS_052 = {'4': 'Beware therefore', '6': 'For my angel', '18': 'They light candles', '25': 'Having no feet,', '30': 'And in their temples',
              '38': 'They are like the stones', '41': 'Yet they can’t perceive'}


def links(work, out, greek=None):
    """{chapter: [[verse, phrases]]} from .generate-cache/english/link, only when every part of the book is there."""
    parts = sorted(Path('.generate-cache/english/todo').glob(f'{work}-*.txt'))
    files = [Path('.generate-cache/english/link') / p.name for p in parts]
    if not parts or not all(f.exists() for f in files): return {}
    greek, found = greek or swete(work), {}
    for f in files:
        for line in f.read_text(encoding='utf-8').splitlines():
            if not line.strip(): continue
            ref, text = line.split('\t'); refs = [tuple(r.rpartition(':')[::2]) for r in ref.split('+')]
            words = [w['surface'] for r in refs for _, w in sorted(greek[r].items())]; pairs = []
            for x in text.split('|'):
                eng, nums = re.fullmatch(r'(.*)\{([\d,]+)\}', x).groups(); nums = [int(n) for n in nums.split(',')]
                pairs.append([eng.strip(), ' '.join(words[n - 1] for n in nums), *nums])
            assert sorted(p for x in pairs for p in x[2:]) == list(range(1, len(words) + 1)), (work, ref)
            assert ' '.join(x[0] for x in pairs if x[0]) == out[refs[0][0]][refs[0][1]][0], (work, ref)
            found.setdefault(refs[0][0], []).append([refs[0][1], pairs])
    if sum(map(len, found.values())) != sum(map(len, out.values())):
        print(work, 'links unfinished: left out'); return {}
    return found


def machine(work):
    greek, out = swete(work), {c: [] for c in labels(work)}
    for part in range(1, MACHINE[work] + 1):
        for line in open(f'.generate-cache/english/out/{work}-{part}.txt', encoding='utf-8'):
            if not line.strip(): continue
            ref, text = line.rstrip('\n').split('\t'); c, _, v = ref.rpartition(':'); words = greek[c, v]
            place = {n: i + 1 for i, n in enumerate(sorted(words))}; pairs = []
            for x in text.split('|'):
                eng, nums = re.fullmatch(r'(.*)\{([\d,]+)\}', x).groups(); nums = [int(n) for n in nums.split(',')]
                pairs.append([eng.strip(), ' '.join(words[n]['surface'] for n in nums), *(place[n] for n in nums)])
            assert sorted(p for x in pairs for p in x[2:]) == list(range(1, len(words) + 1)), (work, ref)
            out[c].append([v, pairs])
    return {'chapters': [{'label': c, 'pairs': vs} for c, vs in out.items()]}


def psalm151():
    vs = [[v, t] + ([h] if h else []) for (_, v), (t, h) in usfm('PS2').items()]
    greek = {('', v): ws for (c, v), ws in swete('027').items() if c == '151'}
    linked = links('151', {'': {x[0]: x[1:] for x in vs}}, greek)
    return {'chapters': [{'label': '', 'verses': vs, **({'pairs': linked['']} if linked else {})}]}


if __name__ == '__main__' and '--map' in sys.argv:
    for work in sys.argv[2:] or WEB:
        P = align(work, WEB[work]); run = None; same = 0
        used = {p[1] for p in P}; miss = [f'{a}:{b}' for a, b in swete(work) if (a, b) not in used]
        print('##', work, len(P), 'verses; Swete verses without a start:', len(miss), miss[:40])
        for (code, c, v, _), k, s, mv in P:
            if k and (k[0] in (str(c), '', '1') and k[1] == v) and mv == (1, 1): same += 1; continue
            print(f"  {c}:{v}->{':'.join(k) if k else '--'}({s:.2f}{'' if mv == (1, 1) else ' %d-%d' % mv})", end='')
        print('\n  same number', same)
elif __name__ == '__main__':
    OUT.mkdir(exist_ok=True)
    for work in [*WEB, *MACHINE, '151']:
        data = psalm151() if work == '151' else machine(work) if work in MACHINE else web(work)
        if work not in MACHINE: web_lines(work, data['chapters'])
        data = {'version': 1, 'source': 'machine' if work in MACHINE else 'web', **data}
        (OUT / f'{work}.json').write_text(json.dumps(data, ensure_ascii=False, separators=(',', ':')) + '\n', encoding='utf-8')
        print(work, data['source'], sum(len(c.get('verses') or c['pairs']) for c in data['chapters']), 'verses', 'linked' if 'pairs' in data['chapters'][0] else '', (OUT / f'{work}.json').stat().st_size // 1024, 'KB')
    digest = hashlib.sha256(b''.join(p.read_bytes() for p in sorted(OUT.glob('*.json')))).hexdigest()[:12]
    Path('src/io/englishLxxRevision.json').write_text(json.dumps(digest) + '\n')
