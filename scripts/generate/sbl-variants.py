#!/usr/bin/env python3
"""Write public/variants/NN.json from the apparatus of the SBL Greek New Testament (CC BY 4.0).

usage: sbl-variants.py SBLGNT_CHECKOUT MACULA_LOWFAT_FOLDER

SBLGNT_CHECKOUT is github.com/LogosBible/SBLGNT at REVISION. Its text marks the place of each note
(⸀ word, ⸂…⸃ words), in the order of the notes, and its words are those of MACULA; both are checked.
A file maps "chapter:verse" to notes [word the letter follows, text, editions, [[reading, editions], …]].
A reading "+ x" adds x, "–" omits the text, "⟦⟧" has it in double brackets. A note over several verses is kept in its last one.
Anything the script cannot parse ends it: nothing is dropped or guessed.
"""
import collections, glob, json, os, re, sys, unicodedata
import xml.etree.ElementTree as ET

REVISION = '489e9591fcb25c7d13c953247376aec4e3b5f431'
BOOKS = ('Matt Mark Luke John Acts Rom 1Cor 2Cor Gal Eph Phil Col 1Thess 2Thess 1Tim 2Tim Titus Phlm Heb Jas '
         '1Pet 2Pet 1John 2John 3John Jude Rev').split()
EDITION = r'(?:⟦WH⟧|(?:WHmarg|WHapp|WH|Tregmarg|Treg|NA28|NA27|RP|TR|NIV|Holmes|Greeven|em)(?![A-Za-z0-9]))'
EDITIONS = re.compile(rf'^(.*?)(?<!\S)({EDITION}(?:\s+{EDITION})*)\.?$')
# "+ x; y" where y is added too, and the source leaves its "+" to be understood. Read by hand: in
# the other notes of this form, y stands in place of the noted text.
ALSO_ADDED = {('Mark', '1:1', 'υἱοῦ τοῦ θεοῦ'), ('Mark', '1:40', 'αὐτὸν καὶ'), ('Heb', '9:19', 'καὶ τράγων')}
# The only English words inside readings, read by hand; each is rewritten in plain words.
ENGLISH = {'+ 9–20': '+ verses 9–20', '+ Intermediate ending and 9–20': '+ the intermediate ending and verses 9–20'}
# Matthew 23:12: an editor's aside about verse numbers, not part of the reading.
ASIDE = ' (and re-number SBL v. 13 as 14)'


def plain(word):
    return re.sub('[^α-ω]', '', unicodedata.normalize('NFD', word.lower()).replace('ς', 'σ'))


def side(text):
    found = EDITIONS.match(text.strip())
    if not found or not found[1].strip():
        raise ValueError(f'no editions in {text!r}')
    reading = re.sub('[⸀⸁⸂⸃⸄⸅]', '', found[1].strip())
    reading = ENGLISH.get(reading, reading)
    if re.search('[A-Za-z]', reading) and reading not in ENGLISH.values():
        raise ValueError(f'unknown words in {text!r}')
    return reading, ' '.join(found[2].split())


def parse_note(note):
    """(text, editions, [(reading, editions), …]) of one note of the apparatus."""
    body = re.sub(r'^(?:•|[\d:–]+)\s*', '', ' '.join(note.split())).replace(ASIDE, '')
    if body.count(' ] ') != 1:
        raise ValueError(f'not one " ] " in {note!r}')
    text, others = body.split(' ] ')
    # A semicolon is also the Greek question mark: a reading ends only where edition names do.
    # John 7:52: one note gives its edition before a long passage, not after it.
    others, colon, passage = others.partition('; + 7:53–8:11 RP: ')
    readings, held = [], ''
    for part in others.split(';'):
        held += part
        if held.strip() == '⟦WH⟧':
            # No other words: WH prints the noted text too, in double brackets.
            readings.append(('⟦⟧', '⟦WH⟧'))
            held = ''
        elif EDITIONS.match(held.strip()):
            readings.append(side(held))
            held = ''
        else:
            held += ';'
    if held:
        raise ValueError(f'no editions in {held!r}')
    if colon:
        if re.search('[A-Za-z]', passage):
            raise ValueError(f'unknown words in {passage!r}')
        readings.append((f'+ verses 7:53–8:11: {passage}', 'RP'))
    return (*side(text), readings)


def matches(text, words):
    """Whether the noted text is these words of the verse; "…" stands for words left out."""
    parts = [[p for p in map(plain, part.split()) if p] for part in text.split('…')]
    if len(parts) == 1:
        return parts[0] == words
    at = len(parts[0])
    if words[:at] != parts[0]:
        return False
    for part in parts[1:-1]:
        at = next((i + len(part) for i in range(at, len(words)) if words[i:i + len(part)] == part), None)
        if at is None:
            return False
    return len(words) - len(parts[-1]) >= at and words[len(words) - len(parts[-1]):] == parts[-1]


