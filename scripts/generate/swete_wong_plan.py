"""Deterministic Wong-first Swete comparison and correction planner.

Extends swete_repairs.py's sequential exact-context safety model using pinned
local Wong (LXX-Swete-1930) as primary comparison witness, supplemented by
pinned Jasinski (LXX-Swete) where available and verified.

Licensing hygiene:
- Output plans under .generate-cache/lxx-syntax/swete-plans/ are local only.
- Never commit Wong text or swete-plans outputs to tracked repository files.
"""
from __future__ import annotations

import argparse
from collections import Counter
from difflib import SequenceMatcher
import json
from pathlib import Path
import re
import sys
import unicodedata as ud

if str(Path(__file__).resolve().parent) not in sys.path:
    sys.path.insert(0, str(Path(__file__).resolve().parent))

import swete_align
import swete_audit
import swete_inventory
import swete_repairs
import swete_sources

APOSTROPHES = "'’ʼ᾿᾽‛‘"
APOSTROPHE_TRANS = str.maketrans({c: "'" for c in APOSTROPHES})
BREATH_CHARS = "᾿῾"
BREATH_MAP = {"᾿": "\u0313", "῾": "\u0314", "᾽": "\u0313", "’": "\u0313", "ʼ": "\u0313"}
SUPERSCRIPTS = set("⁰¹²³⁴⁵⁶⁷⁸⁹")
PROCLITICS = frozenset({
    "ο", "η", "οι", "αι", "ει", "ως", "ου", "ουκ", "ουχ", "εν", "εις", "εκ", "εξ",
})
GREEK_VOWELS = set("αεηιουω")
GREEK_DIPHTHONGS = frozenset({"αι", "ει", "οι", "υι", "αυ", "ευ", "ου", "ηυ"})
CRASIS_PREFIXES = ("κ", "τ", "π", "θ", "μ", "δ", "χ", "προ", "ω", "ου", "μη", "και", "εγω")


def normalize_apostrophes(text: str) -> str:
    return ud.normalize("NFC", text).translate(APOSTROPHE_TRANS)


def word_spans(text: str) -> list[tuple[int, int, str]]:
    """Return (start, end, word) spans including leading spacing-breathings, excluding (1) markers."""
    out: list[tuple[int, int, str]] = []
    i = 0
    n = len(text)
    while i < n:
        ch = text[i]
        start = i
        if ch in BREATH_CHARS or ch == "᾽":
            j = i + 1
            while j < n and text[j].isspace():
                j += 1
            if (
                j < n
                and strip_diacritics(text[j]) in (GREEK_VOWELS | {"ρ"})
                and (ch in BREATH_CHARS or j == i + 1)
                and "\u0313" not in ud.normalize("NFD", text[j])
                and "\u0314" not in ud.normalize("NFD", text[j])
            ):
                i = j
            else:
                i += 1
                continue
        elif ud.category(ch)[0] not in "LMN":
            i += 1
            continue
        while i < n and ud.category(text[i])[0] in "LMN":
            i += 1
        if i < n and text[i] in APOSTROPHES:
            i += 1
        token = text[start:i]
        if start > 0 and i < n and text[start - 1] == "(" and text[i] == ")" and token.isdigit():
            continue
        out.append((start, i, token))
    return out


def strip_diacritics(text: str) -> str:
    """Strip combining marks (including iota subscript) before casefolding."""
    nfd = ud.normalize("NFD", text)
    stripped = "".join(c for c in nfd if ud.category(c) != "Mn")
    return stripped.casefold()


def strip_diacritics_keep_subscript(text: str) -> str:
    """Casefold first so iota subscript becomes iota, preserving dative distinctions."""
    nfd = ud.normalize("NFD", text.casefold())
    return "".join(c for c in nfd if ud.category(c) != "Mn")


def plain_key(word: str) -> str:
    cleaned = normalize_apostrophes(word).rstrip("'")
    return strip_diacritics_keep_subscript(cleaned)


def accented_key(word: str) -> str:
    return normalize_apostrophes(word).rstrip("'")


def fold_acute_grave(text: str) -> str:
    return ud.normalize("NFC", ud.normalize("NFD", text).replace("\u0300", "\u0301"))


def fold_spacing_breathing(text: str) -> str:
    """Fold spacing breathings/apostrophes before Greek vowels into combining breathings."""
    text = ud.normalize("NFC", text)
    out: list[str] = []
    i = 0
    n = len(text)
    while i < n:
        c = text[i]
        if c in BREATH_MAP:
            j = i + 1
            while j < n and text[j].isspace():
                j += 1
            if j < n and strip_diacritics(text[j]) in (GREEK_VOWELS | {"ρ"}):
                out.append(text[j] + BREATH_MAP[c])
                i = j + 1
                continue
        out.append(c)
        i += 1
    return ud.normalize("NFC", "".join(out))


def has_non_greek_alpha(text: str) -> bool:
    for c in text:
        if c in APOSTROPHES:
            continue
        if c.isalpha() and "GREEK" not in ud.name(c, ""):
            return True
    return False


def has_digit_or_damage_char(text: str) -> bool:
    return any(
        c == "\ufffd"
        or ud.category(c) == "Co"
        or c.isdigit()
        or c in SUPERSCRIPTS
        or c == "?"
        for c in text
    )


def count_syllable_nuclei(plain_greek: str) -> int:
    count = 0
    i = 0
    while i < len(plain_greek):
        if plain_greek[i] in GREEK_VOWELS:
            if i + 1 < len(plain_greek) and plain_greek[i:i + 2] in GREEK_DIPHTHONGS:
                i += 2
            else:
                i += 1
            count += 1
        else:
            i += 1
    return count


