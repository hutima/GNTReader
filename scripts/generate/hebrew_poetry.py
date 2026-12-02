"""Project BSB poetry onto WLC Hebrew word references.

python3 scripts/generate/hebrew_poetry.py bsb_tables.tsv macula-hebrew/WLC/lowfat
The alignment uses whole books to accommodate Hebrew/English verse numbering.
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
from poetry import POETRY_INDENT

BOOKS = dict(zip(
    ("Genesis|Exodus|Leviticus|Numbers|Deuteronomy|Joshua|Judges|Ruth|1 Samuel|"
     "2 Samuel|1 Kings|2 Kings|1 Chronicles|2 Chronicles|Ezra|Nehemiah|Esther|Job|"
     "Psalm|Proverbs|Ecclesiastes|Song of Solomon|Isaiah|Jeremiah|Lamentations|"
     "Ezekiel|Daniel|Hosea|Joel|Amos|Obadiah|Jonah|Micah|Nahum|Habakkuk|"
     "Zephaniah|Haggai|Zechariah|Malachi").split("|"),
    "GEN EXO LEV NUM DEU JOS JDG RUT 1SA 2SA 1KI 2KI 1CH 2CH EZR NEH EST JOB PSA PRO ECC SNG ISA JER LAM EZK DAN HOS JOL AMO OBA JON MIC NAM HAB ZEP HAG ZEC MAL".split(),
))


def normalize(word):
    # BSB appends WLC open/closed paragraph marks after the verse punctuation.
    word = re.sub(r"׃\s*[פס]$", "", word)
    return "".join(char for char in unicodedata.normalize("NFD", word)
                   if "\u05d0" <= char <= "\u05ea")


def read_macula(directory):
    books = defaultdict(list)
    files = sorted(directory.glob("[0-9][0-9]-*-lowfat.xml"))
    if len(files) != 929:
        raise ValueError(f"Expected 929 WLC chapter files, found {len(files)}")
    for path in files:
        words = {}
        for _, element in ElementTree.iterparse(path, events=("end",)):
            if element.tag == "w":
                xml_id = element.get("{http://www.w3.org/XML/1998/namespace}id")
                ref = element.get("ref")
                if xml_id and ref:
                    words[xml_id] = (ref, normalize(element.text or ""))
            element.clear()
        joined = {}
        for _, (ref, word) in sorted(words.items()):
            joined[ref] = joined.get(ref, "") + word
        for ref, word in joined.items():
            if word:
                books[ref.split()[0]].append((ref, word))
    return books


def read_berean(path):
    books = defaultdict(list)
    with path.open(encoding="utf-8-sig", newline="") as table:
        passage = None
        for row in csv.DictReader(table, delimiter="\t", quoting=csv.QUOTE_NONE):
            if row["Language"] not in ("Hebrew", "Aramaic"):
                continue
            passage = row["VerseId"] or passage
            name = passage.rsplit(" ", 1)[0]
            books[BOOKS[name]].append((
                passage, float(row["Heb Sort"]),
                normalize(row["WLC / Nestle Base TR RP WH NE NA SBL"]),
                re.findall(r"<p class=\|([^|]+)\|>", row["Par"]),
            ))
    return books


def generate(berean, macula):
    review = json.loads(Path(__file__).with_name("ot-poetry-review.json").read_text())
    result = {}
    skipped = 0
    for book, rows in berean.items():
        ordered = sorted((rank, word) for _, rank, word, _ in rows if word)
        words = macula[book]
        word_refs = {ref for ref, _ in words}
        matches = SequenceMatcher(None, [word for _, word in ordered],
                                  [word for _, word in words], autojunk=False).get_matching_blocks()
        indices = {ordered[block.a + offset][0]: block.b + offset
                   for block in matches for offset in range(block.size)}
        verse_rows = defaultdict(list)
        for row in rows:
            verse_rows[row[0]].append(row)
        poetic = False
        for passage, verse in verse_rows.items():
            for offset, (_, rank, _, classes) in enumerate(verse):
                for paragraph in classes:
                    indent = POETRY_INDENT.get(paragraph, 0)
                    # Selah is a separate line within a poem.
                    if paragraph == "selah" and poetic:
                        indent = 2
                    needs_break = bool(indent) or poetic
                    poetic = bool(indent)
                    if not needs_break:
                        continue
                    decision = review.get(f"{passage}@{rank:.15g}")
                    if decision and decision["ref"]:
                        ref = decision["ref"]
                        if ref not in word_refs:
                            raise ValueError(f"Reviewed OT boundary absent from MACULA: {ref}")
                        result[ref] = indent
                        continue
                    left = [rank for _, rank, word, _ in verse[:offset] if word]
                    right = [rank for _, rank, word, _ in verse[offset:] if word]
                    crossed = not right or (left and max(left) >= min(right))
                    index = indices.get(min(right)) if right else None
                    if crossed or index is None:
                        print(f"{passage} (indent {indent}): ambiguous word alignment", file=sys.stderr)
                        skipped += 1
                        continue
                    # Confirm the preceding word maps next to this one inside a verse.
                    if left and indices.get(max(left)) != index - 1:
                        print(f"{passage} (indent {indent}): boundary differs in WLC", file=sys.stderr)
                        skipped += 1
                        continue
                    result[words[index][0]] = indent
        print(f"{book}: {len(indices)} of {len(words)} Hebrew words matched", file=sys.stderr)
    print(f"{len(result)} mapped boundaries, {skipped} skipped", file=sys.stderr)
    return result


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("tables", type=Path)
    parser.add_argument("lowfat", type=Path)
    args = parser.parse_args()
    print(json.dumps(generate(read_berean(args.tables), read_macula(args.lowfat)), indent=2))
