"""Read-only access to pinned Jasinski DONE files. No network or git operations."""
from collections import Counter
from hashlib import sha256
from pathlib import Path
import json
import re

REVISION = "b54817435e4de153d045fd418385843b1bc716fa"
CACHE = Path(".generate-cache/lxx-syntax/jasinski/texts/DONE")
# Same numbered Swete work and edition only. Esther and Psalms have incompatible
# segmentation/numbering. Daniel OG and Susanna Th are distinct witnesses.
SAFE = frozenset("010 036 037 038 039 040 041 042 043 044 045 046 047 055 056 058".split())
# PINNED is generated from the locally checked-out revision.
PINNED = {}
PINNED = {
    '10.Ruth.txt': '29fef01195f589104763c02e1ce9c93b730324deff49fad7427190bef9aaf1c2',
    '19.Esther.txt': '20f57cc75c8af91df810b5354638d6b82212f4b1d831de62b056568dd2902fe9',
    '27.Psalmi.txt': 'de4b194b9e73046eaec895ebab0cc488ad3f9d79709f8a0c90f9de3996b1d671',
    '36.Osee.txt': 'c92f0593903aad5656d5a572ee6197768e9688d3119b16faee31883a79502091',
    '37.Amos.txt': '54280b18a91b51dce675d4834ffdfa87a78ea85d24c60172f4b8f50ee9239177',
    '38.Michaeas.txt': '8fb80733dee7db11af8283ae79bdaa7d6dbc17c18e5ae7947d7f5a14441be3e6',
    '39.Joel.txt': '4a307a4925e20df1ffea41edd4c2e1879db64e77d21738daf475fc70c620188c',
    '40.Abdias.txt': 'fc55ab0999cda58d8a649e3ed8bcb584e307816f6656ddb518b46eb548e88f1b',
    '41.Jonas.txt': '87a6f62b5b692fdb5309a67065b5fa5370d69542aea4fe3646689ed478fb0fab',
    '42.Nahum.txt': 'c79411c49fec0a81c18b898b6abd62a8026214c7037b83deccd60bc004f61e8e',
    '43.Habacuc.txt': '0914d07b902894a338e5d74a35ccfc066999c1d31a2331a01f8f8d1ef3b602a2',
    '44.Sophonias.txt': '21354accc362180319d608b887f963b61599e18648db0f24c8d8811544941def',
    '45.Aggaeus.txt': '0ffa1d13fe5f90065c517ecb1459b60aab65b571f2aef9a270f68b7b6eeb7fc4',
    '46.Zacharias.txt': '38a1d6d0efead9f8443b047c8956dce187e83b2df039ab6cb5028f2e013c9aeb',
    '47.Malachias.txt': 'af7bc0e2970f69bf37423c1cb73c8f04562439797d37e8b1dec3289a4ae6697b',
    '55.Susanna_(Theodotionis_versio).txt': '5717ca5c89637e3be5988bc4483a150b91442c2c6ec8b8610c4a62f098f035c6',
    '56.Daniel_(translatio_Graeca).txt': '1793d479c00cfe3eef13003f3cbe32c1e91410a530ed64442d12fda9d8fcf6ee',
    '58.Bel_et_Draco_(translatio_Graeca).txt': '419315b3e1ab562c44d6d67a58eb52a8d9b41b272fa9ae2d8489d611404fb5e4',
}

LINE = re.compile(r"^(\d+)\.([A-Za-z0-9]+)\.(\d+[a-z]*|\d+-\d+)\s+(.+)$")


def parse(text, work):
    """Return exact verse labels and diagnostics; discard duplicate labels."""
    verses, duplicates, issues = {}, set(), Counter()
    for line in text.splitlines():
        if not line.strip():
            continue
        m = LINE.fullmatch(line.strip())
        if not m or int(m[1]) != int(work):
            issues["unparsed"] += 1
            continue
        chapter, verse, value = m[2], m[3], m[4]
        if "-" in verse:
            issues["range"] += 1
            continue
        key = chapter + ":" + verse
        if key in verses or key in duplicates:
            verses.pop(key, None)
            duplicates.add(key)
            issues["duplicate"] += 1
        else:
            verses[key] = value
    return verses, issues


def _read(root):
    result = {}
    for name, digest in PINNED.items():
        path = root / CACHE / name
        data = path.read_bytes()
        if sha256(data).hexdigest() != digest:
            raise ValueError(f"Unpinned Jasinski file: {path}")
        work = f"{int(name.split('.')[0]):03d}"
        result[work] = parse(data.decode("utf-8-sig"), work)
    return result


def load(root: Path) -> dict:
    """Return work -> native verse label -> diplomatic Greek for safe works.

    No normalization of Greek or labels. Lettered chapters and ranges are
    withheld. Numeric labels alone do not establish textual equivalence.
    """
    return {
        work: {key: value for key, value in verses.items()
               if re.fullmatch(r"\d+:\d+[a-z]*", key)}
        for work, (verses, _) in _read(root).items() if work in SAFE
    }


def reader_inventory(root):
    """Read manifest seed metadata without executing TypeScript."""
    source = (root / "src/io/lxxManifest.ts").read_text()
    entries = []
    for block in source.split("entry({")[1:]:
        work = re.search(r"\bwork:\s*(?:'([0-9]+)'|null)", block)
        name = re.search(r"\bname:\s*'([^']+)'", block)
        book = re.search(r"\bbookNum:\s*(\d+)", block)
        if not work or not name:
            continue
        entries.append((work[1], name[1], int(book[1]) if book else None))
    return entries


def coverage(root):
    """Inventory all manifest entries, including null-work and absent witnesses."""
    data = _read(root)
    rows = []
    for work, name, book in reader_inventory(root):
        verses, issues = data.get(work, ({}, {}))
        extracted = root / ".generate-cache/lxx-syntax/extracted" / f"{work}.json"
        keys = set(json.loads(extracted.read_text())["verses"]) if work and extracted.exists() else None
        usable = {k for k in verses if re.fullmatch(r"\d+:\d+[a-z]*", k)} if work in SAFE else set()
        rows.append(dict(work=work, name=name, book=book,
                         done=work in data, safe=work in SAFE,
                         parsed=len(verses), issues=dict(issues),
                         reader_keys=len(keys) if keys is not None else None,
                         shared=len(usable & keys) if keys is not None else None,
                         reader_only=len(keys - usable) if keys is not None else None,
                         witness_only=len(usable - keys) if keys is not None else None))
    return rows


if __name__ == "__main__":
    import argparse
    parser = argparse.ArgumentParser()
    parser.add_argument("root", type=Path)
    print(json.dumps(coverage(parser.parse_args().root), ensure_ascii=False, indent=2))
