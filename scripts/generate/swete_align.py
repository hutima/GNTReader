"""Conservative, order-preserving alignment of diplomatic verse dictionaries."""
from collections import Counter, defaultdict
from difflib import SequenceMatcher
import unicodedata


def _words(text):
    text = unicodedata.normalize("NFD", text.casefold())
    text = "".join(c for c in text if unicodedata.category(c) != "Mn")
    words = []
    word = ""
    for c in text:
        if c.isalpha():
            word += c
        elif word:
            words.append(word)
            word = ""
    if word:
        words.append(word)
    return tuple(words)


def align(base, witness):
    """Return accepted reader text and source labels, in reader order.

    Input iteration order must be textual order. Uncertain verses are omitted.
    """
    left = [(k, _words(v)) for k, v in base.items()]
    right = [(k, _words(v)) for k, v in witness.items()]
    lc = Counter(t for _, t in left)
    rc = Counter(t for _, t in right)
    index = defaultdict(set)
    exact = {}
    for j, (_, words) in enumerate(right):
        exact[words] = j
        for word in set(words):
            index[word].add(j)
    # A verse can be split across two adjacent entries in either source.
    # Withhold both halves even if one half looks like a strong fuzzy match.
    blocked_left, blocked_right = set(), set()
    left_exact = defaultdict(list)
    right_exact = defaultdict(list)
    for i, (_, words) in enumerate(left):
        left_exact[words].append(i)
    for j, (_, words) in enumerate(right):
        right_exact[words].append(j)
    for j in range(len(right) - 1):
        a, b = right[j][1], right[j + 1][1]
        if len(a) >= 2 and len(b) >= 2:
            for i in left_exact.get(a + b, ()):
                blocked_left.add(i)
                blocked_right.update((j, j + 1))
    for i in range(len(left) - 1):
        a, b = left[i][1], left[i + 1][1]
        if len(a) >= 2 and len(b) >= 2:
            for j in right_exact.get(a + b, ()):
                blocked_right.add(j)
                blocked_left.update((i, i + 1))
    proposals = []
    for i, (_, words) in enumerate(left):
        if i in blocked_left or not words or lc[words] != 1:
            continue
        if rc[words]:
            if rc[words] == 1 and exact[words] not in blocked_right:
                proposals.append((i, exact[words]))
            continue
        # Fuzzy matches need substantial agreement in both directions.
        if len(words) < 5:
            continue
        candidates = set()
        for word in set(words):
            hits = index.get(word, ())
            if len(hits) <= 40:
                candidates.update(hits)
        scores = []
        for j in candidates:
            if j in blocked_right:
                continue
            other = right[j][1]
            if rc[other] != 1 or min(len(words), len(other)) < 5:
                continue
            if min(len(words), len(other)) / max(len(words), len(other)) < .8:
                continue
            matcher = SequenceMatcher(None, words, other, autojunk=False)
            score = matcher.ratio()
            if score >= .72:
                scores.append((score, j))
        scores.sort(reverse=True)
        if scores and scores[0][0] >= .86 and (
                len(scores) == 1 or scores[0][0] - scores[1][0] >= .12):
            proposals.append((i, scores[0][1]))
    # Reject all collisions and crossings, including both sides of a conflict.
    counts = Counter(j for _, j in proposals)
    proposals = [(i, j) for i, j in proposals if counts[j] == 1]
    suffix = [len(right)] * (len(proposals) + 1)
    for p in range(len(proposals) - 1, -1, -1):
        suffix[p] = min(suffix[p + 1], proposals[p][1])
    aligned, mapping = {}, {}
    high = -1
    for p, (i, j) in enumerate(proposals):
        if high < j < suffix[p + 1]:
            key, source = left[i][0], right[j][0]
            aligned[key] = witness[source]
            mapping[key] = source
        high = max(high, j)
    return aligned, mapping
