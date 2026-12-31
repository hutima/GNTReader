"""Lines and paragraphs for the Greek reading text -> src/ui/greek-layout.json

Lines (LXX): the <l> elements of Swete's text, as printed. Two things of the printed page are undone: a psalm title is
set apart as one block (a table below), and a rest of one or two words, or a leaning pronoun,
is the turned-over end of its line.
Where he prints prose but the World English Bible sets poetry (the Prophets), and in Baruch 3:9-5:9, the lines are cut by rule.
Second witness, for the same prose: the Berean Standard Bible's poetry (src/ui/ot-poetry.json, public domain), in the books of
BSB_POETRY only. Its verses carry Hebrew numbers and are turned into English ones before they are matched. Haggai and
Ecclesiastes are left out on purpose.
Paragraphs: the World English Bible Updated (public domain), at the start of a verse only. An LXX verse
is matched with the English verse of the same meaning (glosses of its words, and its neighbours), because the numbers differ.

    python3 scripts/generate/lxx_layout.py          needs .generate-cache/{webu,lxx-syntax}
"""
import collections, glob, json, math, re, sys
import xml.etree.ElementTree as ET
from multiprocessing import Pool
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
import english_lxx as L

BOOKS = dict(zip('001 002 003 004 005 006 008 010 011 012 013 014 015 016'.split(), 'GEN EXO LEV NUM DEU JOS JDG RUT 1SA 2SA 1KI 2KI 1CH 2CH'.split())) | {'018': 'EZR NEH', '030': 'ECC', '048': 'ISA', '049': 'JER', '053': 'EZK'}
BOOKS |= dict(zip('036 037 038 039 040 041 042 043 044 045 046 047'.split(), 'HOS AMO MIC JOL OBA JON NAM HAB ZEP HAG ZEC MAL'.split()))
BOOKS |= {w: b[0][0] for w, b in L.WEB.items()} | {'022': 'TOB', '054': 'DAG', '056': 'DAG', '058': 'DAG'}
NT = 'MAT MRK LUK JHN ACT ROM 1CO 2CO GAL EPH PHP COL 1TH 2TH 1TI 2TI TIT PHM HEB JAS 1PE 2PE 1JN 2JN 3JN JUD REV'.split()
LEANING = set('μου σου μοι σοι με σε αὐτοῦ αὐτῆς αὐτῶν ἡμῶν ὑμῶν ἐστιν εἰσιν'.split())
# Psalm titles that Swete counts as verses (read one by one; a title printed above verse 1 is already a heading).
# Whole verses: psalm -> how many of its first verses are title.
TITLE_VERSES = dict.fromkeys((3, 4, 5, 6, 7, 8, 9, 11, 12, 17, 18, 19, 20, 21, 29, 30, 33, 35, 37, 38, 39, 40, 41, 43, 44, 45, 46,
                              47, 48, 52, 54, 55, 56, 57, 58, 60, 61, 62, 63, 64, 66, 67, 68, 69, 74, 75, 76, 79, 80, 82, 83, 84,
                              87, 88, 91, 101, 107, 139, 141), 1) | dict.fromkeys((50, 51, 53, 59), 2)
# A title that shares its verse with the first line: verse -> words of title.
TITLE_WORDS = {'10:1': 6, '13:1': 6, '17:2': 2, '65:1': 6, '70:1': 8, '125:1': 3}


def title_of(key):
    """'t' when the whole verse is a psalm title, 't9' when its first line starts at word 9."""
    c, _, v = key.partition(':')
    if key in TITLE_WORDS: return f't{TITLE_WORDS[key] + 1}'
    return 't' if v.isdigit() and int(v) <= TITLE_VERSES.get(int(c), 0) else ''


