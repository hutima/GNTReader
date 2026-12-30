"""Read-only retrospective Swete comparison. Python 3, standard library only.

Install beside swete_sources, swete_inventory and swete_align. Run with
python3 swete_audit.py --root /path/to/GNTReader --output /path/to/audit
Output is review evidence only. Wong data and reports remain local.
"""
import argparse
from collections import Counter
import json
from pathlib import Path
import unicodedata as ud

BREATH = {"᾿": "\u0313", "῾": "\u0314"}


def key(text):
    """NFC, including spacing breathings preceding a Greek vowel."""
    text = ud.normalize("NFC", text)
    out = []
    i = 0
    while i < len(text):
        c = text[i]
        j = i + 1
        if c in BREATH:
            while j < len(text) and text[j].isspace():
                j += 1
        if c in BREATH and j < len(text) and "GREEK" in ud.name(text[j], "") and text[j].isalpha():
            out.append(text[j] + BREATH[c])
            i = j + 1
        else:
            out.append(c)
            i += 1
    return ud.normalize("NFC", "".join(out))


def tokens(text):
    """Return (normalized key, start, end, word) with original offsets."""
    result = []
    i = 0
    while i < len(text):
        if text[i].isspace():
            i += 1
            continue
        start = i
        word = ud.category(text[i])[0] in "LMN"
        j = i + 1
        if text[i] in BREATH:
            while j < len(text) and text[j].isspace():
                j += 1
            if j < len(text) and "GREEK" in ud.name(text[j], "") and text[j].isalpha():
                word = True
                i = j
        i += 1
        if word:
            while i < len(text) and ud.category(text[i])[0] in "LMN":
                i += 1
        result.append((key(text[start:i]), start, i, word))
    return result


def plain(text):
    return "".join(c for c in ud.normalize("NFD", text.casefold()) if ud.category(c) != "Mn")


def edits(old, new):
    """Token-level differences with exact source offsets and full verse context."""
    from difflib import SequenceMatcher
    a, b = tokens(old), tokens(new)
    x, y = [t[0] for t in a], [t[0] for t in b]
    if x == y:
        return [] if old == new else [dict(kind="typography", start=0, end=len(old),
                                             before=old, after=new, context=old)]
    result = []
    for op, i, j, k, l in SequenceMatcher(None, x, y, autojunk=False).get_opcodes():
        if op == "equal":
            continue
        start = a[i][1] if i < len(a) else len(old)
        end = a[j-1][2] if j > i else start
        before = old[start:end]
        after = new[b[k][1]:b[l-1][2]] if l > k else ""
        words_a = [t[0] for t in a[i:j] if t[3]]
        words_b = [t[0] for t in b[k:l] if t[3]]
        if not words_a and not words_b:
            kind = "typography"
        elif words_a == words_b:
            kind = "typography"
        elif not words_a:
            kind = "insertion"
        elif not words_b:
            kind = "omission"
        elif plain("".join(words_a)) == plain("".join(words_b)):
            kind = "split" if len(words_b) > len(words_a) else "join" if len(words_b) < len(words_a) else "accent_breathing"
        else:
            kind = "substitution"
        if any(c == "\ufffd" or ud.category(c) == "Co" for c in before + after):
            kind = "damaged"
        result.append(dict(kind=kind, start=start, end=end, before=before,
                           after=after, context=old))
    return result


def gaps(base, witness, mapping):
    """Unmapped runs in each textual order, bounded by accepted anchors."""
    left, right = list(base), list(witness)
    li, ri = {v: i for i, v in enumerate(left)}, {v: i for i, v in enumerate(right)}
    anchors = [(li[k], ri[v], k, v) for k, v in mapping.items()]
    anchors.sort()
    result = []
    prev_i = prev_j = -1
    prev = None
    for i, j, k, v in anchors + [(len(left), len(right), None, None)]:
        if j <= prev_j:
            raise ValueError("Non-monotone alignment")
        lrun, rrun = left[prev_i+1:i], right[prev_j+1:j]
        if lrun or rrun:
            result.append(dict(left_anchor=prev, right_anchor=[k, v] if k is not None else None,
                               reader=lrun, witness=rrun,
                               reader_text={label: base[label] for label in lrun},
                               witness_text={label: witness[label] for label in rrun},
                               possible_missing_reader=bool(rrun and not lrun),
                               possible_missing_witness=bool(lrun and not rrun)))
        prev_i, prev_j = i, j
        prev = [k, v]
    return result


def proposed_text(context, edit):
    """Apply one review edit in memory, retaining the surrounding reading."""
    start, end, replacement = edit["start"], edit["end"], edit["after"]
    if start == end and replacement:
        if start < len(context) and (context[start].isalnum() or ud.category(context[start])[0] in "LM"):
            replacement += " "
        if start and (context[start-1].isalnum() or ud.category(context[start-1])[0] in "LM"):
            replacement = " " + replacement
    elif not replacement and start < end:
        if start and end < len(context) and context[start-1].isspace() and context[end].isspace():
            end += 1
        elif end == len(context) and start and context[start-1].isspace():
            start -= 1
    return context[:start] + replacement + context[end:]


