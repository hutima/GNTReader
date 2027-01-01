import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { ReadingToken, ReadingVerse } from '@/domain/schema';
import { sweteXmlToChapters } from '@/io/lxx';
import { LXX_BOOKS, LXX_REVISION, LXX_SOURCE, LXX_WORKS } from '@/io/lxxBooks';
import { LXX_MORPH_REVISION, lxxVerseFingerprint, type LxxMorphology } from '@/io/lxxMorphology';
import {
  LXX_SYNTAX_SCHEMA_VERSION,
  LxxSyntaxSchema,
  lxxTokenSyntax,
  type LxxSyntax,
} from '@/io/lxxSyntax';
import { useAppStore } from '@/state/store';
import { DetailPanel } from '@/ui/DetailPanel';
import { humanizeClauseRule, ownClausePart, participleUse, roleLabel } from '@/ui/syntax';
import { VerseView } from '@/ui/VerseView';

afterEach(() => {
  useAppStore.getState().selectToken(null);
});

describe('LXX syntax schema and helpers', () => {
  const rawV1 = 'καὶ εἶπεν ὁ θεός';
  const rawV2 = 'πρὸς Ἰωνᾶν.';
  const syntax: LxxSyntax = {
    version: LXX_SYNTAX_SCHEMA_VERSION,
    textRevision: LXX_REVISION,
    work: '041',
    rules: ['V-S-ADV'],
    clauses: [1],
    verses: {
      '1:1': [lxxVerseFingerprint(rawV1), [0, 0, 1, 2, 1, 1, 1, 1]],
      '1:2': [lxxVerseFingerprint(rawV2), [1, 8, 1, 8]],
    },
  };

  it('validates schema and resolves cross-verse shared clauseIds', () => {
    expect(LxxSyntaxSchema.parse(syntax)).toEqual(syntax);
    expect(lxxTokenSyntax(syntax, 32, '1:1', rawV1, 4, 0)).toBeUndefined(); // conjunction `-`
    expect(lxxTokenSyntax(syntax, 32, '1:1', rawV1, 4, 1)).toEqual({
      role: 'v',
      clauseId: `${LXX_SOURCE}:32:c1`,
      clauseRule: 'V-S-ADV',
    });
    expect(lxxTokenSyntax(syntax, 32, '1:2', rawV2, 2, 0)).toEqual({
      role: 'adv',
      clauseId: `${LXX_SOURCE}:32:c1`,
      clauseRule: 'V-S-ADV',
    });
  });

  it('degrades to undefined on fingerprint or chunk-count mismatch', () => {
    expect(lxxTokenSyntax(syntax, 32, '1:1', 'different text', 4, 1)).toBeUndefined();
    expect(lxxTokenSyntax(syntax, 32, '1:1', rawV1, 3, 1)).toBeUndefined();
    expect(lxxTokenSyntax(undefined, 32, '1:1', rawV1, 4, 1)).toBeUndefined();
  });

  it('humanizes clause rules containing numbered roles like O2', () => {
    expect(humanizeClauseRule('V-S-O-O2')).toBe('Verb · Subject · Object · Second obj');
    expect(humanizeClauseRule('DetCL')).toBe('');
    expect(ownClausePart('V-O', 'v')).toBe(0);
    expect(ownClausePart('ADV-ADV-V', 'adv')).toBe(-1); // either of the two
    expect(ownClausePart('V-O', undefined)).toBe(-1);
    expect(roleLabel('aux', true)).toBe('Auxiliary');
    expect(roleLabel('aux')).toBe('Outside the clause');
    expect(participleUse({ use: 'noun', role: 's' })?.label).toBe('Used as a noun: subject');
  });

  it('attaches syntax to annotated tokens and lxxExtraSyntax to un-lemmatized words', () => {
    const jonah = LXX_BOOKS.find((b) => b.num === 32)!;
    const vText = 'καὶ εἶπεν ὁ θεός.';
    const xml = `<root>
      <div subtype="chapter" n="1">
        <div subtype="verse" n="1"><p>${vText}</p></div>
      </div>
      <div subtype="chapter" n="2"><div subtype="verse" n="1"><p>καὶ.</p></div></div>
      <div subtype="chapter" n="3"><div subtype="verse" n="1"><p>καὶ.</p></div></div>
      <div subtype="chapter" n="4"><div subtype="verse" n="1"><p>καὶ.</p></div></div>
    </root>`;
    // Leave word 4 ("θεός.") without a morph entry (id=0) to verify lxxExtraSyntax.
    const morph: LxxMorphology = {
      textRevision: LXX_REVISION,
      annotationRevision: LXX_MORPH_REVISION,
      work: '041',
      entries: [
        ['καί', '', 'conjunction', 'high'],
        ['λέγω', 'AAI3S', 'verb', 'high'],
        ['ὁ', 'NSM', 'article', 'high'],
      ],
      verses: { '1:1': [lxxVerseFingerprint(vText), [1, 2, 3, 0]] },
    };
    const syn: LxxSyntax = {
      version: 1,
      textRevision: LXX_REVISION,
      work: '041',
      rules: ['V-S'],
      clauses: [1],
      verses: { '1:1': [lxxVerseFingerprint(vText), [0, 0, 1, 2, 1, 1, 1, 1]] },
    };
    const chapters = sweteXmlToChapters(xml, jonah, morph, syn);
    const v1 = chapters[0]!.verses[0]!;
    expect(v1.tokens).toHaveLength(3);
    expect(v1.tokens[1]!.syntax).toEqual({
      role: 'v',
      clauseId: `${LXX_SOURCE}:32:c1`,
      clauseRule: 'V-S',
    });
    expect(v1.lxxExtraSyntax).toEqual({
      '4': { role: 's', clauseId: `${LXX_SOURCE}:32:c1`, clauseRule: 'V-S' },
    });
  });
});