def lines(work, texts=None):
    """{verse key: [chunk index of every line start]}"""
    file = (glob.glob(f'public/lxx/*tlg{work}.*.xml') or ['public/lxx/tlg0527.tobit-s.openlxx-grc1.xml'])[0]; out = {}
    tag = lambda e: e.tag.rpartition('}')[2] if isinstance(e.tag, str) else ''
    def flat(e):
        """The words of an element without its notes; \x01 stands before every line."""
        inner = '' if tag(e) in ('note', '') else ('\x01' if tag(e) == 'l' else '') + (e.text or '') + ''.join(flat(x) for x in e)
        return inner + (e.tail or '')
    root = ET.parse(file).getroot(); divs = lambda e, kind: [d for d in e.iter() if tag(d) == 'div' and d.get('subtype') == kind]
    for ch in divs(root, 'chapter') or [root]:
        c = ch.get('n') if ch is not root else ''
        for verse in divs(ch, 'verse'):
            v = verse.get('n'); verse.tail = None; text = re.sub(r'\s+', ' ', flat(verse)).strip()
            if v == 'head' or '\x01' not in text: continue
            words, starts, n = [], [], 0
            for w in text.split(' '):
                if '\x01' in w: starts.append(len(words) + 1); w = w.replace('\x01', '')
                if w: words.append(w)
            # a pronoun that leans on the last word of the line before: τῆς ζωῆς / μου καὶ τὸ κατοικεῖν
            starts = [s + 1 if 1 < s < len(words) and words[s - 1].strip(',.;·:') in LEANING and words[s - 2][-1] not in ',.;·:' else s for s in starts]
            starts = [s for s in dict.fromkeys(starts) if s <= len(words)]
            title = title_of(f'{c}:{v}') if work == '027' else ''
            first = int(title[1:] or 0) if title else 1
            if title: starts = [] if title == 't' else [first] + [s for s in starts if s > first]
            keep = []
            for i, s in enumerate(starts):
                end = starts[i + 1] - 1 if i + 1 < len(starts) else len(words); before = words[s - 2] if s > 1 else ''
                open_line = s > first and before[-1] not in ',.;·:'
                turned = keep and open_line and (end - s < 2 or s - keep[-1] < 3)
                if not turned: keep.append(s)
            out[f'{c}:{v}' if c else v] = keep
            if texts is not None: texts[f'{c}:{v}' if c else v] = ' '.join(words)
    return out


def web_paragraphs(code):
    """{(chapter, verse)} that open a paragraph or a stanza."""
    src = open(glob.glob(f'.generate-cache/webu/usfm/*-{code}engwebu.usfm')[0], encoding='utf-8').read(); out, c, open_p = set(), 0, False
    for m in re.finditer(r'\\(c|v|p|pi1|m|q1|q2|b)\b ?(\d+)?', src):
        if m[1] == 'c': c = int(m[2])
        elif m[1] == 'v':
            if open_p: out.add((c, int(m[2])))
            open_p = False
        else: open_p = m[1] in ('p', 'pi1', 'm', 'b') or open_p and m[1][0] == 'q'
    return out


def web_poetry(code):
    """{(chapter, verse)} that the World English Bible sets as poetry."""
    src = open(glob.glob(f'.generate-cache/webu/usfm/*-{code}engwebu.usfm')[0], encoding='utf-8').read(); out, c, q = set(), 0, False
    for m in re.finditer(r'\\(c|v|p|pi1|m|q\d?)\b ?(\d+)?', src):
        if m[1] == 'c': c, q = int(m[2]), False
        elif m[1] == 'v':
            if q: out.add((c, int(m[2])))
        else: q = m[1][0] == 'q'
    return out


BSB_POETRY = 'GEN JDG 1KI 2KI 2CH ISA JER EZK AMO OBA NAM HAB ZEP'.split()


def english_verses(code, c, v):
    """The English verses that hold a Hebrew one, for the places where these books number differently."""
    if code == 'ISA':
        if (c, v) == (8, 23): return [(9, 1)]
        if (c, v) == (63, 19): return [(63, 19), (64, 1)]
        return [(c, v + 1 if c in (9, 64) else v)]
    if code == 'JER' and (c, v) >= (8, 23) and c < 10: return [(9, 1 if c == 8 else v + 1)]
    if code == 'EZK' and c == 21: return [(20, v + 44) if v <= 5 else (21, v - 5)]
    if code == 'NAM' and c == 2: return [(1, 15) if v == 1 else (2, v - 1)]
    if code == '1KI' and c == 5: return [(4, v + 20) if v <= 14 else (5, v - 14)]
    if code == 'GEN' and c == 32: return [(31, 55) if v == 1 else (32, v - 1)]
    if code == '2CH' and (c, v) in ((1, 18), (13, 23)): return [(c + 1, 1)]
    if code == '2CH' and c in (2, 14): return [(c, v + 1)]
    return [(c, v)]


