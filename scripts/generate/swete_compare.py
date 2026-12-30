"""Deterministic diplomatic-text comparison. Differences are proposals for review."""
import difflib
import unicodedata as ud


def _tokens(s):
    # Keep whitespace and punctuation as independent tokens; combining marks
    # stay attached to their word, including decomposed Greek.
    out = []
    for c in s:
        category = ud.category(c)
        kind = 'word' if category[0] in 'LMN' else 'space' if c.isspace() else 'punct'
        if out and kind in ('word', 'space') and out[-1][0] == kind:
            out[-1][1] += c
        else:
            out.append([kind, c])
    return [v for _, v in out]


def _plain(s):
    return ''.join(c for c in ud.normalize('NFD', s.casefold())
                   if ud.category(c) != 'Mn')


def _kind(a, b, old, new):
    if not a:
        words = b.split()
        if words and any(words == old.split()[i:i + len(words)]
                         for i in range(len(old.split()) - len(words) + 1)):
            return 'duplication', 'low'
        return 'insertion', 'medium'
    if not b:
        return 'omission', 'medium'
    if ud.normalize('NFC', a) == ud.normalize('NFC', b):
        return 'typography', 'high'
    if _plain(a) == _plain(b):
        return 'accent_breathing', 'medium'
    if ''.join(_plain(a).split()) == ''.join(_plain(b).split()):
        return 'split' if len(b.split()) > len(a.split()) else 'join', 'medium'
    if not any(c.isalnum() for c in a + b):
        return 'typography', 'high'
    if '\ufffd' in a + b or any(ud.category(c) == 'Co' for c in a + b):
        return 'damaged', 'low'
    return 'substitution', 'low'


def _verse_key(v):
    try:
        return (0, tuple(int(x) for x in v.split(':')))
    except ValueError:
        return (1, v)


def compare(work, base, witness):
    """Return ordered proposals. Missing witness verses are informational only."""
    result = []
    for verse in sorted(base.keys() | witness.keys(), key=_verse_key):
        old, new = base.get(verse, ''), witness.get(verse, '')
        if old == new and (verse in base) == (verse in witness):
            continue
        if verse not in witness or verse not in base:
            result.append(dict(verse=verse, kind='missing_verse' if verse not in witness else 'added_verse',
                               before=old, after=new, confidence='low',
                               applicable=False))
            continue
        x, y = _tokens(old), _tokens(new)
        # Token alignment avoids splitting combining sequences. Strip equal
        # character prefixes/suffixes inside changed blocks for minimal spans.
        edits = []
        for op, i, j, k, l in difflib.SequenceMatcher(None, x, y, autojunk=False).get_opcodes():
            if op == 'equal':
                continue
            a, b = ''.join(x[i:j]), ''.join(y[k:l])
            start = sum(map(len, x[:i]))
            while a and b and a[0] == b[0]:
                start += 1
                a, b = a[1:], b[1:]
            while a and b and a[-1] == b[-1]:
                a, b = a[:-1], b[:-1]
            edits.append((start, a, b))
        current = old
        delta = 0
        for start, a, b in edits:
            pos = start + delta
            assert current[pos:pos + len(a)] == a
            # Full exact preimage prevents ambiguous repeated-context matches.
            following = current[:pos] + b + current[pos + len(a):]
            kind, confidence = _kind(a, b, old, new)
            # Inspect the full local transition for boundary-only changes.
            if current.split() != following.split() and ''.join(current.split()) == ''.join(following.split()):
                kind = 'split' if len(following.split()) > len(current.split()) else 'join'
                confidence = 'medium'
            elif ''.join(current.split()) == ''.join(following.split()) and current != following:
                kind, confidence = 'typography', 'high'
            elif kind == 'omission':
                words = a.split()
                left, right = current[:pos].split(), current[pos + len(a):].split()
                if words and (left[-len(words):] == words or right[:len(words)] == words):
                    kind, confidence = 'duplication', 'low'
            elif kind == 'insertion':
                words = b.split()
                left, right = current[:pos].split(), current[pos:].split()
                if words and (left[-len(words):] == words or right[:len(words)] == words):
                    kind, confidence = 'duplication', 'low'
            if ud.normalize('NFC', current) == ud.normalize('NFC', following):
                kind, confidence = 'typography', 'high'
            elif _plain(current) == _plain(following):
                kind, confidence = 'accent_breathing', 'medium'
            elif kind not in ('split', 'join') and a + b and all(ud.category(c)[0] in 'PSZ' or c.isspace() for c in a + b):
                kind, confidence = 'typography', 'high'
            if any(c == '\ufffd' or ud.category(c) == 'Co' for c in a + b):
                kind, confidence = 'damaged', 'low'
            result.append(dict(verse=verse, kind=kind, before=a, after=b,
                               confidence=confidence, offset=pos,
                               context=current, applicable=True))
            current = current[:pos] + b + current[pos + len(a):]
            delta += len(b) - len(a)
        assert current == new
    return result


def apply_candidates(base, candidates, verified=()):
    """Apply explicitly selected proposals in order to a copy.

    verified contains (verse, offset, before, after) repairs already applied.
    Stale or conflicting candidates raise ValueError; informational entries
    are never applied. Callers decide which proposals have print approval.
    """
    out = dict(base)
    protected = {}
    for verse, pos, before, after in verified:
        if verse not in out or pos < 0 or pos > len(out[verse]) or out[verse][pos:pos + len(after)] != after:
            raise ValueError('verified repair does not match current text')
        protected.setdefault(verse, []).append((pos, pos + len(after)))
    for item in candidates:
        if not item.get('applicable', False):
            continue
        verse, pos = item['verse'], item['offset']
        a, b = item['before'], item['after']
        if verse not in out or out[verse] != item['context'] or pos < 0 or out[verse][pos:pos + len(a)] != a:
            raise ValueError('stale candidate context')
        end = pos + len(a)
        spans = protected.get(verse, [])
        if any((pos < e and end > s) or (pos == end and s <= pos <= e)
               or (s == e and pos <= s <= end) for s, e in spans):
            raise ValueError('candidate overlaps verified repair')
        shift = len(b) - len(a)
        protected[verse] = [(s + shift, e + shift) if s >= end else (s, e)
                            for s, e in spans]
        out[verse] = out[verse][:pos] + b + out[verse][end:]
    return out