def is_clean_greek_word(word: str) -> bool:
    """Return True if word is orthographically plausible polytonic Greek."""
    if not word:
        return False
    word = fold_spacing_breathing(word)
    if has_digit_or_damage_char(word) or has_non_greek_alpha(word):
        return False
    core = word.rstrip(APOSTROPHES)
    if not core:
        return False
    if any(not (c.isalpha() and "GREEK" in ud.name(c, "")) for c in core):
        return False
    # Mixed uppercase after index 0 (unless all-caps).
    if any(c.isupper() for c in core[1:]) and not core.isupper():
        return False
    nfd = ud.normalize("NFD", core)
    # Combining dot below (editorial uncertainty mark) or unusual combining marks
    if "\u0323" in nfd:
        return False
    accents = sum(1 for c in nfd if c in ("\u0300", "\u0301", "\u0342"))
    breathings = sum(1 for c in nfd if c in ("\u0313", "\u0314"))
    if accents > 2 or breathings > 1:
        return False
    p = strip_diacritics(core)
    if accents == 2 and count_syllable_nuclei(p) < 3:
        return False
    cf = ud.normalize("NFC", core).casefold()
    # Impossible Greek OCR letter sequences
    if re.search(r"(υυ|ωυ$|ηυ$|ιυ$|αυυ|ουυ|εωυ|οιυ|ειυ|αιυ)", p):
        return False
    # Accent on first vowel of αυ/ευ/ου without diaeresis on υ (e.g. τὸυ, ἐὰυ, μὲυ)
    if re.search(r"[αεηο][\u0313\u0314]?[\u0300\u0301\u0342]υ(?!\u0308)", ud.normalize("NFD", core.casefold())):
        return False
    # Breathing on the first vowel of αυ/ευ/ου followed by consonant (e.g. ἀυτός, ἐυ)
    if re.search(r"[ἀἐὀἁἑὁ]υ(?:[^αεηιουω]|$)", cf):
        return False
    if re.search(r"[ἀἐὀἁἑὁ]ι(?:[^αεηιουω]|$)", cf):
        return False
    # Common OCR-garbled starts
    if cf.startswith(("ιι", "όο", "ὸο", "ὸα", "ὸι", "ὸυ", "ὸε", "ὸη", "ὸω", "κοὶ", "κμὶ", "υῦν", "σπερ")):
        return False
    # Breathing marks are valid only on initial vowel/diphthong, ῥ/ῤ, or crasis smooth breathing
    for idx in range(1, len(core)):
        ch_nfd = ud.normalize("NFD", core[idx])
        has_smooth = "\u0313" in ch_nfd
        has_rough = "\u0314" in ch_nfd
        if not has_smooth and not has_rough:
            continue
        if core[idx].casefold() in ("ῥ", "ῤ"):
            continue
        if idx == 1 and p[:2] in GREEK_DIPHTHONGS:
            continue
        if has_rough:
            return False
        # Medial smooth breathing only valid on crasis or vowel+vowel
        prev = strip_diacritics(core[idx - 1])
        if prev not in GREEK_VOWELS:
            prefix = p[:idx]
            if not any(prefix.endswith(cp) for cp in CRASIS_PREFIXES):
                return False
    # Vowel-initial Greek word (non-all-caps) missing a breathing mark
    if not core.isupper() and p and p[0] in GREEK_VOWELS:
        first_two_nfd = ud.normalize("NFD", core[:2])
        if "\u0313" not in first_two_nfd and "\u0314" not in first_two_nfd:
            return False
    # Polysyllabic or core function word missing any accent
    if not core.isupper() and accents == 0 and p not in PROCLITICS:
        if p in (
            "δε", "και", "γαρ", "μεν", "νυν", "ουν", "οτι", "αλλα",
            "επι", "υπερ", "περι", "κατα", "μετα", "παρα", "προ", "προς",
            "δια", "υπο", "απο", "αντι", "εαν", "ινα", "μη", "σοι", "μοι",
            "σε", "με", "σου", "μου", "η",
        ):
            return False
        if count_syllable_nuclei(p) >= 2:
            return False
    return True


def is_editorial_only(before: str, after: str, allow_allcaps_target: bool = True) -> str | None:
    """Return editorial subtype if difference is purely editorial/typographic, else None."""
    if not before and not after:
        return "punctuation"
    if ud.normalize("NFC", before) == ud.normalize("NFC", after):
        return "typography"
    b_sb = normalize_apostrophes(fold_spacing_breathing(before))
    a_sb = normalize_apostrophes(fold_spacing_breathing(after))
    if b_sb == a_sb:
        if normalize_apostrophes(before) != before or normalize_apostrophes(after) != after:
            return "apostrophe_elision"
        return "spacing_breathing"
    b_words = [accented_key(w) for _, _, w in word_spans(b_sb)]
    a_words = [accented_key(w) for _, _, w in word_spans(a_sb)]
    if b_words == a_words:
        if normalize_apostrophes(before) != before or normalize_apostrophes(after) != after:
            return "apostrophe_elision"
        return "punctuation"
    if not has_non_greek_alpha(before) and not has_digit_or_damage_char(before):
        if [w.casefold() for w in b_words] == [w.casefold() for w in a_words]:
            return "capitalization"
        if allow_allcaps_target and a_words and all(w.isupper() and len(w) > 1 for w in a_words):
            if [strip_diacritics(w) for w in b_words] == [strip_diacritics(w) for w in a_words]:
                return "capitalization"
        if fold_spacing_breathing(before).casefold() == fold_spacing_breathing(after).casefold():
            return "capitalization"
    return None


def is_grave_acute_only(before: str, after: str) -> bool:
    if has_non_greek_alpha(before) or has_digit_or_damage_char(before):
        return False
    b = fold_acute_grave(normalize_apostrophes(before)).casefold()
    a = fold_acute_grave(normalize_apostrophes(after)).casefold()
    return b == a


def is_obvious_ocr_damage(reader_tok: str, witness_tok: str) -> bool:
    """True when reader_tok is demonstrably defective Greek and witness_tok is clean Greek."""
    if not is_clean_greek_word(witness_tok):
        return False
    if not is_clean_greek_word(reader_tok):
        return True
    # Also detect classic OCR alpha/omicron intrusion before omega (e.g. πρόσαωπον, ἀνθρώπαων, σπλάγχνοων)
    rp = strip_diacritics(reader_tok)
    wp = strip_diacritics(witness_tok)
    if len(rp) >= 6 and len(rp) == len(wp) + 1:
        for seq in ("αω", "οω"):
            if seq in rp and rp.replace(seq, "ω", 1) == wp:
                return True
    return False


