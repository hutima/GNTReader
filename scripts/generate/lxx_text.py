#!/usr/bin/env python3
"""Read and change the LXX verse text in public/lxx/*.xml. The XML holds the final text; nothing corrects it at runtime.

python3 -B scripts/generate/lxx_text.py show WORK VERSE...
python3 -B scripts/generate/lxx_text.py set WORK VERSE BEFORE AFTER     BEFORE must occur exactly once in the verse.
python3 -B scripts/generate/lxx_text.py insert WORK AFTER_VERSE LABEL TEXT   add a missing verse behind AFTER_VERSE.

Verse text is what the reader shows: <note> dropped, whitespace joined. An edit keeps the notes, page breaks and line breaks
inside the verse. `set` and `insert` record the change in lxx-scan-corrections.json. They do not touch the fingerprints:
regenerate the work afterwards (`npm run generate:lxx -- WORK`, then extract and compile, or `wave.py resume`)."""
from __future__ import annotations
import difflib, json, re, sys
from pathlib import Path
from xml.parsers import expat

ROOT = Path(__file__).resolve().parents[2]
RECORD = Path('scripts/generate/lxx-scan-corrections.json')
WS = set('\t\n\v\f\r \u00a0\u1680\u2028\u2029\u202f\u205f\u3000\ufeff') | {chr(c) for c in range(0x2000, 0x200b)}  # JavaScript \s


def fingerprint(text: str) -> str:
    """lxxVerseFingerprint in src/io/lxxMorphology.ts."""
    h = 2166136261
    for b in text.encode():
        h = ((h ^ b) * 16777619) & 0xffffffff
    return format(h, 'x')


def xml_path(work: str, root: Path = ROOT) -> Path:
    """Work 022, the Sinaiticus text of Tobit, has no First1KGreek number in its file name."""
    found = sorted((root / 'public/lxx').glob(f'tlg0527.{"tobit-s" if work == "022" else "tlg" + work}.*.xml'))
    if len(found) != 1:
        raise ValueError(f'No single XML file for {work}: {found}')
    return found[0]


class Node:
    __slots__ = ('name', 'attrs', 'start', 'open_end', 'end', 'kids', 'parent')

    def __init__(self, name, attrs, start, parent):
        self.name, self.attrs, self.start, self.parent = name, attrs, start, parent
        self.kids, self.open_end, self.end = [], None, None


def _tree(raw: bytes) -> Node:
    p = expat.ParserCreate()
    top = Node('', {}, 0, None)
    cur = [top]

    def start(name, attrs):
        n = Node(name, attrs, p.CurrentByteIndex, cur[0])
        n.open_end = raw.index(b'>', n.start) + 1
        cur[0].kids.append(n)
        cur[0] = n

    def end(_):
        n = cur[0]
        i = p.CurrentByteIndex
        n.end = raw.index(b'>', i) + 1 if raw[i:i + 2] == b'</' else n.open_end
        cur[0] = n.parent

    def data(text):
        cur[0].kids.append((p.CurrentByteIndex, text))

    p.StartElementHandler, p.EndElementHandler, p.CharacterDataHandler = start, end, data
    p.Parse(raw, True)
    return top


def _walk(n: Node):
    for k in n.kids:
        if isinstance(k, Node):
            yield k
            yield from _walk(k)


def _chars(raw: bytes, n: Node):
    """(char, byte start, byte end) of the reading text, notes left out."""
    for k in n.kids:
        if isinstance(k, Node):
            if k.name != 'note':
                yield from _chars(raw, k)
            continue
        at, text = k
        for ch in text:
            size = raw.index(b';', at) + 1 - at if raw[at:at + 1] == b'&' else len(ch.encode())
            yield ch, at, at + size
            at += size


