"""Plan sequential, exact reader-text edits using aligned Jasinski and Wong witnesses.

Jasinski supplies replacement wording (CC BY-SA 4.0). Wong is a comparison
witness only. No files are modified. Review records contain verse and reason.
"""
from difflib import SequenceMatcher
import re
import unicodedata as ud


def key(word):
    # Witnesses differ in their printing of elision marks.
    return ud.normalize("NFC", word.translate(str.maketrans({"’": "'", "ʼ": "'", "᾿": "'"}))).rstrip("'")


def words(text):
    """Word spans excluding surrounding punctuation, retaining elision marks."""
    out = []
    i = 0
    while i < len(text):
        if ud.category(text[i])[0] not in "LMN":
            i += 1
            continue
        start = i
        while i < len(text) and ud.category(text[i])[0] in "LMN":
            i += 1
        if i < len(text) and text[i] in "'’ʼ᾿":
            i += 1
        out.append((start, i, text[start:i]))
    return out


def keys(text):
    return [key(w) for _, _, w in words(text)]


def positions(text, part):
    if not part:
        return []
    return [i for i in range(len(text)) if text.startswith(part, i)]


def whole_positions(text, part):
    spans = words(text)
    return [i for i in positions(text, part)
            if not any(a < i < b or a < i + len(part) < b for a, b, _ in spans)]


def ops(a, b):
    return SequenceMatcher(None, a, b, autojunk=False).get_opcodes()


def mapping(a, b):
    return {i + n: j + n for tag, i, k, j, _ in ops(a, b)
            if tag == "equal" for n in range(k - i)}


def pair_list(value):
    if isinstance(value, list) and len(value) == 2 and all(isinstance(x, str) for x in value):
        return [value]
    if isinstance(value, list) and all(isinstance(p, list) and len(p) == 2
                                      and all(isinstance(x, str) for x in p) for p in value):
        return value
    raise ValueError("Invalid correction pairs")


def supported(text, start, end, witness):
    """Require edited words and adjacent context in the witness."""
    spans = words(text)
    touched = [i for i, (a, b, _) in enumerate(spans) if a < end and b > start]
    if not touched or witness is None:
        return False
    a, b = keys(text), keys(witness)
    match = mapping(a, b)
    lo, hi = touched[0], touched[-1] + 1
    if any(i not in match for i in range(lo, hi)):
        return False
    if any(match[i] != match[lo] + i - lo for i in range(lo, hi)):
        return False
    neighbors = [i for i in (lo - 1, hi) if 0 <= i < len(a)]
    return (any(i in match and match[i] == match[lo] + i - lo for i in neighbors)
            if neighbors else a == b)


def anchored(text, start, end, replacement):
    """Expand a character edit to a unique exact word context."""
    spans = words(text)
    left = [a for a, _, _ in spans if a < start]
    right = [b for _, b, _ in spans if b > end]
    for radius in range(1, len(spans) + 2):
        lo = left[-radius] if len(left) >= radius else 0
        hi = right[radius - 1] if len(right) >= radius else len(text)
        before = text[lo:hi]
        if len(positions(text, before)) == 1:
            return [before, text[lo:start] + replacement + text[end:hi]]
    return None