def is_glued_duplication(reader_tok: str, witness_tok: str) -> bool:
    """True for intra-word OCR duplication like διότιδιότι -> διότι or κακοῖςκοῖς -> κακοῖς."""
    if has_digit_or_damage_char(reader_tok) or has_non_greek_alpha(reader_tok):
        return False
    rp = strip_diacritics(reader_tok)
    wp = strip_diacritics(witness_tok)
    if len(wp) < 3 or len(rp) <= len(wp) + 1:
        return False
    if rp == wp + wp:
        return True
    if rp.endswith(wp):
        extra = rp[:-len(wp)]
        return len(extra) >= 2 and (wp.startswith(extra) or wp.endswith(extra))
    if rp.startswith(wp):
        extra = rp[len(wp):]
        return len(extra) >= 2 and (wp.startswith(extra) or wp.endswith(extra))
    return False


def token_similarity(a: str, b: str) -> float:
    return SequenceMatcher(None, strip_diacritics(a), strip_diacritics(b), autojunk=False).ratio()


def token_dice(a_text: str, b_text: str) -> float:
    a_set = {plain_key(w) for _, _, w in word_spans(a_text) if plain_key(w)}
    b_set = {plain_key(w) for _, _, w in word_spans(b_text) if plain_key(w)}
    if not a_set or not b_set:
        return 0.0
    return 2 * len(a_set & b_set) / (len(a_set) + len(b_set))


def snippet_around(text: str, start: int, end: int, radius: int = 32) -> str:
    lo = max(0, start - radius)
    hi = min(len(text), end + radius)
    while lo > 0 and not text[lo - 1].isspace():
        lo -= 1
    while hi < len(text) and not text[hi].isspace():
        hi += 1
    prefix = "…" if lo > 0 else ""
    suffix = "…" if hi < len(text) else ""
    return f"{prefix}{text[lo:hi]}{suffix}"


def anchor_edit(text: str, start: int, end: int, replacement: str) -> list[str] | None:
    """Expand character edit [start:end] -> replacement to a unique exact context pair."""
    spans = word_spans(text)
    left = [a for a, _, _ in spans if a < start]
    right = [b for _, b, _ in spans if b > end]
    direct = text[start:end]
    if direct and len(swete_repairs.positions(text, direct)) == 1:
        if not any(a < start < b or a < end < b for a, b, _ in spans):
            return [direct, replacement]
    for radius in range(1, len(spans) + 2):
        lo = left[-radius] if len(left) >= radius else 0
        hi = right[radius - 1] if len(right) >= radius else len(text)
        before = text[lo:hi]
        if len(swete_repairs.positions(text, before)) == 1:
            return [before, text[lo:start] + replacement + text[end:hi]]
    return None


def strip_wong_prefix(label: str) -> str:
    return label.split(".", 1)[1] if "." in label else label


def check_audit_freshness(export: dict, audit: dict | None) -> bool:
    """Return True if audit is stale or missing relative to export."""
    if not audit:
        return True
    return (
        audit.get("sha256") != export.get("sha256")
        or audit.get("base") != export.get("base")
        or audit.get("protectedVerses") != export.get("protectedVerses")
        or audit.get("duplicates") != export.get("duplicates")
    )


def build_alignment(
    export: dict,
    wong_witness: dict[str, str],
    jasinski_witness: dict[str, str] | None,
    jasinski_safe: bool,
    audit_report: dict | None = None,
) -> tuple[dict[str, str], dict[str, str], list[dict], bool]:
    """Return (wong_aligned_by_verse, jasinski_aligned_by_verse, wong_gaps, audit_stale)."""
    audit_stale = check_audit_freshness(export, audit_report)
    if not audit_stale and audit_report is not None:
        sources = audit_report.get("sources", {})
        w_src = sources.get("wong", {})
        w_map = {v: wong_witness[lbl] for v, lbl in w_src.get("mapping", {}).items() if lbl in wong_witness}
        w_gaps = w_src.get("gaps", [])
        j_map = {}
        if jasinski_safe and jasinski_witness and "jasinski" in sources:
            j_map = {
                v: jasinski_witness[lbl]
                for v, lbl in sources["jasinski"].get("mapping", {}).items()
                if lbl in jasinski_witness
            }
        return w_map, j_map, w_gaps, False

    base = export["base"]
    duplicates = export.get("duplicates", {})
    safe_base = {k: v for k, v in base.items() if k not in duplicates}
    _, w_raw_map = swete_align.align(safe_base, wong_witness)
    w_map = {v: wong_witness[lbl] for v, lbl in w_raw_map.items()}
    w_gaps = swete_audit.gaps(safe_base, wong_witness, w_raw_map)
    j_map = {}
    if jasinski_safe and jasinski_witness:
        _, j_raw_map = swete_align.align(safe_base, jasinski_witness)
        j_map = {v: jasinski_witness[lbl] for v, lbl in j_raw_map.items()}
    return w_map, j_map, w_gaps, True