class Verse:
    def __init__(self, raw: bytes, node: Node, chapter: str, label: str):
        self.node, self.chapter, self.label = node, chapter, label
        self.key = f'{chapter}:{label}' if chapter else label
        self.text, self.spans = '', []   # spans[i] = the byte ranges behind text[i]; a space may cover several
        for ch, a, b in _chars(raw, node):
            if ch in WS:
                if self.text and self.text[-1] == ' ':
                    self.spans[-1].append((a, b))
                elif self.text:
                    self.text += ' '
                    self.spans.append([(a, b)])
            else:
                self.text += ch
                self.spans.append([(a, b)])
        if self.text.endswith(' '):
            self.text = self.text[:-1]
            self.spans.pop()


def verses(raw: bytes) -> list[Verse]:
    """Verses in the order sweteDocumentToChapters (src/io/lxx.ts) reads them."""
    divs = [n for n in _walk(_tree(raw)) if n.name == 'div']
    kids = lambda n: [k for k in n.kids if isinstance(k, Node)]
    chapters = [d for d in divs if d.attrs.get('subtype') == 'chapter']
    if not chapters:
        chapters = [d for d in divs if any(k.attrs.get('subtype') == 'verse' for k in kids(d))][:1]
        chapters[0].attrs['n'] = ''
    out = []
    for c in chapters:
        label = c.attrs.get('n', '')
        own = [Verse(raw, k, label, k.attrs.get('n', '')) for k in kids(c)
               if k.name != 'lg' and k.attrs.get('subtype') == 'verse' and k.attrs.get('n') != 'head']
        if not own:   # verseless poetry (Odes 14): every filled line is a verse
            lines = [n for g in kids(c) if g.name == 'lg' for n in _walk(g) if n.name == 'l']
            for v in (Verse(raw, n, label, '') for n in lines):
                if v.text:
                    own.append(Verse(raw, v.node, label, str(len(own) + 1)))
        out += own
    return out


def _escape(text: str) -> bytes:
    return text.replace('&', '&amp;').replace('<', '&lt;').replace('>', '&gt;').encode()


def text_edits(raw: bytes, v: Verse, new: str) -> list[tuple[int, int, bytes]]:
    """Byte edits that make the verse read `new` and leave its markup alone."""
    if new != re.sub(r'\s+', ' ', new).strip():
        raise ValueError(f'{v.key}: text must have single spaces')
    if not v.text:
        p = next((n for n in _walk(v.node) if n.name == 'p' and n.open_end != n.end), v.node)
        return [(p.open_end, p.open_end, _escape(new))]
    out = []
    for tag, i1, i2, j1, j2 in difflib.SequenceMatcher(None, v.text, new, autojunk=False).get_opcodes():
        if tag == 'equal':
            continue
        put = _escape(new[j1:j2])
        spans = [s for i in range(i1, i2) for s in v.spans[i]]
        if spans:
            out.append((*spans[0], put))
            out += [(a, b, b'') for a, b in spans[1:]]
        else:   # stay on the word's side of a note or line break
            left = i1 > 0 and (i1 == len(v.text) or v.text[i1 - 1] != ' ')
            at = v.spans[i1 - 1][-1][1] if left else v.spans[i1][0][0]
            out.append((at, at, put))
    return out


def insert_edit(raw: bytes, after: Verse, label: str, text: str) -> tuple[int, int, bytes]:
    line = raw.rfind(b'\n', 0, after.node.start) + 1
    pad = raw[line:after.node.start]
    if pad.strip():
        pad = b''
    div = b'<div type="textpart" subtype="verse" n="' + label.encode() + b'"><p>' + _escape(text) + b'</p></div>'
    return after.node.end, after.node.end, b'\n' + pad + div


def apply_edits(raw: bytes, edits) -> bytes:
    out, last = [], len(raw)
    for a, b, put in sorted(edits, key=lambda e: (e[0], e[1]), reverse=True):
        if b > last:
            raise ValueError('Overlapping edits')
        out += [raw[b:last], put]
        last = a
    out.append(raw[:last])
    return b''.join(reversed(out))


