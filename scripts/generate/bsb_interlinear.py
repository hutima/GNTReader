"""Generate the BSB reverse interlinear: English phrases in English order, each with its Greek or Hebrew word.

Usage: python3 scripts/generate/bsb_interlinear.py bsb_tables.tsv public/bsb-interlinear
Input: the publisher's BSB Translation Tables (docs/data-sources-and-licenses.md). Writes one file per book:
{"version":2,"book":"JHN","chapters":{"1":{"1":[["In","Ἐν",1],["the beginning","ἀρχῇ",2],...]}}}
The numbers are the places of the words in the original verse; the app uses them to find a tapped word.

Table markers in the English column: `-` is an untranslated word and `. . .` a word whose sense is carried by
another phrase; both keep their original word and get an empty English text. `vvv` is a word translated
together with the next translated one, so the two are joined. [ ] and { } mark supplied words and are dropped.
"""
import csv
import json
import re
import sys
from pathlib import Path

from hebrew_poetry import BOOKS as OT_BOOKS

ORIGINAL = "WLC / Nestle Base TR RP WH NE NA SBL"
ENGLISH = " BSB version "
NT_BOOKS = dict(zip(
    ("Matthew|Mark|Luke|John|Acts|Romans|1 Corinthians|2 Corinthians|Galatians|Ephesians|Philippians|Colossians|"
     "1 Thessalonians|2 Thessalonians|1 Timothy|2 Timothy|Titus|Philemon|Hebrews|James|1 Peter|2 Peter|1 John|"
     "2 John|3 John|Jude|Revelation").split("|"),
    "MAT MRK LUK JHN ACT ROM 1CO 2CO GAL EPH PHP COL 1TH 2TH 1TI 2TI TIT PHM HEB JAS 1PE 2PE 1JN 2JN 3JN JUD REV".split(),
))
# `vvv` with closing punctuation normally still belongs to the next phrase ("asking, | εἰ “Is it lawful").
# In these it completes the one before: 1 Kings 12:8, Ezekiel 47:4, 2 Corinthians 13:2.
JOINED_BACK = {"יְעָצֻ֑הוּ", "מַ֣יִם", "πάλιν"}
BOOKS = {**OT_BOOKS, **NT_BOOKS}


def english(row):
    # The verse-number link sits in begQ and red-letter spans close in pnc or endQ.
    opening = re.sub(r"<span.*?</span>", "", row["begQ"] or "")
    text = opening.strip() + (row[ENGLISH] or "").strip() + (row["pnc"] or "") + (row["endQ"] or "").strip() + (row["End text"] or "")
    text = re.sub(r"<[^>]*>", "", text)
    text = re.sub(r"[\[\]{}]", "", text)
    text = re.sub(r"\s+", " ", text).strip()
    text = re.sub(r"([(“‘]) ", r"\1", text)
    return re.sub(r" ([.,;:!?’”)])", r"\1", text)


def original(row):
    # Drop the open/closed paragraph marks that BSB appends after a Hebrew verse, and the paseq.
    word = re.sub(r"(?<=[׃־\s])[פסש]$|׀", "", (row[ORIGINAL] or "").strip())
    return re.sub(r"\s+", "\u00a0", word.strip())  # a space would read as two words


def verse_pairs(rows):
    in_order = sorted((row for row in rows if original(row)), key=lambda row: float(
        row["Greek Sort"] if row["Language"] == "Greek" else row["Heb Sort"]))
    place = {id(row): index for index, row in enumerate(in_order, 1)}

    def joined(parts):
        parts = [row for row in parts if original(row)]
        return [" ".join(map(original, parts)), *(place[id(row)] for row in parts)]

    pairs, held, opening = [], [], ""
    for row in rows:
        word, marker = original(row), (row[ENGLISH] or "").strip()
        bracket = "(" if re.fullmatch(r"\(\s*vvv", marker) else ""
        marker = "vvv" if bracket else marker
        if marker not in ("vvv", "-", ". . .", ""):
            pairs.append([opening + english(row), *joined([*held, row])])
            held, opening = [], ""
            continue
        # A quotation can open or a sentence can end on a word without English of its own:
        # the opening mark moves to the next phrase, the closing one to the phrase before.
        opening += english({**row, ENGLISH: bracket, "pnc": "", "endQ": "", "End text": ""})
        closing = english({**row, ENGLISH: "", "begQ": ""})
        spoken = next((pair for pair in reversed(pairs) if pair[0]), None)
        if closing:
            if not spoken:
                raise ValueError(f"Nothing for the punctuation to follow: {row}")
            spoken[0] += closing
        if marker != "vvv":
            pairs.append(["", *joined([row])])
        elif word in JOINED_BACK and closing:
            word, *places = joined([*held, row])
            pairs[-1][1:] = [f"{pairs[-1][1]} {word}", *pairs[-1][2:], *places]
            held = []
        else:
            held.append(row)
    if opening:
        raise ValueError(f"Quotation opens on no phrase: {rows[0]['VerseId']}")
    pairs.extend(["", *joined([row])] for row in held)
    return pairs


def generate(path):
    result = {}
    with Path(path).open(encoding="utf-8-sig", newline="") as table:
        passage, verses = None, {}
        for row in csv.DictReader(table, delimiter="\t", quoting=csv.QUOTE_NONE):
            passage = row["VerseId"] or passage
            if (row[ORIGINAL] or "").strip() or (row[ENGLISH] or "").strip():
                verses.setdefault(passage, []).append(row)
    for passage, rows in verses.items():
        name, reference = passage.rsplit(" ", 1)
        chapter, verse = reference.split(":")
        result.setdefault(BOOKS[name], {}).setdefault(chapter, {})[verse] = verse_pairs(rows)
    return result


if __name__ == "__main__":
    source, target = sys.argv[1], Path(sys.argv[2])
    books = generate(source)
    if len(books) != 66:
        raise SystemExit(f"Expected 66 books, found {len(books)}")
    target.mkdir(parents=True, exist_ok=True)
    for code, chapters in books.items():
        data = {"version": 2, "book": code, "chapters": chapters}
        (target / f"{code}.json").write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n")
