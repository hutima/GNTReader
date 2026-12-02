"""Generate BSB poetry line breaks for MACULA SBLGNT word references.

Usage: python3 scripts/generate/poetry.py bsb_tables.tsv MACULA/SBLGNT/lowfat
Prints rejected boundaries to stderr for review and writes the map to stdout.
"""

import argparse
import csv
import json
import re
import sys
import unicodedata
from collections import defaultdict
from difflib import SequenceMatcher
from pathlib import Path
from xml.etree import ElementTree


POETRY_INDENT = {
    "indent1stline": 1, "indent1stlinered": 1,
    "indent1": 1, "indentred1": 1,
    "indent2": 2, "indentred2": 2,
}
# These passages use the same indentation classes for genealogical lists.
GENEALOGIES = {"Matthew": (1, 2, 16), "Luke": (3, 23, 38)}

# The BSB attaches "So that" to ἂν. The SBLGNT quotation starts at ὅπως.
REVIEWED_STARTS = {"ROM 3:4!15": "ROM 3:4!14"}
REF = re.compile(r"(\d?[A-Z]+) (\d+:\d+)!(\d+)")


def normalize(word):
    return "".join(
        char for char in unicodedata.normalize("NFD", word.casefold())
        if "GREEK" in unicodedata.name(char, "") and char.isalpha()
    )


def macula_verses(directory):
    verses = defaultdict(dict)
    files = sorted(directory.glob("[0-9][0-9]-*.xml"))
    if len(files) != 27:
        raise ValueError(f"Expected all 27 MACULA book XML files in {directory}")
    for path in files:
        for _, element in ElementTree.iterparse(path, events=("end",)):
            if element.tag == "w":
                ref = element.get("ref", "")
                match = REF.fullmatch(ref)
                if match:
                    book, verse, index = match.groups()
                    word = normalize(element.text or "")
                    xml_id = element.get("{http://www.w3.org/XML/1998/namespace}id")
                    if word and xml_id:
                        verses[book, verse][xml_id] = (int(index), word, ref)
            element.clear()
    return {key: [value for _, value in sorted(words.items())] for key, words in verses.items()}


def berean_verses(path):
    verses = defaultdict(list)
    with path.open(encoding="utf-8-sig", newline="") as table:
        rows = csv.DictReader(table, delimiter="\t", quoting=csv.QUOTE_NONE)
        verse = None
        for row in rows:
            if row["Language"] != "Greek":
                continue
            verse = row["VerseId"] or verse
            if verse:
                verses[verse].append((
                    int(row["Greek Sort"]),
                    normalize(row["WLC / Nestle Base TR RP WH NE NA SBL"]),
                    re.findall(r"<p class=\|([^|]+)\|>", row["Par"]),
                ))
    return verses


def align_verse(rows, greek_words, boundaries):
    # The BSB file follows English word order. Greek Sort restores Greek order.
    # A line break is portable only when the words on both sides are still
    # separated in that order. Rows with blank Greek text are placeholders.
    ordered = [word for _, word in sorted((rank, word) for rank, word, _ in rows if word)]
    words = [word for _, word, _ in greek_words]
    matching = SequenceMatcher(None, ordered, words, autojunk=False).get_matching_blocks()
    greek_indices = {
        block.a + offset: block.b + offset
        for block in matching for offset in range(block.size)
    }

    hits = []
    for offset, _ in boundaries:
        left = [rank for rank, word, _ in rows[:offset] if word]
        right = [rank for rank, word, _ in rows[offset:] if word]
        if not right or (left and max(left) >= min(right)):
            hits.append((None, "English line crosses Greek word order"))
            continue
        if not greek_words:
            hits.append((None, "Verse absent from MACULA"))
            continue
        # A verse start has a canonical anchor even when the editions differ.
        # Inside a verse, both neighbors must survive and remain adjacent.
        index = greek_indices.get(len(left)) if left else 0
        previous = greek_indices.get(len(left) - 1)
        if index is None or (left and previous != index - 1):
            hits.append((None, "Greek editions differ at the line break"))
            continue
        hits.append((greek_words[index][2], None))
    return hits


def generate(berean, macula):
    book_codes = dict(zip(
        ("Matthew|Mark|Luke|John|Acts|Romans|1 Corinthians|2 Corinthians|Galatians|"
         "Ephesians|Philippians|Colossians|1 Thessalonians|2 Thessalonians|1 Timothy|"
         "2 Timothy|Titus|Philemon|Hebrews|James|1 Peter|2 Peter|1 John|2 John|"
         "3 John|Jude|Revelation").split("|"),
        "MAT MRK LUK JHN ACT ROM 1CO 2CO GAL EPH PHP COL 1TH 2TH 1TI 2TI TIT PHM HEB JAS 1PE 2PE 1JN 2JN 3JN JUD REV".split(),
    ))
    review = json.loads(Path(__file__).with_name("nt-poetry-review.json").read_text())
    result = {}
    rejected = 0
    in_poetry = False
    previous_book = None
    for passage, rows in berean.items():
        name, verse = passage.rsplit(" ", 1)
        if name != previous_book:
            in_poetry = False
            previous_book = name
        chapter, verse_num = map(int, verse.split(":"))
        genealogy = GENEALOGIES.get(name)
        if genealogy and chapter == genealogy[0] and genealogy[1] <= verse_num <= genealogy[2]:
            continue
        boundaries = []
        for offset, (_, _, classes) in enumerate(rows):
            for paragraph in classes:
                indent = POETRY_INDENT.get(paragraph, 0)
                if indent or in_poetry:
                    boundaries.append((offset, indent))
                in_poetry = bool(indent)
        if not boundaries:
            continue
        words = macula.get((book_codes[name], verse), ())
        for (offset, indent), (ref, error) in zip(boundaries, align_verse(rows, words, boundaries)):
            decision = review.get(f"{passage}@{rows[offset][0]}")
            if decision and decision["ref"]:
                ref = decision["ref"]
                if ref not in {word_ref for _, _, word_ref in words}:
                    raise ValueError(f"Reviewed NT boundary absent from MACULA: {ref}")
            if ref:
                result[REVIEWED_STARTS.get(ref, ref)] = indent
            else:
                print(f"{passage} (indent {indent}): {error}", file=sys.stderr)
                rejected += 1
    print(f"{len(result)} mapped boundaries, {rejected} skipped", file=sys.stderr)
    return result


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("tables", type=Path)
    parser.add_argument("lowfat", type=Path)
    args = parser.parse_args()
    layout = generate(berean_verses(args.tables), macula_verses(args.lowfat))
    print(json.dumps(layout, indent=2))
