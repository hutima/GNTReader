#!/usr/bin/env python3
"""
Extract compact, deterministic CC0 fallback analyses and dictionary glosses from
a pinned Open LXX gsb.sqlite snapshot (https://openlxx.org/data/, CC0-1.0).

Outputs:
  1. scripts/generate/lxx-openlxx-fallback.json
     Compact per-verse fallback analyses ONLY for Swete words left untagged by
     OpenScriptorium + pooled forms. Verified by exact verse, exact accented
     surface, and uniqueness or neighbor match; excludes uncertain (`lemma?`) rows.
  2. src/io/lxxOpenLxxGlosses.json
     Compact CC0 default glosses (ord=1) for tagged `pos|lemma` keys not already
     covered by TBESG or src/io/lxxEditorialGlosses.json.
"""
import hashlib
import json
import os
import re
import sqlite3
import sys
import unicodedata
import xml.etree.ElementTree as ET
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[2]
SQLITE_GZ = REPO_ROOT / '.generate-cache/openlxx/gsb.sqlite.gz'
SQLITE_DB = REPO_ROOT / '.generate-cache/openlxx/gsb.sqlite'
SWETE_REV = 'eb81494731fd632f582c4b94634127bdbd596b43'

WORK_TO_OPENLXX = {
    '001': 'gen', '002': 'exod', '003': 'lev', '004': 'num', '005': 'deut',
    '006': 'josh', '008': 'judg', '010': 'ruth', '011': '1kgdms', '012': '2kgdms',
    '013': '3kgdms', '014': '4kgdms', '015': '1chr', '016': '2chr', '017': '1esd',
    '018': '2esd', '019': 'esth', '020': 'jdt', '021': 'tob', '022': 'tob-s', '023': '1macc',
    '024': '2macc', '025': '3macc', '026': '4macc', '027': 'ps', '028': 'odes',
    '029': 'prov', '030': 'eccl', '031': 'song', '032': 'job', '033': 'wis', '034': 'sir',
    '035': 'pssol', '036': 'hos', '037': 'amos', '038': 'mic', '039': 'joel',
    '040': 'obad', '041': 'jonah', '042': 'nah', '043': 'hab', '044': 'zeph',
    '045': 'hag', '046': 'zech', '047': 'mal', '048': 'isa', '049': 'jer',
    '050': 'bar', '051': 'lam', '052': 'epjer', '053': 'ezek', '054': 'sus',
    '056': 'dan', '058': 'bel',
}

TENSE = {'P': 'pres', 'I': 'imperf', 'F': 'fut', 'A': 'aor', 'R': 'perf', 'L': 'plup'}
VOICE = {'A': 'act', 'M': 'mid', 'P': 'pass', 'E': 'mid/pass', 'D': 'mid', 'O': 'pass', 'N': 'mid/pass'}
MOOD = {'I': 'ind', 'S': 'subj', 'O': 'opt', 'M': 'imperat', 'N': 'inf', 'P': 'ptc'}
CASE = {'N': 'nom', 'G': 'gen', 'D': 'dat', 'A': 'acc', 'V': 'voc'}
NUM = {'S': 'sg', 'P': 'pl'}
GEN = {'M': 'masc', 'F': 'fem', 'N': 'neut'}
PERS = {'1': '1st', '2': '2nd', '3': '3rd'}

WORD_RE = re.compile(
    r'^((?:[^\w\u0370-\u03ff\u1f00-\u1fff]|ʼ)*)'
    r'([\u0370-\u03ff\u1f00-\u1fff\u0300-\u036f]+'
    r'(?:[\[\]]+[\u0370-\u03ff\u1f00-\u1fff\u0300-\u036f]+)*'
    r'(?:[\[\]]*[\'’ʼ᾿])?)'
    r'([^\w\u0370-\u03ff\u1f00-\u1fff]*)$',
    re.UNICODE,
)