def detect_non_gaps_and_recover_aligned(
    export: dict,
    wong_witness: dict[str, str],
    w_map: dict[str, str],
    w_gaps: list[dict],
) -> tuple[dict[str, str], list[dict], list[dict]]:
    """Identify reordered non-gaps (004, 006, 057), recover same-label 1-to-1 verses, and filter duplicate gaps."""
    base = export["base"]
    duplicates = export.get("duplicates", {})
    non_gaps: list[dict] = []
    remaining_gaps: list[dict] = []

    gap_reader_labels: set[str] = set()
    gap_witness_by_short: dict[str, list[str]] = {}
    for g in w_gaps:
        for r in g["reader"]:
            if r not in duplicates:
                gap_reader_labels.add(r)
        for wl in g["witness"]:
            short = strip_wong_prefix(wl)
            gap_witness_by_short.setdefault(short, []).append(wl)

    recovered_labels: set[str] = set()
    for g in w_gaps:
        r_list = [r for r in g["reader"] if r not in duplicates]
        w_list = g["witness"]
        if len(r_list) == 1 and len(w_list) == 1 and strip_wong_prefix(w_list[0]) == r_list[0]:
            rv, wl = r_list[0], w_list[0]
            if token_dice(base[rv], wong_witness[wl]) >= 0.50:
                w_map[rv] = wong_witness[wl]
                recovered_labels.add(rv)
                continue
        if r_list and w_list and len(r_list) == len(w_list) and [strip_wong_prefix(x) for x in w_list] == r_list:
            if all(token_dice(base[rv], wong_witness[wl]) >= 0.65 for rv, wl in zip(r_list, w_list)):
                for rv, wl in zip(r_list, w_list):
                    w_map[rv] = wong_witness[wl]
                    recovered_labels.add(rv)
                continue
        remaining_gaps.append(g)

    reordered_reader: set[str] = set()
    reordered_witness: set[str] = set()
    for r in sorted(gap_reader_labels - recovered_labels, key=swete_repairs.verse_order):
        candidates = gap_witness_by_short.get(r, [])
        if len(candidates) == 1:
            wl = candidates[0]
            if token_dice(base[r], wong_witness[wl]) >= 0.50:
                w_map[r] = wong_witness[wl]
                reordered_reader.add(r)
                reordered_witness.add(wl)
                non_gaps.append({
                    "kind": "reordered_label_present",
                    "verse": r,
                    "witness_label": wl,
                    "note": "Verse present in both reader and witness in reordered position",
                })

    filtered_gaps: list[dict] = []
    for g in remaining_gaps:
        r_rem = [r for r in g["reader"] if r not in reordered_reader and r not in recovered_labels]
        w_rem = [wl for wl in g["witness"] if wl not in reordered_witness]
        if not r_rem and not w_rem:
            continue
        # Quarantine gaps whose witness labels hit a reader duplicate label (e.g. 030 7:30, 8:2, 8:17)
        if not r_rem and w_rem and any(strip_wong_prefix(wl) in duplicates for wl in w_rem):
            non_gaps.append({
                "kind": "duplicate_quarantine_gap",
                "verse": strip_wong_prefix(w_rem[0]),
                "witness_labels": w_rem,
                "note": "Witness gap corresponds to quarantined duplicate reader labels",
            })
            continue
        filtered_gaps.append({
            **g,
            "reader": r_rem,
            "witness": w_rem,
            "reader_text": {k: g["reader_text"][k] for k in r_rem if k in g["reader_text"]},
            "witness_text": {k: g["witness_text"][k] for k in w_rem if k in g["witness_text"]},
        })

    return w_map, filtered_gaps, non_gaps


def adjacent_boundary_contains(
    verse: str,
    verse_list: list[str],
    by_verse: dict[str, str],
    tokens_plain: list[str],
    side: str,
) -> bool:
    """Check if tokens_plain appear at the adjacent verse boundary (Rule 3)."""
    if not tokens_plain:
        return False
    try:
        idx = verse_list.index(verse)
    except ValueError:
        return False
    n = len(tokens_plain)
    if side == "start" and idx > 0:
        prev_v = verse_list[idx - 1]
        if prev_v in by_verse:
            prev_words = [plain_key(w) for _, _, w in word_spans(by_verse[prev_v])]
            if len(prev_words) >= n and prev_words[-n:] == tokens_plain:
                return True
    if side == "end" and idx + 1 < len(verse_list):
        next_v = verse_list[idx + 1]
        if next_v in by_verse:
            next_words = [plain_key(w) for _, _, w in word_spans(by_verse[next_v])]
            if len(next_words) >= n and next_words[:n] == tokens_plain:
                return True
    return False


def refine_hunks(opcodes: list[tuple[str, int, int, int, int]], r_plain: list[str], w_plain: list[str]) -> list[tuple[str, int, int, int, int]]:
    """Split equal runs into words and peel clear 1-to-1 ends without breaking split words."""
    hunks: list[tuple[str, int, int, int, int]] = []
    for tag, i, k, m, n in opcodes:
        if tag == "equal":
            for t in range(k - i):
                hunks.append(("equal", i + t, i + t + 1, m + t, m + t + 1))
        elif tag == "replace":
            while k - i > 1 and n - m > 1 and (k - i) != (n - m):
                # Do not peel if the head forms a split word (r[i]+r[i+1] == w[m]) or merged word
                head_is_split = (
                    i + 1 < k
                    and SequenceMatcher(None, r_plain[i] + r_plain[i + 1], w_plain[m], autojunk=False).ratio() >= 0.80
                )
                sim_head = SequenceMatcher(None, r_plain[i], w_plain[m], autojunk=False).ratio()
                if not head_is_split and sim_head >= 0.65:
                    hunks.append(("replace", i, i + 1, m, m + 1))
                    i += 1
                    m += 1
                else:
                    break
            tail_hunks: list[tuple[str, int, int, int, int]] = []
            while k - i > 1 and n - m > 1 and (k - i) != (n - m):
                tail_is_split = (
                    k - 2 >= i
                    and SequenceMatcher(None, r_plain[k - 2] + r_plain[k - 1], w_plain[n - 1], autojunk=False).ratio() >= 0.80
                )
                sim_tail = SequenceMatcher(None, r_plain[k - 1], w_plain[n - 1], autojunk=False).ratio()
                if not tail_is_split and sim_tail >= 0.65:
                    tail_hunks.append(("replace", k - 1, k, n - 1, n))
                    k -= 1
                    n -= 1
                else:
                    break
            if k - i == n - m and k - i > 1:
                for t in range(k - i):
                    hunks.append(("replace", i + t, i + t + 1, m + t, m + t + 1))
            else:
                hunks.append(("replace", i, k, m, n))
            for th in reversed(tail_hunks):
                hunks.append(th)
        else:
            hunks.append((tag, i, k, m, n))
    return hunks


