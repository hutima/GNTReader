"""Read-only classification of ordered Swete audit gaps. No text reconstruction."""
import argparse
from collections import Counter, defaultdict
from difflib import SequenceMatcher
import json
from pathlib import Path
import unicodedata


def words(text):
    text = unicodedata.normalize("NFD", text.casefold())
    text = "".join(c for c in text if unicodedata.category(c) != "Mn")
    import re
    return tuple(re.findall(r"[^\W\d_]+", text, re.UNICODE))


def windows(labels, texts, blocked, width=3):
    for i in range(len(labels)):
        tokens = ()
        for end in range(i, min(len(labels), i + width)):
            if labels[end] in blocked:
                break
            tokens += words(texts[labels[end]])
            if tokens:
                yield i, end + 1, tokens


def classify_gap(gap, duplicates=(), ambiguous_witness=()):
    """Return disjoint review spans. Labels are always in source order."""
    left, right = gap["reader"], gap["witness"]
    lt, rt = gap["reader_text"], gap["witness_text"]
    blocked = set(duplicates)
    events = []
    if not left and not right:
        return events
    # Index short witness windows by rare tokens to bound comparisons in long gaps.
    rw = list(windows(right, rt, set(ambiguous_witness)))
    postings = defaultdict(list)
    for n, (_, _, tokens) in enumerate(rw):
        for token in set(tokens):
            postings[token].append(n)
    lw = list(windows(left, lt, blocked))
    candidates = []
    for a, b, x in lw:
        if len(x) < 4:
            continue
        hits = set()
        for token in set(x):
            p = postings.get(token, ())
            if len(p) <= 40:
                hits.update(p)
        # Short gaps also permit common-word-only matches.
        if len(rw) <= 30:
            hits.update(range(len(rw)))
        for n in sorted(hits):
            c, d, y = rw[n]
            if min(len(x), len(y)) < 4 or min(len(x), len(y)) / max(len(x), len(y)) < .82:
                continue
            score = SequenceMatcher(None, x, y, autojunk=False).ratio()
            if score >= .90:
                candidates.append((score, a, b, c, d))
    # Require a clear winner for each overlapping reader and witness window.
    # Equal or near-equal alternatives are withheld, including repeated passages.
    by_left, by_right = defaultdict(list), defaultdict(list)
    for item in candidates:
        _, a, b, c, d = item
        for i in range(a, b):
            by_left[i].append(item)
        for j in range(c, d):
            by_right[j].append(item)
    def clear(item, groups, start, end):
        return all(all(other == item or item[0] - other[0] >= .06
                       for other in groups[i]) for i in range(start, end))
    chosen = []
    for item in candidates:
        score, a, b, c, d = item
        if clear(item, by_left, a, b) and clear(item, by_right, c, d):
            chosen.append(item)
    chosen.sort(key=lambda x: (x[1], x[3]))
    # Reject crossings conservatively.
    valid = []
    for item in chosen:
        _, a, b, c, d = item
        if any(not (b <= q[1] and d <= q[3] or q[2] <= a and q[4] <= c)
               for q in chosen if q != item):
            continue
        valid.append(item)
    def emit(kind, a, b, c, d, score=None):
        if a == b and c == d:
            return
        event = dict(kind=kind, reader=left[a:b], witness=right[c:d])
        if score is not None:
            event["similarity"] = round(score, 4)
        events.append(event)
    def residual(a, b, c, d):
        if a == b and c == d:
            return
        if (any(k in blocked for k in left[a:b]) or
                any(k in ambiguous_witness for k in right[c:d])):
            kind = "duplicate_quarantine"
        elif a == b and c < d and gap.get("left_anchor") and gap.get("right_anchor"):
            kind = "missing_reader_candidate"
        else:
            kind = "unresolved"
        emit(kind, a, b, c, d)
    i = j = 0
    for score, a, b, c, d in valid:
        residual(i, a, j, c)
        kind = ("aligned_window" if b-a == d-c == 1 else
                "split_merge" if b-a != d-c else "aligned_window")
        emit(kind, a, b, c, d, score)
        i, j = b, d
    residual(i, len(left), j, len(right))
    return events


def analyze(report):
    duplicates = report.get("duplicates", {})
    result = {}
    for name, source in sorted(report["sources"].items()):
        # Repeated normalized witness passages cannot establish a unique recovery.
        texts = {v["source_label"]: v["text"] for v in source["verses"].values()}
        for gap in source["gaps"]:
            texts.update(gap["witness_text"])
        counts = Counter(words(t) for t in texts.values())
        ambiguous = {k for k, t in texts.items() if counts[words(t)] > 1}
        events = [event for gap in source["gaps"]
                  for event in classify_gap(gap, duplicates, ambiguous)]
        if duplicates:
            events.append(dict(kind="duplicate_quarantine", reader=list(duplicates), witness=[]))
        result[name] = events
    return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("directory", type=Path)
    parser.add_argument("--work", help="restrict to a three-digit work ID")
    parser.add_argument("--details", action="store_true", help="include ordered label spans")
    args = parser.parse_args()
    if args.work and (len(args.work) != 3 or not args.work.isascii() or not args.work.isdigit()):
        parser.error("--work must be a three-digit ID")
    totals = {}
    works = 0
    skipped = []
    details = {}
    for path in sorted(args.directory.glob("[0-9][0-9][0-9].json")):
        if args.work and path.stem != args.work:
            continue
        try:
            report = json.loads(path.read_text(encoding="utf-8"))
            result = analyze(report)
        except (ValueError, KeyError, OSError) as exc:
            skipped.append((path.name, str(exc)))
            continue
        if args.details:
            details[path.stem] = result
        works += 1
        for name, events in result.items():
            counter = totals.setdefault(name, Counter())
            for event in events:
                counter[event["kind"]] += 1
                if event["kind"] in ("missing_reader_candidate", "unresolved", "duplicate_quarantine"):
                    counter[event["kind"] + "_reader_labels"] += len(event["reader"])
                    counter[event["kind"] + "_witness_labels"] += len(event["witness"])
    output = dict(works=works, sources=totals, skipped=skipped)
    if args.details:
        output["details"] = details
    print(json.dumps(output, ensure_ascii=False, sort_keys=True))


if __name__ == "__main__":
    main()