def extract_word(chunk: str):
    m = WORD_RE.match(chunk)
    if not m:
        return None
    printed = m.group(2)
    return re.sub(r'[\[\]]', '', printed)


def norm_spelling(word: str) -> str:
    w = re.sub(r'[\'’ʼ᾿]$', 'ʼ', word.strip())
    return unicodedata.normalize('NFD', w.lower()).replace('\u0300', '\u0301').replace('ς', 'σ')


def norm_folded(word: str) -> str:
    return ''.join(c for c in norm_spelling(word) if unicodedata.category(c) != 'Mn')


def norm_lemma(lemma: str) -> str:
    return unicodedata.normalize('NFC', lemma.strip().lower()).replace('ς', 'σ')


def parse_robinson(morph: str, lemma: str):
    if not morph:
        return None
    parts = morph.split('-')
    pfx = parts[0]
    if pfx == 'V':
        if len(parts) < 2:
            return ('verb', '')
        tv = parts[1].lstrip('2')
        if len(tv) < 3:
            return ('verb', '')
        tense = TENSE.get(tv[0], '')
        voice = VOICE.get(tv[1], '')
        mood = MOOD.get(tv[2], '')
        pos = 'participle' if tv[2] == 'P' else ('infinitive' if tv[2] == 'N' else 'verb')
        rest = parts[2] if len(parts) >= 3 else ''
        bits = [b for b in (tense, mood, voice) if b]
        if tv[2] == 'P' and len(rest) >= 3:
            bits.extend(b for b in (GEN.get(rest[2], ''), CASE.get(rest[0], ''), NUM.get(rest[1], '')) if b)
        elif tv[2] != 'N' and len(rest) >= 2:
            bits.extend(b for b in (PERS.get(rest[0], ''), NUM.get(rest[1], '')) if b)
        return (pos, ' '.join(bits))

    pos_map = {
        'N': 'noun', 'A': 'adjective', 'ADV': 'adverb', 'PREP': 'preposition',
        'CONJ': 'conjunction', 'COND': 'conjunction', 'PRT': 'particle',
        'INJ': 'interjection', 'T': 'article', 'P': 'pronoun', 'D': 'pronoun',
        'R': 'pronoun', 'I': 'pronoun', 'F': 'pronoun', 'K': 'pronoun',
        'X': 'pronoun', 'S': 'pronoun', 'C': 'pronoun', 'Q': 'pronoun',
    }
    pos = pos_map.get(pfx)
    if not pos:
        return None
    if pos == 'noun' and lemma and lemma[0].isupper():
        pos = 'propernoun'
    if len(parts) < 2 or pfx in ('ADV', 'PREP', 'CONJ', 'COND', 'PRT', 'INJ'):
        return (pos, '')
    code = parts[1]
    bits = []
    if pfx in ('P', 'F', 'S') and code and code[0] in PERS:
        bits.append(PERS[code[0]])
        code = code[1:]
    if len(code) >= 3 and code[0] in CASE and code[1] in NUM and code[2] in GEN:
        bits.extend([GEN[code[2]], CASE[code[0]], NUM[code[1]]])
    elif len(code) >= 2 and code[0] in CASE and code[1] in NUM:
        bits.extend([CASE[code[0]], NUM[code[1]]])
    return (pos, ' '.join(bits))


