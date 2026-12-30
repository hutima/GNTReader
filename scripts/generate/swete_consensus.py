"""Accept only reviewed, uniquely anchored, concordant Swete spans.

Evidence is manually checked, not an assertion of independent ancestry.
Run on the current reader export. Already corrected spans are idempotent.
"""
from difflib import SequenceMatcher
from unicodedata import normalize


def key(word):
    return normalize('NFC', ' '.join(w[1] + '̓' + w[2:] if w.startswith('᾿') and len(w) > 1 else w for w in word.split()))


def propose(export, witness, evidence):
    pairs = {}
    for record in evidence:
        verse = record['verse']
        if export['work'] != record['work'] or verse in export['duplicates']:
            raise ValueError('Wrong book or ambiguous verse')
        source = export['base'][verse]
        original = source.split()
        target = witness[verse].split()
        a, b = [list(map(key, row)) for row in (original, target)]
        changes = []
        for span in record['checked']:
            words = list(map(key, span.split()))
            positions = [n for n in range(len(b)) if b[n:n+len(words)] == words]
            if len(positions) != 1:
                raise ValueError('Missing or ambiguous corroboration')
            start, = positions
            end = start + len(words)
            for op, i, j, k, l in SequenceMatcher(None, a, b, autojunk=False).get_opcodes():
                if op == 'equal' or k >= end or l <= start:
                    continue
                if op == 'delete' or not (start < k <= l < end):
                    raise ValueError('Unanchored change')
                if not i or j == len(a) or a[i-1] != b[k-1] or a[j] != b[l]:
                    raise ValueError('Disputed context')
                if j-i > 1 or l-k != 1 or verse in export['protectedVerses']:
                    raise ValueError('Requires print review')
                changes.append((i, j, k, l))
        current = source
        tokens = original[:]
        for i, j, k, l in sorted(set(changes), reverse=True):
            before = ' '.join(tokens[i-1:j+1])
            after = ' '.join(tokens[i-1:i] + target[k:l] + tokens[j:j+1])
            if current.count(before) != 1:
                raise ValueError('Stale or ambiguous context')
            current = current.replace(before, after, 1)
            tokens[i:j] = target[k:l]
            if current.split() != tokens:
                raise ValueError('Unexpected edit')
            pairs.setdefault(verse, []).append([before, after])
        for span in record['checked']:
            if key(span) not in key(current):
                raise ValueError('Incomplete corroboration')
    return pairs