describe('LXX colored syntax highlighting and DetailPanel provenance', () => {
  const clauseId = `${LXX_SOURCE}:32:c1`;
  const tokens: ReadingToken[] = [
    {
      id: 't1', sourceId: LXX_SOURCE, testament: 'ot', language: 'grc',
      book: 'Jonah', bookNum: 32, chapter: 1, verse: 1, wordIndex: 1, subIndex: 0,
      surface: 'εἶπεν', lemma: 'λέγω', pos: 'verb', provenance: 'converted',
      lxxAnnotation: { parsing: 'AAI3S', confidence: 'high', verseLabel: '1' },
      syntax: { role: 'v', clauseId, clauseRule: 'V-S' },
    },
    {
      id: 't2', sourceId: LXX_SOURCE, testament: 'ot', language: 'grc',
      book: 'Jonah', bookNum: 32, chapter: 1, verse: 1, wordIndex: 2, subIndex: 0,
      surface: 'ὁ', lemma: 'ὁ', pos: 'article', provenance: 'converted',
      lxxAnnotation: { parsing: 'NSM', confidence: 'high', verseLabel: '1' },
      syntax: { role: 's', clauseId, clauseRule: 'V-S' },
    },
  ];
  const verse: ReadingVerse = {
    id: `${LXX_SOURCE}:Jonah 1:1`, ref: 'Jonah 1:1', testament: 'ot', language: 'grc',
    book: 'Jonah', bookNum: 32, chapter: 1, verse: 1, tokens,
    editionText: { label: '1', text: 'εἶπεν ὁ θεός.', heading: '' },
    lxxExtraSyntax: { '3': { role: 's', clauseId, clauseRule: 'V-S' } },
  };

  it('applies syn-* highlight classes to LXX clause-mates including lxxExtraSyntax words', () => {
    const { container, rerender } = render(
      <VerseView
        verse={verse}
        mode="original"
        selectedId="t1"
        selectedClauseId={clauseId}
        syntaxOn={true}
        vocabOn={false}
        holdToSelect={true}
        knownLexemes={new Set()}
        knownParses={new Set()}
        onMark={() => {}}
        onSelect={() => {}}
      />,
    );
    const spans = container.querySelectorAll('.token');
    expect(spans).toHaveLength(3);
    expect(spans[0]!.className).toContain('syn-v');
    expect(spans[1]!.className).toContain('syn-s');
    expect(spans[2]!.className).toContain('syn-s');

    rerender(
      <VerseView
        verse={verse}
        mode="original"
        selectedId="t1"
        selectedClauseId={clauseId}
        syntaxOn={false}
        vocabOn={false}
        holdToSelect={true}
        knownLexemes={new Set()}
        knownParses={new Set()}
        onMark={() => {}}
        onSelect={() => {}}
      />,
    );
    container.querySelectorAll('.token').forEach((el) => {
      expect(el.className).not.toMatch(/\bsyn-/);
    });
  });

  it('shows Automated · provisional provenance in DetailPanel for LXX only', () => {
    act(() => {
      useAppStore.getState().selectToken(tokens[0]!);
    });
    const { rerender } = render(<DetailPanel />);
    expect(screen.getByText('Verb', { selector: '.syn-chip' })).toBeInTheDocument();
    const order = screen.getByText('Clause order').nextElementSibling!;
    expect(order).toHaveTextContent('Verb · Subject');
    expect(order.querySelector('strong')).toHaveTextContent('Verb');
    expect(screen.getByText(/Automated · provisional/)).toBeInTheDocument();

    const gntToken: ReadingToken = {
      id: 'gnt1', sourceId: 'macula-greek-sblgnt-lowfat', testament: 'gnt', language: 'grc',
      book: 'John', bookNum: 4, chapter: 1, verse: 1, wordIndex: 3, subIndex: 0,
      surface: 'ἦν', lemma: 'εἰμί', pos: 'verb', provenance: 'given',
      syntax: { role: 'vc', clauseId: 'gnt-c1', clauseRule: 'P-VC-S' },
    };
    act(() => {
      useAppStore.getState().selectToken(gntToken);
    });
    rerender(<DetailPanel />);
    expect(screen.getByText('Copula complement')).toBeInTheDocument();
    expect(screen.queryByText(/Automated · provisional/)).not.toBeInTheDocument();
  });
});