def is_main(editions):
    return bool({'WH', '⟦WH⟧', 'Treg', 'NA27', 'NA28'} & set(editions.split()))


def main(source, macula):
    out = os.path.join(os.path.dirname(__file__), '../../public/variants')
    os.makedirs(out, exist_ok=True)
    count = collections.Counter()
    for number, name in enumerate(BOOKS, 1):
        read = lambda kind: ET.parse(f'{source}/data/{kind}/xml/{name}.xml').getroot()
        verses, marks, verse = collections.OrderedDict(), [], None
        for e in read('sblgnt').iter():
            if e.tag == 'verse-number':
                verse = e.get('id').split(' ')[-1]
                verses[verse] = []
            elif verse and e.tag == 'w':
                verses[verse].append(e.text)
            elif verse and e.tag in ('prefix', 'suffix'):
                for c in e.text or '':
                    here = (verse, len(verses[verse]))
                    if c in '⸀⸁⸂⸄':
                        # ⸀ and ⸁ note the one word that follows; ⸂ and ⸄ run to ⸃ and ⸅.
                        marks.append([verse, here[1] + 1, (verse, here[1] + 1) if c in '⸀⸁' else None])
                    elif c in '⸃⸅':
                        next(m for m in reversed(marks) if not m[2])[2] = here
        words = collections.defaultdict(list)
        for w in ET.parse(glob.glob(f'{macula}/{number:02d}-*.xml')[0]).getroot().iter('w'):
            ref, at = w.get('ref').split('!')
            words[ref.split(' ')[1]].append((int(at), plain(w.text)))
        for verse, text in verses.items():
            if list(enumerate(map(plain, text), 1)) != sorted(words[verse]):
                sys.exit(f'{name} {verse}: other words than MACULA')
        notes = []
        for e in read('sblgntapp').iter():
            if e.tag == 'verse':
                verse = e.text.split(' ')[-1]
            elif e.tag == 'note':
                notes.append((verse, ' '.join(''.join(e.itertext()).split())))
        if len(notes) != len(marks):
            sys.exit(f'{name}: {len(notes)} notes, {len(marks)} marks')
        data, runs = collections.OrderedDict(), set()
        flat = [(v, i + 1, plain(w)) for v, text in verses.items() for i, w in enumerate(text)]
        index = {(v, i): n for n, (v, i, _) in enumerate(flat)}
        for (at, first, end), (verse, note) in zip(marks, notes):
            where = f'{name} {at}'
            # The apparatus opens no new verse for notes after a range of verses, as "60–61", that stand in its last one.
            label = re.match(r'(?:\d+:)?\d+–(\d+)', note)
            if label:
                runs.add((verse, f'{verse.split(":")[0]}:{label[1]}'))
            if not end or not (verse == at or (verse, at) in runs):
                sys.exit(f'{where}: the note does not fit its mark (listed under {verse})')
            try:
                text, editions, readings = parse_note(note)
            except ValueError as error:
                sys.exit(f'{where}: {error}')
            readings = [(f'+ {r}' if (name, at, r) in ALSO_ADDED else r, who) for r, who in readings]
            count['plus supplied'] += sum((name, at, r.removeprefix('+ ')) in ALSO_ADDED for r, _ in readings)
            span = [w for _, _, w in flat[index[at, first]:index[end] + 1]]
            if not matches(text, span):
                count['mismatched'] += 1
                print(f'{where}: noted {text!r}, printed {" ".join(span)!r}')
            if end[0] != at:
                runs.add((at, end[0]))
                count['over several verses'] += 1
                print(f'{where}: runs to {end[0]}: {text!r}')
            # The letter follows the last noted word, in a later verse if the note runs over.
            data.setdefault(end[0], []).append([end[1], text, editions, readings])
            count['notes'] += 1
            differs = ' '.join(r[1] for r in readings)
            kind = ('main' if is_main(differs) else
                    'only RP/TR' if set(differs.split()) <= {'RP', 'TR'} else 'other')
            count[kind] += 1
        for found in data.values():
            found.sort(key=lambda note: note[0])
        with open(f'{out}/{number:02d}.json', 'w', encoding='utf-8') as f:
            json.dump(data, f, ensure_ascii=False, separators=(',', ':'))
    print(dict(count))


if __name__ == '__main__':
    main(*sys.argv[1:])