def parse_swete_verses(work: str, suffix: str):
    """Return {verse_key: (raw_text, chunks)} matching src/io/lxx.ts."""
    if work == '030':
        xml_path = REPO_ROOT / 'public/lxx/tlg0527.tlg030.openlxx-grc1.xml'
    elif work == '022':
        xml_path = REPO_ROOT / 'public/lxx/tlg0527.tobit-s.openlxx-grc1.xml'
    else:
        xml_path = REPO_ROOT / '.generate-cache/swete' / SWETE_REV / f'data/tlg0527/tlg{work}/tlg0527.tlg{work}.1st1K-{suffix}.xml'
    tree = ET.parse(xml_path)
    root = tree.getroot()
    ns = '{http://www.tei-c.org/ns/1.0}'

    def reading_text(el):
        parts = []
        def walk(node):
            tag = node.tag.replace(ns, '')
            if tag == 'note':
                return
            if node.text:
                parts.append(node.text)
            for child in node:
                walk(child)
                if child.tail:
                    parts.append(child.tail)
        walk(el)
        return re.sub(r'\s+', ' ', ''.join(parts)).strip()

    chapter_divs = [d for d in root.iter(f'{ns}div') if d.attrib.get('subtype') == 'chapter']
    chapterless = len(chapter_divs) == 0
    containers = chapter_divs if not chapterless else [
        d for d in root.iter(f'{ns}div') if d.attrib.get('type') == 'edition'
    ][:1]

    verses = {}
    for ch_el in containers:
        ch_label = '' if chapterless else ch_el.attrib.get('n', '')
        found = 0
        for child in ch_el:
            tag = child.tag.replace(ns, '')
            if tag == 'div' and child.attrib.get('subtype') == 'verse':
                v_label = child.attrib.get('n', '')
                if v_label == 'head':
                    continue
                vkey = f'{ch_label}:{v_label}' if ch_label else v_label
                text = reading_text(child)
                verses[vkey] = text
                found += 1
        if found == 0:
            line_num = 0
            for child in ch_el:
                if child.tag.replace(ns, '') != 'lg':
                    continue
                for line in child.iter(f'{ns}l'):
                    text = reading_text(line)
                    if not text:
                        continue
                    line_num += 1
                    vkey = f'{ch_label}:{line_num}' if ch_label else str(line_num)
                    verses[vkey] = text
    return verses