def plan(export, jasinski, wong, prior):
    """Return (verse -> ordered [before, after] pairs, unresolved review rows).

    prior may be the corrections mapping or its enclosing review object.
    """
    if "corrections" in prior:
        prior_rejected = prior.get("rejected", [])
        prior = prior["corrections"]
    else:
        prior_rejected = []
    current = dict(export["base"])
    pairs, unresolved = {}, []
    duplicate = export.get("duplicates", {})
    protected = set(export.get("protectedVerses", []))
    protected_words = {}
    for verse in protected & current.keys():
        original = export.get("original", {}).get(verse)
        base = keys(current[verse])
        if original is None or original == current[verse]:   # corrected before, but not known where
            protected_words[verse] = set(range(len(base)))
        else:
            protected_words[verse] = {
                t for tag, _, _, i, k in ops(keys(original), base)
                if tag != "equal" for t in range(i, k)
            }

    def preserves_verified(verse, following):
        if verse not in protected_words:
            return True
        matched = mapping(keys(export["base"][verse]), keys(following))
        return protected_words[verse] <= matched.keys()

    def record(verse, reason, **details):
        unresolved.append(dict(verse=verse, reason=reason, **details))

    def apply(verse, pair):
        before, after = pair
        current[verse] = current[verse].replace(before, after, 1)
        pairs.setdefault(verse, []).append(pair)

    for item in prior_rejected:
        record(item.get("verse", "") if isinstance(item, dict) else "",
               "previously_rejected", detail=item)

    # Each prior edit is checked against the result of preceding accepted edits.
    for verse, value in prior.items():
        blocked = False
        for before, after in pair_list(value):
            if before == after:
                continue
            if verse not in current or verse in duplicate:
                record(verse, "missing_or_duplicate_verse", before=before, after=after)
                blocked = True
                continue
            text = current[verse]
            hits = whole_positions(text, before)
            if not hits and after and len(whole_positions(text, after)) == 1:
                continue
            if blocked or len(hits) != 1:
                record(verse, "blocked_or_ambiguous_prior", before=before, after=after)
                blocked = True
                continue
            pos = hits[0]
            following = text[:pos] + after + text[pos + len(before):]
            if not preserves_verified(verse, following):
                record(verse, "protected_verse", before=before, after=after)
                blocked = True
                continue
            if not all(supported(following, pos, pos + len(after), witness.get(verse))
                       for witness in (jasinski, wong)):
                record(verse, "unsupported_prior", before=before, after=after)
                blocked = True
                continue
            pair = ([before, after] if len(positions(text, before)) == 1
                    else anchored(text, pos, pos + len(before), after))
            if pair is None:
                record(verse, "ambiguous_prior_context", before=before, after=after)
                blocked = True
                continue
            apply(verse, pair)

    for verse in sorted(current, key=verse_order):
        text = current[verse]
        if verse in duplicate or verse not in jasinski or verse not in wong:
            record(verse, "missing_or_duplicate_witness")
            continue
        a, j, w = keys(text), keys(jasinski[verse]), keys(wong[verse])
        spans = words(text)
        jw = mapping(j, w)
        edits = []
        for tag, i, k, m, n in ops(a, j):
            if tag == "replace" and k - i == n - m and k - i > 1:
                edits.extend((tag, i + t, i + t + 1, m + t, m + t + 1)
                             for t in range(k - i))
            else:
                edits.append((tag, i, k, m, n))
        # Work right to left so earlier word offsets remain valid.
        for tag, i, k, m, n in reversed(edits):
            if tag == "equal":
                continue
            if verse in protected and verse not in export.get("original", {}):
                record(verse, "protected_verse", before=" ".join(a[i:k]), after=" ".join(j[m:n]))
                continue
            # Require agreement on the new words and the adjacent aligned
            # boundaries, including the boundaries of a possible deletion.
            if (any(t not in jw for t in range(m, n))
                    or any(jw[t] != jw[m] + t - m for t in range(m, n))
                    or (m > 0 and m - 1 not in jw)
                    or (n < len(j) and n not in jw)):
                record(verse, "witness_disagreement", before=" ".join(a[i:k]), after=" ".join(j[m:n]))
                continue
            if m == n and (m == 0 or n == len(j) or jw[n] != jw[m - 1] + 1):
                record(verse, "unconfirmed_deletion", before=" ".join(a[i:k]))
                continue
            # Require witness agreement across the whole local span.
            l, h = max(0, m - 1), min(len(j), n + 1)
            if any(t not in jw or jw[t] != jw[l] + t - l for t in range(l, h)):
                record(verse, "witness_context_disagreement", before=" ".join(a[i:k]), after=" ".join(j[m:n]))
                continue
            # Original offsets remain valid to the left of each edit.
            s = spans[i][0] if i < len(spans) else (spans[-1][1] if spans else 0)
            e = spans[k - 1][1] if k > i else s
            # Do not replace punctuation between words.
            old = current[verse][s:e]
            if k - i > 1 and not all(c.isspace() or ud.category(c)[0] in "LMN" or c in "'’ʼ᾿" for c in old):
                record(verse, "punctuated_span", before=old)
                continue
            js = words(jasinski[verse])
            new = (jasinski[verse][js[m][0]:js[n - 1][1]] if n > m else "")
            if k - i == n - m == 1 and old and new:
                marks = "'’ʼ᾿"
                if old[-1] in marks:
                    new = new.rstrip(marks) + old[-1]
            if n > m and len(words(new)) != n - m:
                record(verse, "invalid_span")
                continue
            # Insert/delete spaces only where necessary, leaving punctuation intact.
            if i == k and new:
                if i < len(spans):
                    new += " "
                else:
                    new = " " + new
            elif not new and k > i:
                if k < len(spans) and current[verse][e:e+1] == " ":
                    e += 1
                elif i > 0 and current[verse][s-1:s] == " ":
                    s -= 1
            pair = anchored(current[verse], s, e, new)
            if not pair or pair[0] == pair[1]:
                record(verse, "ambiguous_context", before=old, after=new)
                continue
            following = current[verse].replace(pair[0], pair[1], 1)
            if not preserves_verified(verse, following):
                record(verse, "protected_verse", before=old, after=new)
                continue
            apply(verse, pair)

        # Wong-only differences remain review evidence even when the reader
        # already agrees with Jasinski. Never use Wong as replacement text.
        final_to_j = mapping(keys(current[verse]), j)
        aligned_j = set(final_to_j.values())
        for tag, m, n, p, q in ops(j, w):
            if tag == "equal":
                continue
            if (any(t in aligned_j for t in range(m, n))
                    or (m == n and (m - 1 in aligned_j or m in aligned_j))):
                record(verse, "wong_only_difference",
                       jasinski=" ".join(j[m:n]), wong=" ".join(w[p:q]))
    return pairs, unresolved


def verse_order(verse):
    match = re.fullmatch(r"(\d+):(\d+)([a-z]*)", verse)
    return (0, int(match[1]), int(match[2]), match[3]) if match else (1, verse)