def plan_work(
    export: dict,
    wong_witness: dict[str, str],
    jasinski_witness: dict[str, str] | None = None,
    jasinski_safe: bool = False,
    audit_report: dict | None = None,
    wong_books: list[str] | None = None,
) -> dict:
    """Produce a deterministic correction plan for one work."""
    work = export["work"]
    base = export["base"]
    original = export.get("original", {})
    duplicates = export.get("duplicates", {})
    protected = set(export.get("protectedVerses", []))
    verse_list = list(base.keys())

    protected_words: dict[str, set[int]] = {}
    for verse in protected & base.keys():
        orig = original.get(verse)
        b_keys = [accented_key(w) for _, _, w in word_spans(base[verse])]
        if orig is None or orig == base[verse]:   # corrected before, but not known where
            protected_words[verse] = set(range(len(b_keys)))
        else:
            o_keys = [accented_key(w) for _, _, w in word_spans(orig)]
            protected_words[verse] = {
                t
                for tag, _, _, i, k in swete_repairs.ops(o_keys, b_keys)
                if tag != "equal"
                for t in range(i, k)
            }

    def preserves_verified(verse: str, following: str) -> bool:
        if verse not in protected_words:
            return True
        b_keys = [accented_key(w) for _, _, w in word_spans(base[verse])]
        f_keys = [accented_key(w) for _, _, w in word_spans(following)]
        matched = swete_repairs.mapping(b_keys, f_keys)
        return protected_words[verse] <= matched.keys()

    w_map, j_map, raw_w_gaps, audit_stale = build_alignment(
        export, wong_witness, jasinski_witness, jasinski_safe, audit_report
    )
    w_map, rem_gaps, non_gaps = detect_non_gaps_and_recover_aligned(
        export, wong_witness, w_map, raw_w_gaps
    )

    current = dict(base)
    auto_apply: dict[str, list[list[str]]] = {}
    auto_apply_details: list[dict] = []
    unresolved: list[dict] = []
    filtered_editorial = Counter()

    def add_unresolved(
        verse: str,
        kind: str,
        reason: str,
        reader_snippet: str,
        wong_reading: str | None = None,
        jasinski_reading: str | None = None,
    ) -> None:
        unresolved.append({
            "verse": verse,
            "kind": kind,
            "reason": reason,
            "reader": reader_snippet,
            "wong": wong_reading,
            "jasinski": jasinski_reading,
        })

    def try_auto_apply(
        verse: str,
        start: int,
        end: int,
        replacement: str,
        kind: str,
        source: str,
    ) -> bool:
        text = current[verse]
        pair = anchor_edit(text, start, end, replacement)
        if not pair or pair[0] == pair[1]:
            return False
        before, after = pair
        if len(swete_repairs.positions(text, before)) != 1:
            return False
        following = text.replace(before, after, 1)
        if not preserves_verified(verse, following):
            return False
        current[verse] = following
        auto_apply.setdefault(verse, []).append([before, after])
        auto_apply_details.append({
            "verse": verse,
            "kind": kind,
            "source": source,
            "before": before,
            "after": after,
            "pair": [before, after],
        })
        return True

    for dup_verse in sorted(duplicates, key=swete_repairs.verse_order):
        add_unresolved(
            verse=dup_verse,
            kind="duplicate_label_quarantine",
            reason="duplicate_label_quarantine",
            reader_snippet=base.get(dup_verse, "")[:120],
            wong_reading=None,
            jasinski_reading=None,
        )

    for verse in sorted(current, key=swete_repairs.verse_order):
        if verse in duplicates or verse not in w_map:
            continue
        w_text = w_map[verse]
        j_text = j_map.get(verse)

        r_spans = word_spans(current[verse])
        w_spans = word_spans(w_text)
        r_plain = [plain_key(w) for _, _, w in r_spans]
        w_plain = [plain_key(w) for _, _, w in w_spans]

        j_spans = word_spans(j_text) if j_text is not None else []
        j_plain = [plain_key(w) for _, _, w in j_spans] if j_text is not None else []
        wj_map = swete_repairs.mapping(w_plain, j_plain) if j_text is not None else {}
        rj_map = swete_repairs.mapping(r_plain, j_plain) if j_text is not None else {}

        opcodes = swete_repairs.ops(r_plain, w_plain)
        hunks = refine_hunks(opcodes, r_plain, w_plain)

        for tag, i, k, m, n in reversed(hunks):
            j_corroborates = False
            j_slice_text: str | None = None
            if j_text is not None:
                if m < n:
                    if (
                        all(t in wj_map for t in range(m, n))
                        and all(wj_map[t] == wj_map[m] + t - m for t in range(m, n))
                        and (m == 0 or (m - 1 in wj_map and wj_map[m - 1] == wj_map[m] - 1))
                        and (n == len(w_plain) or (n in wj_map and wj_map[n] == wj_map[n - 1] + 1))
                    ):
                        jm, jn = wj_map[m], wj_map[n - 1] + 1
                        j_slice_text = j_text[j_spans[jm][0]:j_spans[jn - 1][1]]
                        w_slice_raw = w_text[w_spans[m][0]:w_spans[n - 1][1]]
                        if accented_key(j_slice_text) == accented_key(w_slice_raw):
                            j_corroborates = True
                        elif plain_key(j_slice_text) == plain_key(w_slice_raw):
                            j_corroborates = (
                                ud.normalize("NFC", normalize_apostrophes(j_slice_text))
                                == ud.normalize("NFC", normalize_apostrophes(w_slice_raw))
                            )
                    elif i < k and all(t in rj_map for t in range(i, k)):
                        # Reader matches Jasinski while Wong differs (e.g. Wong typo)
                        jm, jn = rj_map[i], rj_map[k - 1] + 1
                        j_slice_text = j_text[j_spans[jm][0]:j_spans[jn - 1][1]]
                else:
                    if (
                        m > 0 and n < len(w_plain)
                        and (m - 1) in wj_map and n in wj_map
                        and wj_map[n] == wj_map[m - 1] + 1
                    ):
                        j_corroborates = True
                        j_slice_text = ""

            if tag == "equal":
                r_start, r_end, r_word = r_spans[i]
                _, _, w_word = w_spans[m]
                if ud.normalize("NFC", r_word) == ud.normalize("NFC", w_word):
                    continue
                ed_kind = is_editorial_only(r_word, w_word)
                if ed_kind is not None:
                    filtered_editorial[ed_kind] += 1
                    continue

                if is_obvious_ocr_damage(r_word, w_word):
                    repl = j_slice_text if (j_corroborates and j_slice_text) else w_word
                    if r_word[-1] in APOSTROPHES and repl and repl[-1] in APOSTROPHES:
                        repl = repl[:-1] + r_word[-1]
                    src = "jasinski+wong" if j_corroborates else "wong_only"
                    if not try_auto_apply(verse, r_start, r_end, repl, "damaged_word", src):
                        add_unresolved(
                            verse, "damaged_word", "protected_or_ambiguous",
                            snippet_around(current[verse], r_start, r_end),
                            w_word, j_slice_text,
                        )
                    continue

                if j_corroborates and j_slice_text:
                    repl = j_slice_text
                    if r_word[-1] in APOSTROPHES and repl[-1] in APOSTROPHES:
                        repl = repl[:-1] + r_word[-1]
                    if verse in protected and verse not in original:
                        add_unresolved(
                            verse, "protected_verse", "protected_verse",
                            snippet_around(current[verse], r_start, r_end),
                            w_word, j_slice_text,
                        )
                    elif not try_auto_apply(verse, r_start, r_end, repl, "accent_breathing", "jasinski+wong"):
                        add_unresolved(
                            verse, "protected_verse", "protected_or_ambiguous",
                            snippet_around(current[verse], r_start, r_end),
                            w_word, j_slice_text,
                        )
                else:
                    filtered_editorial["wong_accent_style"] += 1
                continue

            s = r_spans[i][0] if i < len(r_spans) else (r_spans[-1][1] if r_spans else 0)
            e = r_spans[k - 1][1] if k > i else s
            if i < k and s > 0 and current[verse][s - 1] in "|*†":
                s -= 1
            elif i < k and s > 0 and current[verse][s - 1] in APOSTROPHES and (s < 2 or current[verse][s - 2].isspace()):
                if has_non_greek_alpha(current[verse][s:e]) or has_digit_or_damage_char(current[verse][s:e]):
                    s -= 1
            old_span = current[verse][s:e]
            new_span = w_text[w_spans[m][0]:w_spans[n - 1][1]] if n > m else ""

            ed_kind = is_editorial_only(old_span, new_span)
            if ed_kind is not None:
                filtered_editorial[ed_kind] += 1
                continue

            # 1) Split word in reader -> joined single word in witness
            if tag == "replace" and k - i >= 2 and n - m == 1:
                joined_plain = "".join(r_plain[i:k])
                target_plain = w_plain[m]
                intervening_ok = all(
                    c.isspace() or ud.category(c)[0] in "LMN" or c in "-." + APOSTROPHES
                    for c in old_span
                )
                if intervening_ok and is_clean_greek_word(new_span):
                    if joined_plain == target_plain or SequenceMatcher(None, joined_plain, target_plain, autojunk=False).ratio() >= 0.72:
                        repl = j_slice_text if (j_corroborates and j_slice_text) else new_span
                        src = "jasinski+wong" if j_corroborates else "wong_only"
                        if try_auto_apply(verse, s, e, repl, "split_word", src):
                            continue
                        add_unresolved(
                            verse, "split_word", "protected_or_ambiguous",
                            snippet_around(current[verse], s, e), new_span, j_slice_text,
                        )
                        continue

            # 2) Merged word in reader -> split words in witness
            if tag == "replace" and k - i == 1 and n - m >= 2:
                joined_target = "".join(w_plain[m:n])
                target_parts = [w_spans[t][2] for t in range(m, n)]
                if r_plain[i] == joined_target and all(is_clean_greek_word(pt) for pt in target_parts):
                    clean_joined = " ".join(target_parts)
                    repl = j_slice_text if (j_corroborates and j_slice_text) else clean_joined
                    src = "jasinski+wong" if j_corroborates else "wong_only"
                    if try_auto_apply(verse, s, e, repl, "merged_word", src):
                        continue
                    add_unresolved(
                        verse, "merged_word", "protected_or_ambiguous",
                        snippet_around(current[verse], s, e), clean_joined, j_slice_text,
                    )
                    continue

            # 3) Single-word deletion in reader
            if tag == "delete" and k - i == 1:
                dup_plain = r_plain[i]
                is_adj_dup = (i > 0 and r_plain[i - 1] == dup_plain) or (k < len(r_plain) and r_plain[k] == dup_plain)
                is_stray_artifact = has_non_greek_alpha(old_span) or has_digit_or_damage_char(old_span)
                mid_verse = 0 < i and k < len(r_plain)
                if is_stray_artifact or (j_corroborates and mid_verse):
                    del_s, del_e = s, e
                    if k < len(r_spans) and current[verse][del_e:del_e + 1] == " ":
                        del_e += 1
                    elif i > 0 and current[verse][del_s - 1:del_s] == " ":
                        del_s -= 1
                    src = "jasinski+wong" if j_corroborates else "wong_only"
                    kind = "damaged_word" if is_stray_artifact else "duplication"
                    if try_auto_apply(verse, del_s, del_e, "", kind, src):
                        continue
                if i == 0 and adjacent_boundary_contains(verse, verse_list, w_map, r_plain[i:k], "start"):
                    non_gaps.append({
                        "kind": "verse_boundary_shift",
                        "verse": verse,
                        "text": old_span,
                        "note": "Leading reader text appears at end of preceding witness verse",
                    })
                    continue
                if k == len(r_plain) and adjacent_boundary_contains(verse, verse_list, w_map, r_plain[i:k], "end"):
                    non_gaps.append({
                        "kind": "verse_boundary_shift",
                        "verse": verse,
                        "text": old_span,
                        "note": "Trailing reader text appears at start of following witness verse",
                    })
                    continue
                if is_adj_dup:
                    add_unresolved(
                        verse, "duplication", "wong_only_duplication",
                        snippet_around(current[verse], s, e), "", j_slice_text,
                    )
                else:
                    add_unresolved(
                        verse, "extra_word_review",
                        "unconfirmed_deletion" if not j_corroborates else "protected_verse",
                        snippet_around(current[verse], s, e), "", j_slice_text,
                    )
                continue

            # 4) Multi-word deletion in reader -> check verse-boundary shift (Rule 3)
            if tag == "delete":
                if i == 0 and adjacent_boundary_contains(verse, verse_list, w_map, r_plain[i:k], "start"):
                    non_gaps.append({
                        "kind": "verse_boundary_shift",
                        "verse": verse,
                        "text": old_span,
                        "note": "Leading reader passage appears in preceding witness verse",
                    })
                    continue
                if k == len(r_plain) and adjacent_boundary_contains(verse, verse_list, w_map, r_plain[i:k], "end"):
                    non_gaps.append({
                        "kind": "verse_boundary_shift",
                        "verse": verse,
                        "text": old_span,
                        "note": "Trailing reader passage appears in following witness verse",
                    })
                    continue
                add_unresolved(
                    verse, "extra_word_review", "boundary_or_deletion_review",
                    snippet_around(current[verse], s, e), "", j_slice_text,
                )
                continue

            # 5) Omitted word / missing passage (tag == "insert", i == k, n > m)
            if tag == "insert":
                if i == 0 and adjacent_boundary_contains(verse, verse_list, current, w_plain[m:n], "start"):
                    non_gaps.append({
                        "kind": "verse_boundary_shift",
                        "verse": verse,
                        "text": new_span,
                        "note": "Leading witness words appear at end of preceding reader verse",
                    })
                    continue
                if i == len(r_plain) and adjacent_boundary_contains(verse, verse_list, current, w_plain[m:n], "end"):
                    non_gaps.append({
                        "kind": "verse_boundary_shift",
                        "verse": verse,
                        "text": new_span,
                        "note": "Trailing witness words appear at start of following reader verse",
                    })
                    continue
                if n - m == 1 and j_corroborates and j_slice_text:
                    ins = j_slice_text + " " if i < len(r_spans) else " " + j_slice_text
                    if try_auto_apply(verse, s, s, ins, "omitted_word", "jasinski+wong"):
                        continue
                    add_unresolved(
                        verse, "omitted_word", "protected_or_ambiguous",
                        snippet_around(current[verse], s, s), new_span, j_slice_text,
                    )
                    continue
                kind = "omitted_word" if n - m == 1 else "missing_passage"
                reason = (
                    "multi_word_passage" if n - m > 1
                    else "witness_disagreement" if (j_text is not None and not j_corroborates)
                    else "wong_only_omitted_word"
                )
                add_unresolved(
                    verse, kind, reason,
                    snippet_around(current[verse], s, s), new_span, j_slice_text,
                )
                continue

            # 6) Single-word substitution (k - i == 1 and n - m == 1)
            if k - i == 1 and n - m == 1:
                r_tok = r_spans[i][2]
                if is_obvious_ocr_damage(old_span, new_span):
                    sim = token_similarity(old_span, new_span)
                    if sim >= 0.40 or has_non_greek_alpha(old_span) or has_digit_or_damage_char(old_span):
                        repl = j_slice_text if (j_corroborates and j_slice_text) else new_span
                        if old_span[-1] in APOSTROPHES and repl and repl[-1] in APOSTROPHES:
                            repl = repl[:-1] + old_span[-1]
                        src = "jasinski+wong" if j_corroborates else "wong_only"
                        if try_auto_apply(verse, s, e, repl, "damaged_word", src):
                            continue
                        add_unresolved(
                            verse, "damaged_word", "protected_or_ambiguous",
                            snippet_around(current[verse], s, e), new_span, j_slice_text,
                        )
                        continue

                if is_glued_duplication(old_span, new_span) and is_clean_greek_word(new_span):
                    repl = j_slice_text if (j_corroborates and j_slice_text) else new_span
                    src = "jasinski+wong" if j_corroborates else "wong_only"
                    if try_auto_apply(verse, s, e, repl, "duplication", src):
                        continue

                if j_corroborates and j_slice_text:
                    repl = j_slice_text
                    if r_tok[-1] in APOSTROPHES and repl[-1] in APOSTROPHES:
                        repl = repl[:-1] + r_tok[-1]
                    if verse in protected and verse not in original:
                        add_unresolved(
                            verse, "protected_verse", "protected_verse",
                            snippet_around(current[verse], s, e), new_span, j_slice_text,
                        )
                    elif not try_auto_apply(verse, s, e, repl, "substitution", "jasinski+wong"):
                        add_unresolved(
                            verse, "substitution", "protected_or_ambiguous",
                            snippet_around(current[verse], s, e), new_span, j_slice_text,
                        )
                    continue

                reason = "witness_conflict" if (j_text is not None and not j_corroborates) else "wong_only_substitution"
                add_unresolved(
                    verse, "substitution" if reason != "witness_conflict" else "witness_conflict",
                    reason, snippet_around(current[verse], s, e), new_span, j_slice_text,
                )
                continue

            # 7) Multi-word replacement
            if not all(c.isspace() or ud.category(c)[0] in "LMN" or c in APOSTROPHES for c in old_span):
                reason = "punctuated_span"
            elif j_text is not None and not j_corroborates:
                reason = "witness_conflict"
            else:
                reason = "multi_word_passage"
            kind = "missing_passage" if (n - m) - (k - i) >= 2 else "substitution"
            add_unresolved(
                verse, kind, reason,
                snippet_around(current[verse], s, e), new_span, j_slice_text,
            )

        # Deterministic pass for unspaced elisions (e.g. μεθ’ὑμῶν -> μεθ’ ὑμῶν)
        # where word_spans splits on the apostrophe so token alignment is equal
        # and the hunk loop skipped the missing space as whitespace-invisible.
        cur_spans = word_spans(current[verse])
        cur_plain = [plain_key(w) for _, _, w in cur_spans]
        rw_map = swete_repairs.mapping(cur_plain, w_plain)
        rj_elision_map = swete_repairs.mapping(cur_plain, j_plain) if j_text is not None else {}
        for idx in range(len(cur_spans) - 2, -1, -1):
            r_start, r_end, r_word = cur_spans[idx]
            n_start, n_end, n_word = cur_spans[idx + 1]
            if r_end != n_start or not r_word or r_word[-1] not in APOSTROPHES:
                continue
            if idx not in rw_map or (idx + 1) not in rw_map or rw_map[idx + 1] != rw_map[idx] + 1:
                continue
            m = rw_map[idx]
            w_gap = w_text[w_spans[m][1]:w_spans[m + 1][0]]
            if not w_gap or not all(c.isspace() for c in w_gap):
                continue
            j_sep = False
            if j_text is not None and idx in rj_elision_map and (idx + 1) in rj_elision_map:
                jm = rj_elision_map[idx]
                if rj_elision_map[idx + 1] == jm + 1:
                    j_gap = j_text[j_spans[jm][1]:j_spans[jm + 1][0]]
                    j_sep = bool(j_gap) and all(c.isspace() for c in j_gap)
            src = "jasinski+wong" if j_sep else "wong_only"
            try_auto_apply(verse, r_start, n_end, f"{r_word} {n_word}", "merged_word", src)

    for g in rem_gaps:
        r_lbls = g["reader"]
        w_lbls = g["witness"]
        if not r_lbls and w_lbls:
            if g.get("left_anchor") and g.get("right_anchor"):
                ref = strip_wong_prefix(w_lbls[0]) if len(w_lbls) == 1 else f"{strip_wong_prefix(w_lbls[0])}..{strip_wong_prefix(w_lbls[-1])}"
                w_snip = " ".join(g["witness_text"][wl] for wl in w_lbls[:2])[:140]
                add_unresolved(
                    verse=ref,
                    kind="missing_passage",
                    reason="unaligned_missing_passage",
                    reader_snippet=f"(after {g['left_anchor'][0]})",
                    wong_reading=w_snip,
                    jasinski_reading=None,
                )
        elif r_lbls and w_lbls:
            ref = r_lbls[0] if len(r_lbls) == 1 else f"{r_lbls[0]}..{r_lbls[-1]}"
            r_snip = " ".join(g["reader_text"].get(rv, "") for rv in r_lbls[:2])[:140]
            w_snip = " ".join(g["witness_text"].get(wl, "") for wl in w_lbls[:2])[:140]
            add_unresolved(
                verse=ref,
                kind="boundary_uncertain",
                reason="unaligned_boundary_or_segment_diff",
                reader_snippet=r_snip,
                wong_reading=w_snip,
                jasinski_reading=None,
            )

    # Final sequential validation guarantee: replay auto_apply from original export["base"]
    verify_state = dict(base)
    for verse, plist in auto_apply.items():
        for before, after in plist:
            hits = swete_repairs.positions(verify_state[verse], before)
            if len(hits) != 1:
                raise AssertionError(f"{work} {verse}: non-unique auto_apply preimage {before!r}")
            verify_state[verse] = verify_state[verse].replace(before, after, 1)

    auto_by_kind = Counter(d["kind"] for d in auto_apply_details)
    auto_by_source = Counter(d["source"] for d in auto_apply_details)
    unres_by_kind = Counter(u["kind"] for u in unresolved)

    return {
        "work": work,
        "audit_stale": audit_stale,
        "witnesses": {
            "jasinski_safe": jasinski_safe,
            "wong": True,
            "wong_books": wong_books or [],
        },
        "protected_verses": sorted(protected, key=swete_repairs.verse_order),
        "duplicate_verses": sorted(duplicates, key=swete_repairs.verse_order),
        "auto_apply": auto_apply,
        "auto_apply_details": auto_apply_details,
        "unresolved": unresolved,
        "non_gaps": non_gaps,
        "filtered_editorial": dict(sorted(filtered_editorial.items())),
        "counts": {
            "verses_total": len(base),
            "aligned_wong": len(w_map),
            "aligned_jasinski": len(j_map),
            "auto_apply_pairs": sum(len(v) for v in auto_apply.values()),
            "auto_apply_verses": len(auto_apply),
            "auto_apply_by_kind": dict(sorted(auto_by_kind.items())),
            "auto_apply_by_source": dict(sorted(auto_by_source.items())),
            "unresolved_total": len(unresolved),
            "unresolved_by_kind": dict(sorted(unres_by_kind.items())),
            "non_gaps_total": len(non_gaps),
            "filtered_editorial_total": sum(filtered_editorial.values()),
        },
    }