def bsb_poetry():
    """{book: {(chapter, verse)}} with a line of poetry in the Berean Standard Bible."""
    out = collections.defaultdict(set)
    for ref, indent in json.load(open('src/ui/ot-poetry.json', encoding='utf-8')).items():
        code, c, v = re.match(r'(\w+) (\d+):(\d+)!', ref).groups()
        if indent and code in BSB_POETRY: out[code].update(english_verses(code, int(c), int(v)))
    return out


def psalm_greek(c, v):
    """The Greek psalm and verse of an English one, before title verses are counted."""
    if c == 10: return 9, v + 21
    if c == 115: return 113, v + 8
    if c == 116: return (114, v) if v <= 9 else (115, v - 9)
    if c == 147: return (146, v) if v <= 11 else (147, v - 11)
    if c == 114: return 113, v
    return (c - 1 if 10 < c < 147 else c), v


# Read in the Greek and dropped: the sentence or thought runs on over the gap.
NO_GAP = {'15:6', '36:20', '67:9', '88:4', '106:9', '143:12'}


def stanza_gaps(texts):
    """{verse key: source} of the psalm verses that follow a stanza gap: after a διάψαλμα, or where the World English Bible
    leaves one. None before the first line of a psalm, and none inside a sentence."""
    src = open(glob.glob('.generate-cache/webu/usfm/*-PSAengwebu.usfm')[0], encoding='utf-8').read(); marks, c, b = set(), 0, False
    for m in re.finditer(r'\\(c|v|b|d)\b ?(\d+)?', src):
        if m[1] == 'c': c, b = int(m[2]), False
        elif m[1] == 'v':
            if b:
                g, v = psalm_greek(c, int(m[2]))
                marks.add(f'{g}:{v + (0 if c == 10 else TITLE_VERSES.get(g, 0))}')
            b = False
        else: b = m[1] == 'b'
    out, previous = {}, None
    for key, text in texts.items():
        c = key.partition(':')[0]
        if previous and previous[0] == c and key not in NO_GAP and title_of(key) != 't' and title_of(previous[1]) == '':
            after_selah = previous[2].rstrip(' .;·§¶').endswith('διάψαλμα')
            if (after_selah or key in marks) and (after_selah or re.search(r'[.;·]\W*$', previous[2])):
                out[key] = 'selah' if after_selah else 'web'
        previous = c, key, text
    return out


def cut(words):
    """Line starts by punctuation, at least four words to a line. Against Swete's own lines 92-95% of these breaks are right in
    Sirach, Wisdom and Proverbs (83% in Psalms), and 70-82% of his are found."""
    idx, starts, last = sorted(words), [1], 0; stop = lambda i: re.search(r'[,.;·:]', words[idx[i]].get('after') or '')
    for i in range(1, len(idx)):
        if stop(i - 1) and not stop(i) and i - last >= 4 and len(idx) - i >= 4: starts.append(idx[i]); last = i
    return starts


