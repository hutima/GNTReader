#!/usr/bin/env python3
"""Write public/wordstudy/abbott-smith.json, the senses of Abbott-Smith's lexicon.

G. Abbott-Smith, A Manual Greek Lexicon of the New Testament (1922), public
domain. Source: the TEI edition of github.com/translatable-exegetical-tools/Abbott-Smith
at 8c00cb244761aa23659421a8cbbbf7a3b27b7d59 (2024-06-30). Its entries were
condensed by machine into `entries.json`, then checked and corrected; that file
and the corrections are working files and are not in this repository.

Usage:
    python3 scripts/generate/abbott-smith.py entries.json [fix-folder]

`entries.json` maps "lemma|G123" (the lemma as in the app's tokens) to a list of
senses, or to the key of the entry it shares. A fix file (*.json) maps keys to
whole corrected entries; later files, by name, win. Any fault stops the run and
writes nothing. The original wording of a modernized text (`o`) is not shipped.

Verses are checked against the chapters of public/bsb-interlinear/, whose last
verse per chapter is the limit (editions leave some verses out in between).
"""

import hashlib
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]

# OSIS names in the book order of the app (src/io/books.ts), and the BSB file of each.
BOOKS = (
    "Matt:MAT Mark:MRK Luke:LUK John:JHN Acts:ACT Rom:ROM 1Cor:1CO 2Cor:2CO Gal:GAL Eph:EPH "
    "Phil:PHP Col:COL 1Thess:1TH 2Thess:2TH 1Tim:1TI 2Tim:2TI Titus:TIT Phlm:PHM Heb:HEB Jas:JAS "
    "1Pet:1PE 2Pet:2PE 1John:1JN 2John:2JN 3John:3JN Jude:JUD Rev:REV"
)
FIELDS = {"n", "g", "d", "h", "t", "s", "r", "o", "x"}
CONTENT = ("g", "d", "h", "t", "s", "r")
# Decided by the user: no senses, only the short definition (docs/restart.md):
# ἀρσενοκοίτης, Ἰουνία, μαλακός, Φοίβη.
LEFT_OUT = {"G733", "G2458", "G3120", "G5402"}
# A few words have no Strong's number ("ἄμωμον|G") or a joined one ("G5228+1537").
KEY = re.compile(r"[^|]+\|G([1-9]\d*[a-z]?(\+[1-9]\d*[a-z]?)*)?")


class Fault(Exception):
    pass


def verse_limits(folder):
    """{OSIS book: (book number, {chapter: last verse})}."""
    limits = {}
    for number, pair in enumerate(BOOKS.split(), 1):
        osis, code = pair.split(":")
        chapters = json.loads((Path(folder) / f"{code}.json").read_text(encoding="utf-8"))["chapters"]
        limits[osis] = (number, {int(c): max(int(v) for v in verses) for c, verses in chapters.items()})
    return limits


def verse(ref, limits, where):
    match = re.fullmatch(r"([1-3]?[A-Za-z]+)\.([1-9]\d*)\.([1-9]\d*)", ref) if isinstance(ref, str) else None
    if match:
        book, chapter, number = match[1], int(match[2]), int(match[3])
        if book in limits and number <= limits[book][1].get(chapter, 0):
            return limits[book][0] * 1_000_000 + chapter * 1000 + number
    raise Fault(f"{where}: no such verse {ref!r}")


def text(value, where):
    if not isinstance(value, str) or not value.strip():
        raise Fault(f"{where}: empty or non-text value {value!r}")
    return value


def filled(value, where):
    if not isinstance(value, list) or not value:
        raise Fault(f"{where}: empty or non-list value {value!r}")
    return value


def sense(raw, limits, where):
    if not isinstance(raw, dict):
        raise Fault(f"{where}: a sense must be an object, not {raw!r}")
    unknown = set(raw) - FIELDS
    if unknown:
        raise Fault(f"{where}: unknown field {sorted(unknown)}")
    if not any(field in raw for field in CONTENT):
        raise Fault(f"{where}: empty sense")
    out = {}
    for field in ("n", "h", "d", "t"):
        if field in raw:
            out[field] = text(raw[field], f"{where} {field}")
    if "g" in raw:
        out["g"] = []
        for gloss in filled(raw["g"], f"{where} g"):
            if len(filled(gloss, f"{where} g")) > 2:
                raise Fault(f"{where}: a gloss is [text] or [text, label], not {gloss!r}")
            out["g"].append([text(part, f"{where} g") for part in gloss])
    if "r" in raw:
        out["r"] = [verse(ref, limits, where) for ref in filled(raw["r"], f"{where} r")]
    if "x" in raw:
        if raw["x"] != 1:
            raise Fault(f"{where}: x must be 1")
        out["x"] = 1
    if "s" in raw:
        out["s"] = [sense(child, limits, f"{where}.{i}") for i, child in enumerate(filled(raw["s"], f"{where} s"), 1)]
    return out


def build(entries, fixes, limits):
    """`fixes` is a list of (name, {key: entry}); returns the compact data."""
    merged = dict(entries)
    for name, fix in fixes:
        for key, entry in fix.items():
            if key not in entries:
                raise Fault(f"{name}: unknown key {key!r}")
            merged[key] = entry
    out = {}
    for key, entry in merged.items():
        if not KEY.fullmatch(key):
            raise Fault(f"unknown key form {key!r}")
        if key.split("|")[1] in LEFT_OUT:
            continue
        if isinstance(entry, str):
            if not isinstance(merged.get(entry), list):
                raise Fault(f"{key}: shares a missing entry {entry!r}")
            out[key] = entry
        else:
            out[key] = [sense(s, limits, f"{key} {i}") for i, s in enumerate(filled(entry, key), 1)]
    return out


def unique_object(pairs):
    keys = [key for key, _ in pairs]
    if len(set(keys)) != len(keys):
        raise Fault(f"a key occurs twice among {sorted(k for k in set(keys) if keys.count(k) > 1)}")
    return dict(pairs)


def read(path):
    return json.loads(Path(path).read_text(encoding="utf-8"), object_pairs_hook=unique_object)


def run(source, fix_folder=None, root=ROOT):
    fixes = [(p.name, read(p)) for p in sorted(Path(fix_folder).glob("*.json"))] if fix_folder else []
    data = build(read(source), fixes, verse_limits(Path(root) / "public/bsb-interlinear"))
    body = json.dumps(data, ensure_ascii=False, separators=(",", ":"), sort_keys=True) + "\n"
    (Path(root) / "public/wordstudy/abbott-smith.json").write_text(body, encoding="utf-8")
    revision = hashlib.sha256(body.encode()).hexdigest()[:16]
    (Path(root) / "src/io/abbottSmithRevision.json").write_text(f'{{"rev":"{revision}"}}\n', encoding="utf-8")
    return len(data), len(fixes), revision


if __name__ == "__main__":
    if len(sys.argv) not in (2, 3):
        sys.exit(__doc__)
    try:
        count, fixed, revision = run(*sys.argv[1:])
    except Fault as fault:
        sys.exit(f"abbott-smith: {fault}")
    print(f"{count} entries, {fixed} fix files, revision {revision}")
