import { describe, expect, it, vi } from 'vitest';
import { LXX_BOOKS, LXX_REVISION, LXX_SOURCE, LXX_WORKS, lxxAssetVersion, counterpartStart, lxxBookUrl } from '@/io/lxxBooks';
import { sweteBookInfoFromDocument, sweteXmlToChapters } from '@/io/lxx';
import { parseXml } from '@/io/lowfat';
import { lxxVerseFingerprint, lxxWordParts, LXX_MORPH_REVISION, type LxxMorphology } from '@/io/lxxMorphology';
import type { LxxSyntax } from '@/io/lxxSyntax';
import { chapterCacheKey } from '@/persistence/db';
import { chapterKey, clearMemoryCache, loadChapter } from '@/io/sources';

const XML = `<TEI xmlns="http://www.tei-c.org/ns/1.0"><text><body>
  <div subtype="chapter" n="1"><head>I</head>
    <lg><l>Ψαλμὸς</l><note>B</note></lg>
    <div subtype="verse" n="5a"><p>ἐν <note>apparatus</note> ἀρχῇ</p></div>
    <div subtype="verse" n="9"><p>καί</p></div>
    <div subtype="verse" n="5b"><p>λόγος.</p></div>
  </div></body></text></TEI>`;

describe('Swete reading edition', () => {
  it('preserves Greek, headings, verse suffixes, and source order', () => {
    const [chapter] = sweteXmlToChapters(XML, { ...LXX_BOOKS[0]!, chapters: 1 });
    expect(chapter).toMatchObject({ sourceId: LXX_SOURCE, testament: 'ot', language: 'grc' });
    expect(chapter!.verses.map((verse) => verse.editionText)).toEqual([
      { label: '5a', heading: 'Ψαλμὸς', text: 'ἐν ἀρχῇ' },
      { label: '9', heading: '', text: 'καί' },
      { label: '5b', heading: '', text: 'λόγος.' },
    ]);
  });

  it('maps printed bracket fragments to single lexical tokens at their original indices', () => {
    const text = 'θ[εὸς λέγων], [ἀπ]ʼ [ ἐπὶ τῆς [γῆς.';
    const next = 'καὶ ἐγέ]νετο.';
    const xml = `<root><div subtype="chapter" n="1">
      <div subtype="verse" n="5"><p>${text}<note>[app. excluded]</note></p></div>
      <div subtype="verse" n="6"><p>${next}</p></div>
    </div></root>`;
    const [chapter] = sweteXmlToChapters(xml, { ...LXX_BOOKS[0]!, chapters: 1 }, {
      textRevision: LXX_REVISION, annotationRevision: LXX_MORPH_REVISION, work: '001',
      entries: [['θεός', 'masc nom sg', 'noun', 'high'], ['λέγω', '', 'participle', 'high'],
        ['ἀπό', '', 'preposition', 'high'], ['γῆ', 'fem gen sg', 'noun', 'high'],
        ['γίνομαι', '', 'verb', 'high']],
      verses: {
        '1:5': [lxxVerseFingerprint(text), [1, 2, 3, 0, 0, 0, 4]],
        '1:6': [lxxVerseFingerprint(next), [0, 5]],
      },
    });
    expect(chapter!.verses.map(verse => verse.editionText?.text)).toEqual([text, next]);
    expect(chapter!.verses.flatMap(verse => verse.tokens.map(word => [word.wordIndex, word.surface])))
      .toEqual([[1, 'θεὸς'], [2, 'λέγων'], [3, 'ἀπʼ'], [7, 'γῆς'], [2, 'ἐγένετο']]);
  });

  it('shows the Baruch TEI text exactly as written', () => {
    const book = LXX_BOOKS.find(({ num }) => num === 1050)!;
    const xml = `<root>
      <div subtype="chapter" n="1"><div subtype="verse" n="1"><p>ΚAI οὗτοι οἱ λόγοι τοῦ βιβλίου οὓς ἔγραψεν B αροὺχ υἱὸς Νηρίου υἱοῦ Μαασαίου υἱοῦ Σεδεκίου υἱοῦ Ἀσαδίου υἱοῦ Χελκίου ἐν Βαβυλῶνι,</p></div></div>
      <div subtype="chapter" n="2"><div subtype="verse" n="24"><p>καὶ οὐκ ἠκούσαμεν τῆς φωνῆς σου ἐργάσασθαι τῷ βασιλεῖ Βαβυλῶνος, καὶ ἔστησας τοὺς λόγους σου οὓς ἐλάλησας ἐν χερσὶν τῶν παίδων σου τῶν προφητῶν τοῦ ἐξενεχθῆναι τὰ ὀστᾶ βασιλέων ἡμῶν καὶ τὰ ὀστᾶ τῶν πατέρων ἡμῶν ἐκ τοῦ τόπου αὐτῶν.</p></div></div>
      <div subtype="chapter" n="3"><div subtype="verse" n="3"><p>ὅτι σὺ καθήμενος τὸν αἰῶνα, καὶ ἡμεῖς ἀπολλύμενοι τὸν αἰῶνα.</p></div></div>
      <div subtype="chapter" n="4"><div subtype="verse" n="1"><p>Αὕτη ἡ βίβλος τῶν προσταγμάτων τοῦ θεοῦ, καὶ ὁ νόμος ὁ ὑπάρχααον εἰς τὸν αἰώνα· πάντες οἵ κρατοῦντες αὐτὴν, εἰς ζωήν· οἱ δὲ καταλείποντες αὐτὴν ἀποθανοῦνται.</p></div></div>
      <div subtype="chapter" n="5"><div subtype="verse" n="1"><p>Ἔκδυσαι, Ἰερουσαλήμ, τὴν στολὴν τοῦ πένθους καὶ τῆς κακώσεως σου, καὶ ἔνδυσαι τὴν εὐπρέπειαν τῆς παρά τοῦ θεοῦ δόξης εἰς τὸν αἰῶνα.</p></div></div>
    </root>`;
    const chapters = sweteXmlToChapters(xml, book);
    expect(chapters.slice(1, 3).map(chapter => chapter.verses[0]?.editionText)).toMatchObject([
      { label: '24', text: 'καὶ οὐκ ἠκούσαμεν τῆς φωνῆς σου ἐργάσασθαι τῷ βασιλεῖ Βαβυλῶνος, καὶ ἔστησας τοὺς λόγους σου οὓς ἐλάλησας ἐν χερσὶν τῶν παίδων σου τῶν προφητῶν τοῦ ἐξενεχθῆναι τὰ ὀστᾶ βασιλέων ἡμῶν καὶ τὰ ὀστᾶ τῶν πατέρων ἡμῶν ἐκ τοῦ τόπου αὐτῶν.' },
      { label: '3', text: 'ὅτι σὺ καθήμενος τὸν αἰῶνα, καὶ ἡμεῖς ἀπολλύμενοι τὸν αἰῶνα.' },
    ]);
  });

  it('versions the bracket-aware cache while retaining keys for an offline upgrade', () => {
    // Works without a revision are cached as v2, so a corrected work must move past it or readers keep the old text.
    const genesis = LXX_WORKS.find((work) => work.bookNum === 1)!.morphologyRevision;
    expect(genesis).toBeGreaterThan(2);
    expect(chapterKey('ot', 1, 1, 'lxx')).toBe(`${LXX_SOURCE}-v${genesis}-lxx-syntax-2/1/1`);
    expect(chapterCacheKey(LXX_SOURCE, 1, 1, 'lxx-corpus-2')).toBe(`${LXX_SOURCE}-v${genesis}-lxx-corpus-2/1/1`);
    expect(chapterCacheKey(LXX_SOURCE, 1, 1, 'elision-2')).toBe(`${LXX_SOURCE}-v${genesis}-elision-2/1/1`);
    expect(chapterCacheKey(LXX_SOURCE, 32, 2, null)).toBe(`${LXX_SOURCE}-v${LXX_WORKS.find((work) => work.bookNum === 32)!.morphologyRevision}/32/2`);
  });

  it('yields no tokens or syntax for a stale fingerprint', () => {
    const text = 'λόγος, ἐστίν.';
    const xml = `<root><div subtype="chapter" n="1"><div subtype="verse" n="1"><p>${text}</p></div></div></root>`;
    const morphology: LxxMorphology = {
      textRevision: LXX_REVISION, annotationRevision: LXX_MORPH_REVISION, work: '001',
      entries: [['λόγος', 'N-NSM', 'noun', 'reviewed'], ['εἰμί', 'V-PAI-3S', 'verb', 'reviewed']],
      verses: { '1:1': [lxxVerseFingerprint(text), [1, 2]] },
    };
    const syntax: LxxSyntax = {
      version: 1, textRevision: LXX_REVISION, work: '001', rules: ['S-V'], clauses: [1],
      verses: { '1:1': [lxxVerseFingerprint(text), [1, 1, 1, 2]] },
    };
    const tokens = (m: LxxMorphology, s: LxxSyntax) =>
      sweteXmlToChapters(xml, { ...LXX_BOOKS[0]!, chapters: 1 }, m, s)[0]!.verses[0]!.tokens;
    expect(tokens(morphology, syntax)[0]).toMatchObject({ syntax: { role: 's' } });
    expect(tokens({ ...morphology, verses: { '1:1': ['stale', [1, 2]] } }, syntax)).toEqual([]);
    const unsynced = tokens(morphology, { ...syntax, verses: { '1:1': ['stale', [1, 1, 1, 2]] } });
    expect(unsynced).toHaveLength(2);
    expect(unsynced[0]!.syntax).toBeUndefined();
  });

  it('requires a complete, ordered set of chapters', () => {
    expect(() => sweteXmlToChapters(XML, LXX_BOOKS[0]!)).toThrow('Incomplete Greek text');
  });

  it('keeps the Hebrew and Greek chapter caches separate and deduplicates a Greek book load', async () => {
    const xml = XML.replace('n="1"><head>I</head>', 'n="CHAPTER"><head>I</head>');
    const body = `<root>${Array.from({ length: 50 }, (_, i) =>
      xml.replace('CHAPTER', String(i + 1))).join('')}</root>`;
    const version = lxxAssetVersion(1);
    expect(version).toMatch(/^lxx-syntax-2(-[a-f0-9]{16}){3}$/);
    expect(lxxAssetVersion(8)).not.toBe(version);
    const upstream = `${lxxBookUrl(1)}?v=${version}`;
    const fetch = vi.fn(async (url: string) => url === upstream
      ? new Response(body)
      : new Response(null, { status: 404 }));
    vi.stubGlobal('fetch', fetch);
    clearMemoryCache();
    try {
      expect(chapterKey('ot', 1, 1, 'lxx')).not.toBe(chapterKey('ot', 1, 1));
      const [first, second] = await Promise.all([
        loadChapter('ot', 1, 1, 'lxx'),
        loadChapter('ot', 1, 2, 'lxx'),
      ]);
      expect(first).toMatchObject({ sourceId: LXX_SOURCE, chapter: 1 });
      expect(second).toMatchObject({ sourceId: LXX_SOURCE, chapter: 2 });
      expect(fetch.mock.calls.map(([url]) => url).sort()).toEqual([
        `/lxx-morph/001.json?v=${version}-${LXX_WORKS.find((work) => work.bookNum === 1)!.morphologyRevision}`,
        `/lxx-syntax/001.json?v=${version}`,
        upstream,
      ]);
    } finally {
      clearMemoryCache();
      vi.unstubAllGlobals();
    }
  });

  it('keeps native Jonah references and leaves the text unchanged', () => {
    const book = LXX_BOOKS.find((entry) => entry.num === 32)!;
    const verse = '⁵καὶ ἐγώ εἶπα Ἀπῶσμαι ἐξ ὀφθαλμῶν σου· ἄρα προσθήσω τοῦ ἐπιβλέψαι πρὸς τὸν ναὸν τὸν ἅγιόν σου;';
    const source = ['ΚΑΙ ἐγένετο', verse, 'καὶ', 'ἐν σκιῷ'];
    const labels = [1, 5, 1, 5];
    const xml = `<root>${source.map((line, i) =>
      `<div subtype="chapter" n="${i + 1}"><div subtype="verse" n="${labels[i]}"><p>${line}</p></div></div>`,
    ).join('')}</root>`;
    const chapters = sweteXmlToChapters(xml, book);
    expect(chapters.map((chapter) => chapter.verses[0]?.ref)).toEqual([
      'Jonah 1:1', 'Jonah 2:5', 'Jonah 3:1', 'Jonah 4:5',
    ]);
    expect(chapters[1]!.verses[0]!.editionText).toEqual({ label: '5', heading: '', text: verse });
    for (const chapter of chapters) {
      expect(counterpartStart(32, chapter.chapter, 'lxx')).toEqual({ chapter: chapter.chapter });
      expect(counterpartStart(32, chapter.chapter, 'hebrew')).toEqual({ chapter: chapter.chapter });
    }
    expect(counterpartStart(32, 5, 'lxx')).toBeUndefined();
  });

  it('keeps Swete Nahum references and leaves the text unchanged', () => {
    const book = LXX_BOOKS.find((entry) => entry.num === 34)!;
    const xml = `<root>
      <div subtype="chapter" n="1">
        <div subtype="verse" n="1"><p>Λῆμμα Νινευή</p></div>
        <div subtype="verse" n="15"><p>ἰδοὺ ἐπὶ τὰ ὄρη</p></div>
      </div>
      <div subtype="chapter" n="2"><div subtype="verse" n="1"><p>Συντετέλεσται, ἐξῆρται·</p></div></div>
      <div subtype="chapter" n="3"><div subtype="verse" n="1"><p>οὐ ψηλαφηθήσεται θήρα.</p></div></div>
    </root>`;
    const chapters = sweteXmlToChapters(xml, book);
    expect(chapters.flatMap((chapter) => chapter.verses.map((verse) => verse.ref)))
      .toEqual(['Nahum 1:1', 'Nahum 1:15', 'Nahum 2:1', 'Nahum 3:1']);
    expect(chapters[0]!.verses.map((verse) => verse.editionText)).toMatchObject([
      { text: 'Λῆμμα Νινευή' },
      { text: 'ἰδοὺ ἐπὶ τὰ ὄρη' },
    ]);
    expect(chapters[2]!.verses[0]!.editionText?.text).toBe('οὐ ψηλαφηθήσεται θήρα.');
  });

  it('switches Nahum chapter openings across the split messenger passage', () => {
    for (const edition of ['hebrew', 'lxx'] as const) {
      expect(counterpartStart(34, 1, edition)).toEqual({ chapter: 1 });
      expect(counterpartStart(34, 3, edition)).toEqual({ chapter: 3 });
      expect(counterpartStart(34, 4, edition)).toBeUndefined();
    }
    expect(counterpartStart(34, 2, 'lxx')).toEqual({ chapter: 2, verse: 1 });
    expect(counterpartStart(34, 2, 'hebrew')).toEqual({ chapter: 1, verse: 15 });
  });

  it('maps the three Habakkuk chapter openings to the corresponding WLC passages', () => {
    for (const edition of ['hebrew', 'lxx'] as const) {
      for (const chapter of [1, 2, 3]) {
        expect(counterpartStart(35, chapter, edition)).toEqual({ chapter });
      }
      expect(counterpartStart(35, 4, edition)).toBeUndefined();
    }
  });

  it('anchors Zephaniah edition changes to the corresponding chapter openings', () => {
    for (const edition of ['hebrew', 'lxx'] as const) {
      expect(counterpartStart(36, 1, edition)).toEqual({ chapter: 1 });
      expect(counterpartStart(36, 2, edition)).toEqual({ chapter: 2 });
      expect(counterpartStart(36, 4, edition)).toBeUndefined();
    }
    expect(counterpartStart(36, 3, 'lxx')).toEqual({ chapter: 2, verse: 15 });
    expect(counterpartStart(36, 3, 'hebrew')).toEqual({ chapter: 3, verse: 2 });
  });

  it('maps chapter openings across combined Psalms and moved Jeremiah passages', () => {
    expect(counterpartStart(19, 23, 'hebrew')).toEqual({ chapter: 22 });
    expect(counterpartStart(19, 22, 'lxx')).toEqual({ chapter: 23 });
    expect(counterpartStart(19, 10, 'hebrew')).toEqual({ chapter: 9, verse: 22 });
    expect(counterpartStart(19, 116, 'hebrew')).toEqual({ chapter: 114 });
    expect(counterpartStart(19, 151, 'lxx')).toBeUndefined();
    expect(counterpartStart(24, 31, 'hebrew')).toEqual({ chapter: 38 });
    expect(counterpartStart(24, 38, 'lxx')).toEqual({ chapter: 31 });
    expect(counterpartStart(24, 46, 'hebrew')).toEqual({ chapter: 26, verse: 2 });
    expect(counterpartStart(2, 1, 'hebrew')).toEqual({ chapter: 1 });
    expect(counterpartStart(1023, 1, 'lxx')).toBeUndefined();
  });

  it('handles Isaiah 32:head verse divisions as headings on the following verse', () => {
    const xml = `<TEI xmlns="http://www.tei-c.org/ns/1.0"><text><body><div type="edition">
      <div subtype="chapter" n="32">
        <div subtype="verse" n="head"><p>Τάδε λέγει Κύριος</p></div>
        <div subtype="verse" n="1"><p>ἰδοὺ γὰρ βασιλεὺς δίκαιος βασιλεύσει, καὶ ἄρχοντες μετὰ κρίσεως ἄρυβήσεται</p></div>
      </div>
    </div></body></text></TEI>`;
    const book = sweteBookInfoFromDocument(parseXml(xml), { num: 23, name: 'Isaiah', abbr: 'Isa' });
    expect(book.chapterLabels).toEqual(['32']);
    const [chapter] = sweteXmlToChapters(xml, book);
    expect(chapter!.verses).toHaveLength(1);
    expect(chapter!.verses[0]).toMatchObject({
      ref: 'Isaiah 32:1',
      editionText: { label: '1', heading: 'Τάδε λέγει Κύριος', text: 'ἰδοὺ γὰρ βασιλεὺς δίκαιος βασιλεύσει, καὶ ἄρχοντες μετὰ κρίσεως ἄρυβήσεται' },
    });
  });

  it('parses chapterless works like Letter of Jeremiah with native verse-only references', () => {
    const xml = `<TEI xmlns="http://www.tei-c.org/ns/1.0"><text><body><div type="edition">
      <head>ΕΠΙΣΤΟΛΗ ΙΕΡΕΜΙΟΥ</head>
      <p>Ἀντίγραφον ἐπιστολῆς</p>
      <div subtype="verse" n="1"><p>Διὰ τὰς ἁμαρτίας ὑμῶν ἃς ἡμαρτήκατε ἐναντίον τοῦ θεοῦ ἀχθήσεσθε εἰς Βαβυλῶνα αἰχμάλωτοι ὑπὸ Ναβουχοδονοσὸρ βασιλέως τῶν Βαβυλωνίων.</p></div>
      <div subtype="verse" n="2"><p>εἰσελθόντες οὖν εἰς Βαβυλῶνα ἔσεσθε ἐκεῖ ἔτη πλείονα καὶ χρόνον μακρὸν ἕως γενεῶν ἑπτά· μετὰ τοῦτο δὲ ἐξάξω ὑμᾶς ἐκεῖθεν μετʼ εἰρήνης.</p></div>
    </div></body></text></TEI>`;
    const book = sweteBookInfoFromDocument(parseXml(xml), { num: 1052, name: 'Letter of Jeremiah', abbr: 'EpJer' });
    expect(book).toMatchObject({ chapters: 1, chapterLabels: [''] });
    const [chapter] = sweteXmlToChapters(xml, book);
    expect(chapter!.chapterLabel).toBe('');
    expect(chapter!.verses.map((v) => ({ ref: v.ref, heading: v.editionText?.heading, text: v.editionText?.text }))).toEqual([
      { ref: 'Letter of Jeremiah 1', heading: 'Ἀντίγραφον ἐπιστολῆς', text: 'Διὰ τὰς ἁμαρτίας ὑμῶν ἃς ἡμαρτήκατε ἐναντίον τοῦ θεοῦ ἀχθήσεσθε εἰς Βαβυλῶνα αἰχμάλωτοι ὑπὸ Ναβουχοδονοσὸρ βασιλέως τῶν Βαβυλωνίων.' },
      { ref: 'Letter of Jeremiah 2', heading: '', text: 'εἰσελθόντες οὖν εἰς Βαβυλῶνα ἔσεσθε ἐκεῖ ἔτη πλείονα καὶ χρόνον μακρὸν ἕως γενεῶν ἑπτά· μετὰ τοῦτο δὲ ἐξάξω ὑμᾶς ἐκεῖθεν μετʼ εἰρήνης.' },
    ]);
  });

  it('parses Odes IVa/IVb labels and verseless poetic divisions like Ode 14', () => {
    const xml = `<TEI xmlns="http://www.tei-c.org/ns/1.0"><text><body><div type="edition">
      <div subtype="chapter" n="iva"><div subtype="verse" n="1"><p>Κύριε εἰσακήκοα</p></div></div>
      <div subtype="chapter" n="ivb"><div subtype="verse" n="9"><p>ποταμῶν ῥαγήσεται</p></div></div>
      <div subtype="chapter" n="14">
        <head>XIV</head>
        <lg><l>Ὕμνος ἑωθινός.</l><l>Δόξα ἐν ὑψίστοις θεῷ,</l></lg>
        <lg><l>καὶ ἐπὶ γῆς εἰρήνη,</l></lg>
      </div>
    </div></body></text></TEI>`;
    const book = sweteBookInfoFromDocument(parseXml(xml), { num: 1028, name: 'Odes', abbr: 'Odes' });
    expect(book.chapterLabels).toEqual(['iva', 'ivb', '14']);
    const chapters = sweteXmlToChapters(xml, book);
    expect(chapters.map((c) => c.chapterLabel)).toEqual(['iva', 'ivb', '14']);
    expect(chapters[2]!.verses.map((v) => [v.ref, v.editionText?.text])).toEqual([
      ['Odes 14:1', 'Ὕμνος ἑωθινός.'],
      ['Odes 14:2', 'Δόξα ἐν ὑψίστοις θεῷ,'],
      ['Odes 14:3', 'καὶ ἐπὶ γῆς εἰρήνη,'],
    ]);
  });

  it('normalizes mixed-script OCR homoglyphs and leading markers in lookup form while preserving printed spans', () => {
    expect(lxxWordParts('Aἴγυπτον,')).toEqual({
      before: '', printed: 'Aἴγυπτον', word: 'Αἴγυπτον', after: ',',
    });
    expect(lxxWordParts('’lσραὴλ')).toEqual({
      before: '’', printed: 'lσραὴλ', word: 'Ισραὴλ', after: '',
    });
    expect(lxxWordParts('ΚAI')).toEqual({
      before: '', printed: 'ΚAI', word: 'ΚΑΙ', after: '',
    });
    expect(lxxWordParts('(10b)καὶ')).toEqual({
      before: '(10b)', printed: 'καὶ', word: 'καὶ', after: '',
    });
    expect(lxxWordParts('(⁴ª)Ναβουχοδονοσόρ,')).toEqual({
      before: '(⁴ª)', printed: 'Ναβουχοδονοσόρ', word: 'Ναβουχοδονοσόρ', after: ',',
    });
    expect(lxxWordParts('XXXIIκαὶ')).toEqual({
      before: 'XXXII', printed: 'καὶ', word: 'καὶ', after: '',
    });
    expect(lxxWordParts('IVἤκουσεν')).toEqual({
      before: 'IV', printed: 'ἤκουσεν', word: 'ἤκουσεν', after: '',
    });
    expect(lxxWordParts('XXXII')).toBeUndefined();
    expect(lxxWordParts('A')).toBeUndefined();
    expect(lxxWordParts('o')).toBeUndefined();
  });

  it('aligns canonical Hebrew and LXX books including Kingdoms/Samuel-Kings, Judges, Ezra-Nehemiah, Daniel, Joel, and Malachi', () => {
    // 1-2 Samuel <-> 1-2 Kingdoms, 1-2 Kings <-> 3-4 Kingdoms
    expect(counterpartStart(9, 17, 'hebrew')).toEqual({ chapter: 17 });
    expect(counterpartStart(11, 18, 'lxx')).toEqual({ chapter: 18 });
    // Judges <-> Judges (Alexandrinus)
    expect(counterpartStart(7, 5, 'hebrew')).toEqual({ bookNum: 1008, chapter: 5 });
    expect(counterpartStart(1008, 5, 'lxx')).toEqual({ bookNum: 7, chapter: 5 });
    // Ezra + Nehemiah <-> 2 Esdras
    expect(counterpartStart(15, 3, 'hebrew')).toEqual({ bookNum: 1018, chapter: 3 });
    expect(counterpartStart(16, 2, 'hebrew')).toEqual({ bookNum: 1018, chapter: 12 });
    expect(counterpartStart(1018, 12, 'lxx')).toEqual({ bookNum: 16, chapter: 2 });
    // Daniel <-> Daniel (Theodotion / Old Greek)
    expect(counterpartStart(27, 7, 'hebrew')).toEqual({ bookNum: 1057, chapter: 7 });
    expect(counterpartStart(1056, 7, 'lxx')).toEqual({ bookNum: 27, chapter: 7 });
    // Joel & Malachi chapter differences
    expect(counterpartStart(29, 3, 'hebrew')).toEqual({ chapter: 2, verse: 28 });
    expect(counterpartStart(29, 3, 'lxx')).toEqual({ chapter: 4 });
    expect(counterpartStart(39, 4, 'lxx')).toEqual({ chapter: 3, verse: 19 });
  });
});