def write_texts(work: str, texts: dict[str, str], root: Path = ROOT) -> None:
    """Set whole verses by key, and check the result before saving."""
    path = xml_path(work, root)
    raw = path.read_bytes()
    old = verses(raw)
    keys = [v.key for v in old]
    for k in texts:
        if keys.count(k) != 1:
            raise ValueError(f'{work} {k}: {keys.count(k)} verses with this number')
    new = apply_edits(raw, [e for v in old if v.key in texts and texts[v.key] != v.text for e in text_edits(raw, v, texts[v.key])])
    if [(v.key, v.text) for v in verses(new)] != [(v.key, texts.get(v.key, v.text)) for v in old]:
        raise ValueError(f'{work}: the edited XML does not read back as intended')
    path.write_bytes(new)


def record(root: Path = ROOT) -> dict:
    return json.loads((root / RECORD).read_text())


def save_record(data: dict, root: Path = ROOT) -> None:
    """One verse per line, so a change shows as one line in a diff."""
    j = lambda x: json.dumps(x, ensure_ascii=False)
    works = []
    for w, e in data['works'].items():
        rows = [f'      {j(k)}: {j(x)}' for k, x in e['corrections'].items()]
        extra = ''.join(f'      {j(k)}: {j(e[k])},\n' for k in e if k != 'corrections').replace('      ', '    ')
        works.append(f'  {j(w)}: {{\n{extra}    "corrections": {{\n' + ',\n'.join(rows) + '\n    }\n  }')
    head = ''.join(f'{j(k)}: {j(x)},\n' for k, x in data.items() if k != 'works')
    (root / RECORD).write_text('{\n' + head + '"works": {\n' + ',\n'.join(works) + '\n}\n}\n')


def add_pairs(work: str, pairs: dict[str, list[list[str]]], root: Path = ROOT) -> None:
    data = record(root)
    rows = data['works'].setdefault(work, {'corrections': {}})['corrections']
    for k, ps in pairs.items():
        rows.setdefault(k, []).extend(ps)
    save_record(data, root)


def replace_once(work: str, key: str, before: str, after: str, root: Path = ROOT) -> None:
    text = {v.key: v.text for v in verses(xml_path(work, root).read_bytes())}[key]
    if text.count(before) != 1:
        raise ValueError(f'{work} {key}: BEFORE occurs {text.count(before)} times')
    write_texts(work, {key: text.replace(before, after)}, root)
    add_pairs(work, {key: [[before, after]]}, root)


def insert_verse(work: str, after: str, label: str, text: str, root: Path = ROOT) -> None:
    path = xml_path(work, root)
    raw = path.read_bytes()
    old = verses(raw)
    at = [i for i, v in enumerate(old) if v.key == after]
    if len(at) != 1:
        raise ValueError(f'{work} {after}: {len(at)} verses with this number')
    anchor = old[at[0]]
    key = f'{anchor.chapter}:{label}' if anchor.chapter else label
    if key in {v.key for v in old}:
        raise ValueError(f'{work} {key} already exists')
    new = apply_edits(raw, [insert_edit(raw, anchor, label, text)])
    want = [(v.key, v.text) for v in old]
    want.insert(at[0] + 1, (key, text))
    if [(v.key, v.text) for v in verses(new)] != want:
        raise ValueError(f'{work}: the edited XML does not read back as intended')
    path.write_bytes(new)
    data = record(root)
    data['works'].setdefault(work, {'corrections': {}}).setdefault('restored', []).append([after, label, text])
    save_record(data, root)


if __name__ == '__main__':
    cmd, work, *rest = sys.argv[1:] or ['help', '']
    if cmd == 'show':
        for v in verses(xml_path(work).read_bytes()):
            if v.key in rest:
                print(v.key, v.text)
    elif cmd == 'set' and len(rest) == 3:
        replace_once(work, *rest)
    elif cmd == 'insert' and len(rest) == 3:
        insert_verse(work, *rest)
    else:
        sys.exit(__doc__)