def analyze(export, witnesses, align, eligible):
    base = export["base"]
    duplicates = export.get("duplicates", {})
    protected = set(export.get("protectedVerses", []))
    # A duplicate reader label cannot safely anchor a source verse.
    safe_base = {k: v for k, v in base.items() if k not in duplicates}
    sources = {}
    per_verse = {}
    for name, witness in witnesses.items():
        aligned, mapping = align(safe_base, witness)
        records = {}
        for verse, source_label in mapping.items():
            changes = edits(base[verse], aligned[verse])
            records[verse] = dict(source_label=source_label, text=aligned[verse], edits=changes)
            per_verse.setdefault(verse, {})[name] = changes
        sources[name] = dict(mapping=mapping, verses=records,
                             gaps=gaps(safe_base, witness, mapping),
                             eligible_for_consensus=bool(eligible.get(name)))
    proposals = []
    counts = Counter()
    classifications = {}
    for verse in base:
        if verse in duplicates:
            counts["duplicate_reader"] += 1
            classifications[verse] = "duplicate_reader"
            continue
        by_source = per_verse.get(verse, {})
        all_edits = [e for changes in by_source.values() for e in changes]
        if not by_source:
            classification = "unaligned_reader"
        elif not all_edits:
            classification = "agreement" if len(by_source) > 1 else "single_source_agreement"
        elif all(e["kind"] == "typography" for e in all_edits):
            classification = "typography_only"
        else:
            classification = "substantive_review"
        classifications[verse] = classification
        counts[classification] += 1
        if verse in protected:
            counts["protected"] += 1
            continue
        names = [n for n in witnesses if eligible.get(n) and n in by_source]
        if len(names) < 2:
            continue
        # Match exact reader spans and normalized replacement tokens. Keep each
        # source's exact replacement and full verse for print review.
        def signature(e):
            return (e["start"], e["end"], tuple(t[0] for t in tokens(e["after"])), e["kind"])
        indexed = {n: {signature(e): e for e in by_source[n]} for n in names}
        common = set.intersection(*(set(indexed[n]) for n in names))
        for sig in sorted(common):
            if sig[-1] in ("typography", "damaged"):
                continue
            evidence = {n: dict(source_label=sources[n]["mapping"][verse],
                                text=sources[n]["verses"][verse]["text"],
                                edit=indexed[n][sig]) for n in names}
            proposals.append(dict(verse=verse, kind=sig[-1], context=base[verse],
                                  proposed=proposed_text(base[verse], indexed[names[0]][sig]),
                                  evidence=evidence, status="review_only"))
    counts["consensus_edits"] = len(proposals)
    for name, source in sources.items():
        counts[f"{name}_unaligned_reader"] = len(safe_base) - len(source["mapping"])
        counts[f"{name}_unaligned_witness"] = sum(len(g["witness"]) for g in source["gaps"])
        for record in source["verses"].values():
            for edit in record["edits"]:
                counts[f"{name}_edit_{edit['kind']}"] += 1
    return dict(work=export["work"], path=export.get("path"), sha256=export.get("sha256"),
                base=base, original=export.get("original"), duplicates=duplicates,
                protectedVerses=export.get("protectedVerses", []), sources=sources,
                classifications=classifications, proposals=proposals, summary=dict(sorted(counts.items())))


def run(root, output, sources_module, inventory_module, align_module):
    root, output = Path(root), Path(output)
    exports = sorted((root / ".generate-cache/lxx-syntax/swete").glob("[0-9][0-9][0-9].json"))
    if len(exports) != 57:
        raise ValueError(f"Expected 57 reader exports, found {len(exports)}")
    jasinski = sources_module._read(root)
    wong = inventory_module.load(root)
    output.mkdir(parents=True, exist_ok=True)
    summary = {}
    for path in exports:
        export = json.loads(path.read_text(encoding="utf-8"))
        work = export["work"]
        if work != path.stem:
            raise ValueError(f"Reader identity mismatch: {path.name}")
        witnesses = {}
        issues = {}
        if work in jasinski:
            witnesses["jasinski"] = jasinski[work][0]
            issues["jasinski"] = dict(jasinski[work][1])
        if work in wong:
            witnesses["wong"] = wong[work]
        report = analyze(export, witnesses, align_module.align,
                         {"jasinski": work in sources_module.SAFE, "wong": True})
        report["source_issues"] = issues
        write_json(output / (work + ".json"), report)
        summary[work] = report["summary"]
    write_json(output / "summary.json", dict(
        notice="Review only. Jasinski: CC BY-SA 4.0, Christoph Jasinski, LXX-Swete "
               "b54817435e4de153d045fd418385843b1bc716fa. Wong: GPL, local use only. "
               "Shared ancestry may limit independence.",
        works=summary))
    return summary


def write_json(path, data):
    # Stable ordering of source verse maps preserves textual order.
    path.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root", type=Path, required=True, help="read-only repository root")
    parser.add_argument("--output", type=Path, default=Path(".generate-cache/lxx-syntax/swete-audit"))
    args = parser.parse_args()
    import swete_sources
    import swete_inventory
    import swete_align
    summary = run(args.root, args.output, swete_sources, swete_inventory, swete_align)
    print(f"Audited {len(summary)} works to {args.output}")


if __name__ == "__main__":
    main()
