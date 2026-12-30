"""Read-only, local GPL-3.0 Wong comparison witness. Never apply text automatically."""
from hashlib import sha256
import json
from pathlib import Path
import re

REVISION = "1d3efc3c63bd384a4f3f07ed37eef54b0d45ac33"
READER_REVISION = "eb81494731fd632f582c4b94634127bdbd596b43"
CACHE = Path(".generate-cache/lxx-syntax")
FILES = {
    "00-Swete_versification.csv": "39f71aabe259e3878a6d98df02f56eca8d62b1712491601f3812c81c9a1d3c6b",
    "01-Swete_word_with_punctuations.csv": "5cdeb6c993ff2883485b5c2006340bfd711a5d67b84f59aafac4e1caa4f6fbf4",
    "02-Swete_word_without_punctuations.csv": "af521f944c339976e0a4ddc0d77e4ab0098f95ee4214ab98e175b8e88f9433f4",
    "03-Swete_SBL_transliterations.csv": "20bb72ff6a85c3002429ef198c1255d7ac38b08639b2abfd20cc31d0841fe27a",
    "LICENSE": "589ed823e9a84c56feb95ac58e7cf384626b9cbf4fda2a907bc36e103de1bad2",
    "README.md": "52a5585fed31e912cceeb80b32e04231b0679e79503ce81bc870cf7a955a8a40",
    "info_non-Greek_characters.csv": "fcff9cae92a70fbf9f85f3cd9f1f83fb1d8b5bfc1b987e88e5269d53d0412940",
}
# Conservative work-level crosswalk. Other witnesses require edition and
# versification review before enabling. Matching labels alone are insufficient.
COMPATIBLE = dict(zip(
    "010 036 037 038 039 040 041 042 043 044 045 046 047".split(),
    "Rut Hos Amo Mic Joe Oba Jon Nah Hab Zep Hag Zec Mal".split(),
))


def _rows(path):
    with path.open(encoding="utf-8", newline="") as stream:
        for line in stream:
            fields = line.rstrip("\r\n").split("\t", 1)
            if len(fields) != 2 or not fields[0].isdigit():
                raise ValueError(f"Invalid row in {path.name}")
            yield int(fields[0]), fields[1]


def _witness(root):
    folder = root / CACHE / "wong"
    head = (folder / ".git/HEAD").read_text().strip()
    if head.startswith("ref: "):
        ref = head[5:]
        if not re.fullmatch(r"refs/heads/[\w./-]+", ref) or ".." in ref:
            raise ValueError("Invalid Wong ref")
        head = (folder / ".git" / ref).read_text().strip()
    if head != REVISION:
        raise ValueError("Unexpected Wong revision")
    for name, digest in FILES.items():
        if sha256((folder / name).read_bytes()).hexdigest() != digest:
            raise ValueError(f"Wong SHA256 mismatch: {name}")
    words = []
    for name in list(FILES)[1:4]:
        count = 0
        for count, (word_id, word) in enumerate(_rows(folder / name), 1):
            if word_id != count:
                raise ValueError(f"Invalid word ID in {name}")
            if name.startswith("01-"):
                words.append(word)
        if count != 609522:
            raise ValueError(f"Unexpected word count in {name}")
    starts = list(_rows(folder / "00-Swete_versification.csv"))
    if len(starts) != 30533 or starts[0][0] != 1:
        raise ValueError("Unexpected versification size")
    verses, uncertain = {}, set()
    for i, (start, label) in enumerate(starts):
        end = starts[i + 1][0] if i + 1 < len(starts) else len(words) + 1
        if not 1 <= start < end <= len(words) + 1:
            raise ValueError("Invalid verse word range")
        match = re.fullmatch(r"([A-Za-z0-9]+)\.(\d+:\d+[a-z]?)", label)
        if not match:
            uncertain.add(label)
            continue
        key = (match[1], match[2])
        if not all(words[start - 1:end - 1]):
            uncertain.add(label)
        if key in verses:
            uncertain.add(label)
        verses[key] = " ".join(words[start - 1:end - 1])
    return verses, uncertain


def inspect(root):
    """Return (compatible shared verse maps, separate coverage/uncertainty report)."""
    root = Path(root)
    witness, ambiguous = _witness(root)
    result, report = {}, {}
    exports = sorted((root / CACHE / "swete").glob("*.json"))
    if len(exports) != 57:
        raise ValueError("Expected 57 reader exports")
    for path in exports:
        data = json.loads(path.read_text())
        work = data["work"]
        if path.stem != work or data["revision"] != READER_REVISION:
            raise ValueError(f"Unexpected reader identity: {path.name}")
        source = root / data["path"]
        if not source.exists():
            source = root / ".generate-cache/swete" / READER_REVISION / data["path"]
        if sha256(source.read_bytes()).hexdigest() != data["sha256"]:
            raise ValueError(f"Reader SHA256 mismatch: {work}")
        code = COMPATIBLE.get(work)
        base = data["base"]
        if not code:
            report[work] = {"status": "edition or numbering unverified", "reader": len(base)}
            continue
        candidates = {label: text for (book, label), text in witness.items() if book == code}
        blocked = set(data.get("duplicates", {}))
        blocked.update(label for label in candidates if f"{code}.{label}" in ambiguous)
        shared = (base.keys() & candidates.keys()) - blocked
        result[work] = {label: candidates[label] for label in sorted(shared)}
        report[work] = dict(status="comparison only", reader=len(base),
                            witness=len(candidates), shared=len(shared),
                            reader_only=sorted(base.keys() - candidates.keys()),
                            witness_only=sorted(candidates.keys() - base.keys()),
                            withheld=sorted(blocked & (base.keys() | candidates.keys())),
                            protected=sorted(data.get("protectedVerses", [])))
    return result, report


def load(root):
    """Return work -> reader verse label -> Wong text, for eligible shared labels."""
    return inspect(root)[0]