def paragraphs(job):
    work, breaks, poetry, bsb = job; codes = BOOKS[work].split(); G0 = L.swete(work); gl = json.load(open('src/io/lxx-glosses/corpus.json', encoding='utf-8'))
    key = lambda w: (gl.get(f"{ {'participle': 'verb', 'infinitive': 'verb'}.get(w['pos'], w['pos'])}|{L.U.normalize('NFC', (w['lemma'] or '').lower()).replace('ς', 'σ')}") or L.latin(w))
    G = [(k, L.stems(' '.join(key(w) for w in ws.values()))) for k, ws in G0.items()]
    E = [((code, *k), L.stems(t)) for code in codes for k, (t, _) in L.usfm(code).items()]
    df = collections.Counter(s for _, ss in G + E for s in ss); N = len(G) + len(E); idf = {s: math.log(1 + N / n) for s, n in df.items()}
    norm = lambda ss: math.sqrt(sum(idf[s] for s in ss) or 1); ng, ne = [norm(s) for _, s in G], [norm(s) for _, s in E]
    where = collections.defaultdict(list)
    for i, (_, ss) in enumerate(E):
        for s in ss: where[s].append(i)
    S = []
    for j, (_, ss) in enumerate(G):
        row = collections.Counter()
        for s in ss:
            for i in where[s]: row[i] += idf[s]
        S.append({i: x / ng[j] / ne[i] for i, x in row.items()})
    at = lambda i, j: S[j].get(i, 0) if 0 <= j < len(G) else 0
    out, verse_lines, found, same = [], {}, {}, 0
    for j, (k, _) in enumerate(G):
        cand = {i + d for d in (-1, 0, 1) for i in S[j]} & set(range(len(E)))
        if not cand: continue
        score = lambda i: at(i, j) + .5 * at(i - 1, j - 1) + .5 * at(i + 1, j + 1) + .25 * at(i - 2, j - 2) + .25 * at(i + 2, j + 2)
        i = max(cand, key=score); code, c, v = E[i][0]; same += f'{c}:{v}' == ':'.join(k)
        if at(i, j) > .12 and (c, int(re.match(r'\d+', v)[0])) in breaks[code] and re.fullmatch(r'\d+', v): out.append(':'.join(k).lstrip(':'))
        n = int(re.match(r'\d+', v)[0])
        poem = work == '050' and (3, 9) <= (int(k[0]), int(re.match(r'\d+', k[1])[0])) <= (5, 9)   # Baruch: set as prose in both
        if poem or at(i, j) > .12 and (c, n) in poetry[code]: verse_lines[':'.join(k).lstrip(':')] = cut(G0[k])
        if at(i, j) > .12: found[j] = i
    keys = [':'.join(k).lstrip(':') for k, _ in G]   # one or two verses inside a poem that found no English go with it
    def fill(found, skip=()):
        for gap in (1, 2):
            for j in range(1, len(keys) - gap):
                if keys[j - 1] in found and keys[j + gap] in found:
                    for x in range(j, j + gap):
                        if keys[x] not in skip: found.setdefault(keys[x], cut(G0[G[x][0]]))
    fill(verse_lines)
    # The second witness needs a match in step with its neighbours', or a strong one: a lone likeness far off is a wrong verse.
    in_step = lambda j, i: at(i, j) > .25 or sum(abs(found.get(j + d, -99) - i - d) <= 3 for d in range(-4, 5) if d) >= 2
    second = {keys[j] for j, i in found.items() if int(re.match(r'\d+', E[i][0][2])[0]) in {v for c, v in bsb.get(E[i][0][0], ()) if c == E[i][0][1]} and in_step(j, i)}
    both = dict(verse_lines) | {keys[j]: cut(G0[k]) for j, (k, _) in enumerate(G) if keys[j] in second}
    matched = {keys[j] for j, i in found.items() if in_step(j, i)}
    fill(both, matched)   # beside the second witness, a verse whose English is found and is prose stays prose
    verse_lines = both | verse_lines
    return work, (out, verse_lines), same / len(G)


if __name__ == '__main__':
    breaks = {c: web_paragraphs(c) for c in {c for v in BOOKS.values() for c in v.split()} | set(NT)}
    poetry = {c: web_poetry(c) for v in BOOKS.values() for c in v.split()}
    bsb = bsb_poetry()
    works = sorted(p.stem for p in Path('public/lxx-morph').glob('*.json')); L_ = {w: lines(w) for w in works}
    with Pool(6) as pool: P = {w: (ps, same) for w, ps, same in pool.imap_unordered(paragraphs, [(w, breaks, poetry, bsb) for w in works if w in BOOKS])}
    lxx = {}; texts = {}; lines('027', texts); gaps = stanza_gaps(texts)
    for w in works:
        d = {k: ' '.join(map(str, v)) for k, v in L_[w].items() if v}
        opens, verse_lines = P.get(w, (([], {}), 0))[0]
        for k, v in verse_lines.items(): d.setdefault(k, ' '.join(map(str, v)))
        for k in opens: d[k] = f'p {d[k]}' if k in d else 'p'
        if w == '027':
            for key in texts:
                flags = ' '.join(filter(None, ('g' if key in gaps else '', title_of(key), d.get(key, ''))))
                if flags: d[key] = flags
            d = {k: d[k] for k in sorted(d, key=lambda k: [int(re.match(r'\d+', x)[0]) for x in k.split(':')])}
            print('psalm gaps', collections.Counter(gaps.values()))
        if d: lxx[w] = d
        print(w, 'verses with lines', len(L_[w]), 'by rule', len(set(verse_lines) - set(L_[w])), 'paragraphs', len(opens))
    nt = {c: ' '.join(f'{a}:{b}' for a, b in sorted(breaks[c])) for c in NT}; print('NT paragraphs', sum(len(breaks[c]) for c in NT))
    Path('src/ui/greek-layout.json').write_text(json.dumps({'lxx': lxx, 'nt': nt}, ensure_ascii=False, separators=(',', ':')) + '\n', encoding='utf-8')
