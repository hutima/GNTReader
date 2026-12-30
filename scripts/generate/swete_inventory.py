"""Inventory local Wong diplomatic text by reader work; comparison only."""
from hashlib import sha256
import json
from pathlib import Path
import re
import unicodedata

from swete_wong import CACHE, READER_REVISION, _witness

# Reader work -> Wong book code(s). Codes identify editions as well as works.
CROSSWALK = dict(
    zip("001 002 003 004 005 006 008 010 011 012 013 014 015 016 017 018 019 020 021 022 023 024 025 026 027 028 029 030 031 032 033 034 035 036 037 038 039 040 041 042 043 044 045 046 047 048 049 050 051 052 053 054 055 056 057 058 059".split(),
        "Gen Exo Lev Num Deu Jos Jdg Rut 1Sa 2Sa 1Ki 2Ki 1Ch 2Ch 1Es Ezr+Neh Est Jdt Tob Tbs 1Ma 2Ma 3Ma 4Ma Psa Ode Pro Ecc Sol Job Wis Sir Pss Hos Amo Mic Joe Oba Jon Nah Hab Zep Hag Zec Mal Isa Jer Bar Lam Epj Eze Sus Sut Dan Dat Bel Bet".split())
)
WORKS = tuple(CROSSWALK)


def _greek_words(text):
    plain = "".join(c for c in unicodedata.normalize("NFD", text.lower())
                    if unicodedata.category(c) != "Mn")
    return set(re.findall(r"[\u0370-\u03ff\u1f00-\u1fff]+", plain))


def _reader_label(work, book, label):
    """Correspondence used only for edition diagnostics, never to select text."""
    if work == "018" and book == "Neh":
        m = re.fullmatch(r"(\d+):(\d+.*)", label)
        return f"{int(m[1]) + 10}:{m[2]}" if m else None
    if work == "052":
        return label.removeprefix("1:")
    return label


def _agreement(work, book, base, entries):
    scores = []
    for label, text in entries:
        key = _reader_label(work, book, label)
        if key not in base:
            continue
        a, b = _greek_words(base[key]), _greek_words(text)
        if a and b:
            scores.append(2 * len(a & b) / (len(a) + len(b)))
    return len(scores), sum(scores) / len(scores) if scores else 0.0


def _exports(root):
    paths = sorted((root / CACHE / "swete").glob("*.json"))
    if [p.stem for p in paths] != list(WORKS):
        raise ValueError("Unexpected reader inventory")
    for path in paths:
        data = json.loads(path.read_text(encoding="utf-8"))
        work = path.stem
        if data["work"] != work or data["revision"] != READER_REVISION:
            raise ValueError(f"Unexpected reader identity: {work}")
        source = root / data["path"]
        if not source.exists():
            source = root / ".generate-cache/swete" / READER_REVISION / data["path"]
        if sha256(source.read_bytes()).hexdigest() != data["sha256"]:
            raise ValueError(f"Reader SHA256 mismatch: {work}")
        yield work, data


def inspect(root):
    """Return inventory and diagnostic counts. Keys retain Wong full labels."""
    root = Path(root)
    witness, ambiguous = _witness(root)
    by_book = {}
    for (book, label), text in witness.items():
        by_book.setdefault(book, []).append((label, text))
    result, report = {}, {}
    for work, data in _exports(root):
        books = CROSSWALK[work].split("+")
        checks = {}
        for book in books:
            n, score = _agreement(work, book, data["base"], by_book.get(book, ()))
            # A low score requires human edition review before accepting a mapping.
            if n < 5 or score < 0.65:
                raise ValueError(f"Unverified edition {work}/{book}: {n}, {score:.3f}")
            checks[book] = (n, round(score, 3))
        selected = {}
        withheld = []
        # Iterate the witness dictionary, whose insertion order is versification order.
        for (book, label), text in witness.items():
            if book not in books:
                continue
            full = f"{book}.{label}"
            if full in ambiguous:
                withheld.append(full)
            else:
                selected[full] = text
        result[work] = selected
        report[work] = dict(books=books, reader=len(data["base"]),
                            witness=len(selected), withheld=withheld, agreement=checks)
    return result, report


def load(root):
    """Return work -> full original Wong label -> diplomatic text in file order."""
    return inspect(root)[0]