def main():
    if not SQLITE_DB.exists():
        print(f'Missing {SQLITE_DB}', file=sys.stderr)
        sys.exit(1)

    sha256 = hashlib.sha256(SQLITE_GZ.read_bytes()).hexdigest() if SQLITE_GZ.exists() else 'unknown'
    conn = sqlite3.connect(SQLITE_DB)
    cur = conn.cursor()
    updated = dict(cur.execute('SELECT key, value FROM meta WHERE key="updated"').fetchall()).get('updated', 'unknown')

    # 1. Load Open LXX default glosses (ord=1) and existing contextual gloss positions
    open_glosses = {}
    for lemma, gloss in cur.execute('SELECT lemma, gloss FROM glosses WHERE ord = 1 AND gloss != ""'):
        open_glosses[norm_lemma(lemma)] = gloss.strip()

    context_glosses = json.loads((REPO_ROOT / 'src/io/lxxContextGlosses.json').read_text('utf8'))
    context_positions = set()
    for work_code, work_map in context_glosses.items():
        if not isinstance(work_map, dict):
            continue
        for ref, items in work_map.items():
            if not isinstance(items, dict):
                continue
            for pos_str in items.keys():
                if pos_str.isdigit():
                    context_positions.add((work_code, ref, int(pos_str)))

    # 2. Extract fallback analyses for untagged words across all mapped works
    entries = []
    entry_index = {}
    works_out = {}
    total_recovered = 0

    for work, book_id in sorted(WORK_TO_OPENLXX.items()):
        morph_path = REPO_ROOT / 'public/lxx-morph' / f'{work}.json'
        if not morph_path.exists():
            continue
        morph = json.loads(morph_path.read_text('utf8'))
        suffix = 'grc2' if work == '034' else 'grc1'
        swete_verses = parse_swete_verses(work, suffix)

        # Index Open LXX verses for this book
        olxx_verses = {}
        for ch, v, sw, w, lem, rm, flags in cur.execute('''
            SELECT v.chapter, v.verse, v.swete_ref, w.word, w.lemma, w.morph, w.flags
            FROM words w JOIN verses v ON v.ref = w.ref
            WHERE w.book = ? ORDER BY v.id, w.n
        ''', (book_id,)):
            keys = set()
            if sw:
                keys.add(sw)
            keys.add(f'{ch}:{v}')
            if work == '052':
                keys.add(str(v))
            for k in keys:
                olxx_verses.setdefault(k, []).append((w, lem, rm, flags))

        work_verses = {}
        for ref, (fp, ids) in sorted(morph['verses'].items()):
            if 0 not in ids:
                continue
            raw_text = swete_verses.get(ref)
            owords = olxx_verses.get(ref)
            if not raw_text or not owords:
                continue
            chunks = raw_text.split(' ')
            if len(chunks) != len(ids):
                continue

            sw_words = [extract_word(c) or '' for c in chunks]
            sw_sp = [norm_spelling(w) if w else '' for w in sw_words]
            sw_fold = [norm_folded(w) if w else '' for w in sw_words]

            ow_sp = [norm_spelling(w) for w, _, _, _ in owords]
            ow_fold = [norm_folded(w) for w, _, _, _ in owords]
            sp_counts = {}
            for sp in ow_sp:
                sp_counts[sp] = sp_counts.get(sp, 0) + 1

            verse_fixes = {}
            for idx, eid in enumerate(ids):
                if eid != 0 or not sw_sp[idx] or (work, ref, idx + 1) in context_positions:
                    continue
                target_sp = sw_sp[idx]
                candidates = [j for j, sp in enumerate(ow_sp) if sp == target_sp]
                chosen = None
                if len(candidates) == 1:
                    chosen = candidates[0]
                elif len(candidates) > 1:
                    # Require unique neighbor agreement
                    scored = []
                    prev_f = sw_fold[idx - 1] if idx > 0 else ''
                    next_f = sw_fold[idx + 1] if idx + 1 < len(sw_fold) else ''
                    for j in candidates:
                        score = 0
                        if prev_f and j > 0 and ow_fold[j - 1] == prev_f:
                            score += 1
                        if next_f and j + 1 < len(ow_fold) and ow_fold[j + 1] == next_f:
                            score += 1
                        if score > 0:
                            scored.append((score, j))
                    scored.sort(reverse=True)
                    if len(scored) == 1 or (len(scored) >= 2 and scored[0][0] > scored[1][0]):
                        chosen = scored[0][1]
                if chosen is None:
                    continue
                _, olem, orm, oflags = owords[chosen]
                if not olem or (oflags and 'lemma?' in oflags):
                    continue
                parsed = parse_robinson(orm, olem)
                if not parsed:
                    continue
                pos, parsing = parsed
                entry_key = (olem, parsing, pos, 'medium')
                if entry_key not in entry_index:
                    entries.append(list(entry_key))
                    entry_index[entry_key] = len(entries)
                verse_fixes[str(idx + 1)] = entry_index[entry_key]
                total_recovered += 1

            if verse_fixes:
                work_verses[ref] = [fp, verse_fixes]

        # Also check completely unaligned verses (not present in morph['verses'] at all!)
        for ref, raw_text in sorted(swete_verses.items()):
            if ref in morph['verses']:
                continue
            owords = olxx_verses.get(ref)
            if not owords:
                continue
            chunks = raw_text.split(' ')
            sw_words = [extract_word(c) or '' for c in chunks]
            sw_sp = [norm_spelling(w) if w else '' for w in sw_words]
            sw_fold = [norm_folded(w) if w else '' for w in sw_words]
            ow_sp = [norm_spelling(w) for w, _, _, _ in owords]
            ow_fold = [norm_folded(w) for w, _, _, _ in owords]

            # Compute FNV-1a 32-bit fingerprint matching src/io/lxxMorphology.ts
            h = 2166136261
            for b in raw_text.encode('utf8'):
                h = ((h ^ b) * 16777619) & 0xffffffff
            fp = format(h, 'x')

            verse_fixes = {}
            for idx, target_sp in enumerate(sw_sp):
                if not target_sp or (work, ref, idx + 1) in context_positions:
                    continue
                candidates = [j for j, sp in enumerate(ow_sp) if sp == target_sp]
                chosen = None
                if len(candidates) == 1:
                    chosen = candidates[0]
                elif len(candidates) > 1:
                    scored = []
                    prev_f = sw_fold[idx - 1] if idx > 0 else ''
                    next_f = sw_fold[idx + 1] if idx + 1 < len(sw_fold) else ''
                    for j in candidates:
                        score = 0
                        if prev_f and j > 0 and ow_fold[j - 1] == prev_f:
                            score += 1
                        if next_f and j + 1 < len(ow_fold) and ow_fold[j + 1] == next_f:
                            score += 1
                        if score > 0:
                            scored.append((score, j))
                    scored.sort(reverse=True)
                    if len(scored) == 1 or (len(scored) >= 2 and scored[0][0] > scored[1][0]):
                        chosen = scored[0][1]
                if chosen is None:
                    continue
                _, olem, orm, oflags = owords[chosen]
                if not olem or (oflags and 'lemma?' in oflags):
                    continue
                parsed = parse_robinson(orm, olem)
                if not parsed:
                    continue
                pos, parsing = parsed
                entry_key = (olem, parsing, pos, 'medium')
                if entry_key not in entry_index:
                    entries.append(list(entry_key))
                    entry_index[entry_key] = len(entries)
                verse_fixes[str(idx + 1)] = entry_index[entry_key]
                total_recovered += 1

            if verse_fixes:
                work_verses[ref] = [fp, verse_fixes]

        if work_verses:
            works_out[work] = work_verses

    fallback_out = {
        'source': 'openlxx-gsb',
        'license': 'CC0-1.0',
        'updated': updated,
        'sha256': sha256,
        'entries': entries,
        'works': works_out,
    }
    fallback_path = REPO_ROOT / 'scripts/generate/lxx-openlxx-fallback.json'
    fallback_path.write_text(json.dumps(fallback_out, ensure_ascii=False, separators=(',', ':')) + '\n', 'utf8')

    # 3. Extract compact CC0 dictionary glosses for all lemmas needed across existing morph + fallback
    corpus_gloss = json.loads((REPO_ROOT / 'src/io/lxx-glosses/corpus.json').read_text('utf8'))
    editorial = json.loads((REPO_ROOT / 'src/io/lxxEditorialGlosses.json').read_text('utf8'))
    needed_keys = set()
    for work in sorted(WORK_TO_OPENLXX.keys()) + ['055', '057', '059']:
        p = REPO_ROOT / 'public/lxx-morph' / f'{work}.json'
        if not p.exists():
            continue
        m = json.loads(p.read_text('utf8'))
        for lem, _, pos, conf in m['entries']:
            if conf == 'low' or pos == 'unknown':
                continue
            lp = 'verb' if pos in ('participle', 'infinitive') else pos
            needed_keys.add(f'{lp}|{norm_lemma(lem)}')
    for lem, _, pos, _ in entries:
        lp = 'verb' if pos in ('participle', 'infinitive') else pos
        needed_keys.add(f'{lp}|{norm_lemma(lem)}')

    supplement = {}
    for key in sorted(needed_keys):
        if key in corpus_gloss or key in editorial:
            continue
        lem = key.split('|', 1)[1]
        if lem in open_glosses:
            supplement[key] = open_glosses[lem]

    gloss_path = REPO_ROOT / 'src/io/lxxOpenLxxGlosses.json'
    gloss_path.write_text(json.dumps(supplement, ensure_ascii=False, indent=2) + '\n', 'utf8')

    print(f'Open LXX fallback: {total_recovered} words recovered across {len(works_out)} works ({len(entries)} unique entries, {fallback_path.stat().st_size // 1024} KB)')
    print(f'Open LXX CC0 gloss supplement: {len(supplement)} lexemes ({gloss_path.stat().st_size // 1024} KB)')


if __name__ == '__main__':
    main()