def write_json(path: Path, data: dict) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def run_all(root: Path, output_dir: Path, works_filter: list[str] | None = None) -> dict:
    root = Path(root)
    cache = root / ".generate-cache/lxx-syntax"
    swete_dir = cache / "swete"
    audit_dir = cache / "swete-audit"

    wong_all, wong_report = swete_inventory.inspect(root)
    jas_all = swete_sources.load(root)

    export_paths = sorted(swete_dir.glob("[0-9][0-9][0-9].json"))
    if not works_filter and len(export_paths) != 57:
        raise ValueError(f"Expected 57 exports in {swete_dir}, found {len(export_paths)}")

    work_summaries: dict[str, dict] = {}
    corpus_auto_kind = Counter()
    corpus_auto_source = Counter()
    corpus_unres_kind = Counter()
    stale_audits: list[str] = []
    total_auto_pairs = 0
    total_unresolved = 0
    works_with_auto = 0
    works_zero_changes = 0

    for path in export_paths:
        work = path.stem
        if works_filter and work not in works_filter:
            continue
        export = json.loads(path.read_text(encoding="utf-8"))
        audit_path = audit_dir / f"{work}.json"
        audit_report = json.loads(audit_path.read_text(encoding="utf-8")) if audit_path.exists() else None
        plan = plan_work(
            export=export,
            wong_witness=wong_all[work],
            jasinski_witness=jas_all.get(work),
            jasinski_safe=work in swete_sources.SAFE,
            audit_report=audit_report,
            wong_books=wong_report[work]["books"],
        )
        write_json(output_dir / f"{work}.json", plan)

        c = plan["counts"]
        if plan["audit_stale"]:
            stale_audits.append(work)
        total_auto_pairs += c["auto_apply_pairs"]
        total_unresolved += c["unresolved_total"]
        if c["auto_apply_pairs"] > 0:
            works_with_auto += 1
        if c["auto_apply_pairs"] == 0 and c["unresolved_total"] == 0:
            works_zero_changes += 1
        corpus_auto_kind.update(c["auto_apply_by_kind"])
        corpus_auto_source.update(c["auto_apply_by_source"])
        corpus_unres_kind.update(c["unresolved_by_kind"])
        work_summaries[work] = {
            **c,
            "audit_stale": plan["audit_stale"],
            "jasinski_safe": work in swete_sources.SAFE,
        }

    summary = {
        "notice": (
            "Local planning output only. Jasinski: CC BY-SA 4.0. "
            "Wong: GPL-3.0, local comparison only; never commit Wong text to tracked repo files."
        ),
        "corpus_totals": {
            "works_planned": len(work_summaries),
            "works_with_auto_apply": works_with_auto,
            "works_with_zero_changes": works_zero_changes,
            "works_with_zero_auto_apply": len(work_summaries) - works_with_auto,
            "total_auto_apply_pairs": total_auto_pairs,
            "total_unresolved": total_unresolved,
            "stale_audits": stale_audits,
            "auto_apply_by_kind": dict(sorted(corpus_auto_kind.items())),
            "auto_apply_by_source": dict(sorted(corpus_auto_source.items())),
            "unresolved_by_kind": dict(sorted(corpus_unres_kind.items())),
        },
        "works": work_summaries,
    }
    write_json(output_dir / "summary.json", summary)
    return summary


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root", type=Path, default=Path("."))
    parser.add_argument(
        "--output",
        type=Path,
        default=Path(".generate-cache/lxx-syntax/swete-plans"),
    )
    parser.add_argument("works", nargs="*", help="optional 3-digit work IDs")
    args = parser.parse_args()
    summary = run_all(args.root, args.output, args.works or None)
    print(json.dumps(summary["corpus_totals"], ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