describe('generated LXX syntax assets', () => {
  it('validates every generated public/lxx-syntax/<work>.json against LxxSyntaxSchema', () => {
    const dir = join(__dirname, '..', 'public', 'lxx-syntax');
    const checked: string[] = [];
    for (const w of LXX_WORKS) {
      const file = join(dir, `${w.work}.json`);
      if (!existsSync(file)) continue;
      const parsed = LxxSyntaxSchema.safeParse(JSON.parse(readFileSync(file, 'utf8')));
      expect(parsed.success, `Invalid syntax JSON for ${w.work}`).toBe(true);
      if (parsed.success) expect(parsed.data.work).toBe(w.work);
      checked.push(w.work);
    }
    expect(checked.length).toBeGreaterThan(0);
  });

  it('attaches real 014 syntax (post-OCR) to Swete verses and highlights on tap in UI', () => {
    const morphPath = join(__dirname, '..', 'public', 'lxx-morph', '014.json');
    const synPath = join(__dirname, '..', 'public', 'lxx-syntax', '014.json');
    if (!existsSync(morphPath) || !existsSync(synPath)) return;

    const morph = JSON.parse(readFileSync(morphPath, 'utf8')) as LxxMorphology;
    const syn = LxxSyntaxSchema.parse(JSON.parse(readFileSync(synPath, 'utf8')));
    const book = LXX_BOOKS.find((b) => b.num === 12)!;
    const singleChapterBook = { ...book, chapters: 1 };
    const v1 = 'Και ἠθέτησεν Μωὰβ ἐν Ἰσραὴλ μετὰ τὸ ἀποθανεῖν Ἀχαάβ.';
    const v6 = 'καὶ εἶπαν πρὸς αὐτόν Ἀνὴρ ἀνέβη εἰς συνάντησιν ἡμῶν καὶ εἶπεν πρὸς ἡμᾶς Δεῦτε ἐπιστράφητε πρὸς τὸν βασιλέα τὸν ἀποστείλαντα ὑμᾶς καὶ λαλήσατε πρὸς αὐτόν Τάδε λέγει Κύριος Εἰ παρὰ τὸ μὴ εἶναι θεὸν ἐν Ἰσραὴλ σὺ πορεύῃ ζητῆσαι ἐν τῇ Βάαλ μυῖαν θεὸν Ἀκκαρών ; οὐχ οὕτως· ἡ κλίνη ἐφ’ ἧς ἀνέβης ὅτι οὐ καταβήσῃ ἀπ’ αὐτῆς, ὅτι θανάτῳ ἀποθανῇ.';
    const xml = `<root><div subtype="chapter" n="1"><div subtype="verse" n="1"><p>${v1}</p></div><div subtype="verse" n="6"><p>${v6}</p></div></div></root>`;
    const chapters = sweteXmlToChapters(xml, singleChapterBook, morph, syn);
    const verse6 = chapters[0]!.verses[1]!;
    expect(verse6.tokens.some((t) => t.surface === 'ἐπιστράφητε' && Boolean(t.syntax?.clauseId))).toBe(true);
    expect(verse6.tokens.some((t) => t.surface === 'λέγει' && t.lemma === 'λέγω' && Boolean(t.syntax?.clauseId))).toBe(true);

    const target = verse6.tokens.find((t) => t.surface === 'λέγει' && Boolean(t.syntax?.clauseId))!;
    const { container, rerender } = render(
      <VerseView
        verse={verse6}
        mode="original"
        selectedId={null}
        selectedClauseId={null}
        syntaxOn={true}
        vocabOn={false}
        holdToSelect={true}
        knownLexemes={new Set()}
        knownParses={new Set()}
        onMark={() => {}}
        onSelect={(tok) => act(() => useAppStore.getState().selectToken(tok))}
      />,
    );
    fireEvent.click(screen.getByText('λέγει'));
    const selected = useAppStore.getState().selectedToken;
    expect(selected?.id).toBe(target.id);
    expect(selected?.syntax?.role).toBeTruthy();

    rerender(
      <VerseView
        verse={verse6}
        mode="original"
        selectedId={selected!.id}
        selectedClauseId={selected!.syntax!.clauseId!}
        selectedSentence={selected!.syntax!.sentence}
        syntaxOn={true}
        vocabOn={false}
        holdToSelect={true}
        knownLexemes={new Set()}
        knownParses={new Set()}
        onMark={() => {}}
        onSelect={() => {}}
      />,
    );
    expect(container.querySelectorAll('[class*="syn-"]').length).toBeGreaterThan(0);

    render(<DetailPanel />);
    expect(screen.getByText(/Automated · provisional/)).toBeInTheDocument();
  });
});
