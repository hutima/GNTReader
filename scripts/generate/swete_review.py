"""Read-only review of sequential correction pairs. Never writes reader data."""
import argparse
import difflib
import hashlib
import json
import re
from pathlib import Path
import sys
import unicodedata


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def tokens(text):
    return unicodedata.normalize("NFC", text).split()


def positions(text, part):
    if not part:
        return []
    return [i for i in range(len(text) - len(part) + 1) if text.startswith(part, i)]


def pairs(value):
    if isinstance(value, list) and len(value) == 2 and all(isinstance(x, str) for x in value):
        return [value]
    if isinstance(value, list) and all(isinstance(p, list) and len(p) == 2
                                      and all(isinstance(x, str) for x in p) for p in value):
        return value
    raise ValueError("Invalid correction pairs")


def support(following, offset, length, witness):
    """Match the edited words and up to two adjacent words on each side."""
    if witness is None:
        return "missing"
    spans = list(re.finditer(r"\S+", following))
    touched = [i for i, m in enumerate(spans)
               if m.start() < offset + length and m.end() > offset]
    if not touched:
        return "unanchored_deletion"
    first, last = max(0, touched[0]-2), min(len(spans), touched[-1]+3)
    needle = [unicodedata.normalize("NFC", m.group()) for m in spans[first:last]]
    words = tokens(witness)
    count = sum(words[i:i+len(needle)] == needle
                for i in range(len(words)-len(needle)+1))
    return "supported" if count == 1 else "ambiguous" if count else "disagreement"


def validate(export, corrections, jasinski, wong):
    base = export["base"]
    current = dict(base)
    records = []
    disputed = set()
    for verse, value in corrections.items():
        for index, (before, after) in enumerate(pairs(value)):
            row = dict(verse=verse, pair_index=index, before=before, after=after)
            records.append(row)
            if verse not in current or verse in export.get("duplicates", {}):
                row["status"] = "missing_or_duplicate_verse"
                continue
            text = current[verse]
            hits = positions(text, before)
            if len(hits) != 1:
                row["status"] = ("ambiguous" if hits else "already_present"
                                 if after and len(positions(text, after)) == 1 else "stale")
                if row["status"] != "already_present":
                    disputed.add(verse)
                continue
            pos = hits[0]
            row["offset"] = pos
            row["context"] = text
            stripped = text[:pos] + text[pos+len(before):]
            following = stripped[:pos] + after + stripped[pos:]
            evidence = {name: support(following, pos, len(after), witness.get(verse))
                        for name, witness in (("jasinski", jasinski), ("wong", wong))}
            row["witnesses"] = evidence
            row["prior_disputed_pair"] = verse in disputed
            row["status"] = ("validated" if verse not in disputed and all(s == "supported" for s in evidence.values())
                             else "review")
            # Simulation preserves the order of reviewed pairs, including disputed ones.
            if row["status"] != "validated":
                disputed.add(verse)
            current[verse] = following
    omissions = []
    for name, witness in (("jasinski", jasinski), ("wong", wong)):
        for verse in sorted(current.keys() & witness.keys()):
            a, b = tokens(current[verse]), tokens(witness[verse])
            for op, i, j, k, l in difflib.SequenceMatcher(None, a, b, autojunk=False).get_opcodes():
                if op == "insert":
                    omissions.append(dict(verse=verse, witness=name, word_offset=i,
                                          text=" ".join(b[k:l])))
    return dict(simulation="Unique pairs simulated in review order, including disputed pairs; insertions are possible omissions against that simulation.",
                candidates=records, residual_insertions=omissions)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("root", type=Path)
    parser.add_argument("works", nargs="+")
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--wong-scripts", type=Path,
                        default=Path("../wong/scripts/generate"))
    args = parser.parse_args()
    sys.dont_write_bytecode = True
    root = args.root.resolve()
    sys.path[:0] = [str(args.wong_scripts.resolve()), str(root / "scripts/generate")]
    # Prefer repository loaders when available.
    import swete_sources
    import swete_wong
    jasinski, wong = swete_sources.load(root), swete_wong.load(root)
    args.output.mkdir(parents=True, exist_ok=True)
    for work in args.works:
        cache = root / ".generate-cache/lxx-syntax"
        reader = cache / "swete" / (work + ".json")
        review = cache / "ocr-review" / (work + "-corrections.json")
        export = json.loads(reader.read_text())
        if export["work"] != work:
            raise ValueError("Reader work mismatch")
        result = validate(export, json.loads(review.read_text())["corrections"],
                          jasinski.get(work, {}), wong.get(work, {}))
        result["provenance"] = dict(work=work, reader_revision=export["revision"],
                                    reader_source=export["path"], reader_sha256=digest(reader),
                                    review_sha256=digest(review),
                                    jasinski_loader_sha256=digest(Path(swete_sources.__file__)),
                                    wong_loader_sha256=digest(Path(swete_wong.__file__)),
                                    jasinski_text_sha256=hashlib.sha256(json.dumps(
                                        jasinski.get(work, {}), ensure_ascii=False, sort_keys=True).encode()).hexdigest(),
                                    wong_text_sha256=hashlib.sha256(json.dumps(
                                        wong.get(work, {}), ensure_ascii=False, sort_keys=True).encode()).hexdigest())
        (args.output / (work + "-validated.json")).write_text(
            json.dumps(result, ensure_ascii=False, indent=2) + "\n")
        from collections import Counter
        print(work, dict(Counter(r["status"] for r in result["candidates"])),
              "residual insertions", len(result["residual_insertions"]))


if __name__ == "__main__":
    main()
