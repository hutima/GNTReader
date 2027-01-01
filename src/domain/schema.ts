import { z } from 'zod';

/**
 * The reading-domain model. Deliberately FLAT — no syntax graph, no
 * relations, no layout (ADR-0001). Adapters read only the `<w>` leaves of
 * MACULA Lowfat XML; the `<wg>` hierarchy is ignored.
 *
 * Vocabulary enums are broad and additive; consumers must degrade gracefully
 * on values they do not handle (same doctrine as the reference schema).
 */

export const TestamentSchema = z.enum(['gnt', 'ot']);
export type Testament = z.infer<typeof TestamentSchema>;

export const ReadingLanguageSchema = z.enum(['grc', 'hbo']);
export type ReadingLanguage = z.infer<typeof ReadingLanguageSchema>;

export const PartOfSpeechSchema = z.enum([
  'noun',
  'propernoun',
  'pronoun',
  'verb',
  'participle',
  'infinitive',
  'adjective',
  'adverb',
  'article',
  'preposition',
  'conjunction',
  'particle',
  'interjection',
  'numeral',
  'determiner',
  'unknown',
]);
export type PartOfSpeech = z.infer<typeof PartOfSpeechSchema>;

export const GrammaticalCaseSchema = z.enum([
  'nominative',
  'genitive',
  'dative',
  'accusative',
  'vocative',
]);
export const GenderSchema = z.enum(['masculine', 'feminine', 'neuter', 'common', 'both']);
export const NumberSchema = z.enum(['singular', 'dual', 'plural']);
export const PersonSchema = z.enum(['first', 'second', 'third']);
export const TenseSchema = z.enum([
  'present',
  'imperfect',
  'future',
  'aorist',
  'perfect',
  'pluperfect',
]);
export const VoiceSchema = z.enum(['active', 'middle', 'passive', 'middlepassive']);
export const MoodSchema = z.enum([
  'indicative',
  'subjunctive',
  'optative',
  'imperative',
  'infinitive',
  'participle',
]);
export const DegreeSchema = z.enum(['positive', 'comparative', 'superlative']);
/** Hebrew nominal state. */
export const StateSchema = z.enum(['absolute', 'construct', 'determined']);

export const MorphologySchema = z
  .object({
    case: GrammaticalCaseSchema.optional(),
    gender: GenderSchema.optional(),
    number: NumberSchema.optional(),
    person: PersonSchema.optional(),
    tense: TenseSchema.optional(),
    voice: VoiceSchema.optional(),
    mood: MoodSchema.optional(),
    degree: DegreeSchema.optional(),
    state: StateSchema.optional(),
    /**
     * Free-form extras without schema churn. Used for: `morph` (compact
     * source code, e.g. "V-IAI-3S"/"Ncfsa"), Hebrew `stem` (binyan), verb
     * `type` (qatal/wayyiqtol/…), `lang` ("A" marks Aramaic sections).
     */
    extra: z.record(z.string()).optional(),
  })
  .strict();
export type Morphology = z.infer<typeof MorphologySchema>;

export const ReadingTokenSchema = z.object({
  /** Stable per-token id from the source (`xml:id`), unique corpus-wide. */
  id: z.string(),
  sourceId: z.string(),
  testament: TestamentSchema,
  language: ReadingLanguageSchema,
  book: z.string(),
  bookNum: z.number().int().positive(),
  chapter: z.number().int().positive(),
  verse: z.number().int().positive(),
  /**
   * 1-based word position within the verse, from the source ref ("!N").
   * Hebrew is morpheme-segmented: morphemes of one written word SHARE a
   * wordIndex and are ordered by `subIndex`. Never dedupe by wordIndex.
   */
  wordIndex: z.number().int().positive(),
  /** 0-based position among tokens sharing (verse, wordIndex). */
  subIndex: z.number().int().nonnegative().default(0),
  /** The word as written (polytonic Greek / pointed Hebrew, verbatim). */
  surface: z.string(),
  /** Trailing separator from the source (`after`): space, punctuation, or
   *  absent — Hebrew prefixes join their host with no space. */
  after: z.string().optional(),
  lemma: z.string().optional(),
  /** Source-provided romanization (Hebrew only; Greek sources carry none). */
  transliteration: z.string().optional(),
  /** Token-level English gloss from the source (never a translation text). */
  gloss: z.string().optional(),
  /** Strong's number, digits with optional letter suffix, no G/H prefix. */
  strong: z.string().optional(),
  pos: PartOfSpeechSchema.optional(),
  morphology: MorphologySchema.optional(),
  /**
   * Lightweight syntax, read from the MACULA `<wg>` tree (see lowfat.ts): the
   * word's grammatical role plus an id + rule for its innermost clause. Enough
   * to label a word's function and highlight its clause-mates — NOT a full
   * syntax graph (ADR-0001 amendment, 2026-07-06). Role codes are raw and
   * open (s, v, o, io, p, vc, adv, aux, pp…); consumers map/degrade.
   */
  syntax: z
    .object({
      role: z.string().optional(),
      /** Shared by every token in the same innermost clause. */
      clauseId: z.string().optional(),
      /** The clause's constituent-order rule, e.g. "S-VC-P". */
      clauseRule: z.string().optional(),
      /**
       * What a Greek participle's whole clause does, where the source tree says:
       * `role` above is then only its place inside that clause (usually "v").
       */
      participle: z.object({ use: z.string(), role: z.string().optional() }).optional(),
      /**
       * The word's place in its sentence: see sentences.ts. In the Hebrew source a
       * sentence is always one verse.
       */
      sentence: z.object({
        /** Shared by the sentence's words. */
        id: z.string(),
        /** "1:1–4" */
        range: z.string(),
        /** Number of the word's clause in the sentence. */
        clause: z.number().int().positive(),
        /** The word begins or ends its clause. */
        opens: z.boolean().optional(),
        closes: z.boolean().optional(),
        /** The word only joins or introduces its clause (καί, ἵνα) and has no role in it. */
        joins: z.boolean().optional(),
        /** The clause's subject, maybe in another clause or sentence; `word` is the one to show
         *  for it, absent when that stands in a Hebrew chapter of another file. */
        subject: z.object({
          id: z.string(), word: z.string().optional(), text: z.string().optional(), ref: z.string().optional(),
          /** Lemma of a noun: the same noun again in the sentence counts as the same subject. */
          noun: z.string().optional(),
        }).optional(),
      }).optional(),
    })
    .optional(),
  /** Greek NT: whom or what a pronoun stands for, as the source links it. `word` is the token's id. */
  refersTo: z.array(z.object({ word: z.string().optional(), text: z.string(), gloss: z.string().optional(), ref: z.string() })).optional(),
  lxxContextGloss: z.object({
    gloss: z.string(),
    source: z.enum(['brenton', 'openlxx']),
    sourceReference: z.string(),
    reference: z.string(),
  }).optional(),
  lxxAnnotation: z.object({
    parsing: z.string(),
    confidence: z.enum(['high', 'medium', 'low', 'reviewed']),
    verseLabel: z.string(),
    chapterLabel: z.string().optional(),
  }).optional(),
  /** The source's own reference string, e.g. "JHN 1:1!4" / "GEN 1:1!2". */
  sourceRef: z.string().optional(),
  /** Where the analysis came from. Adapters always emit 'given'. */
  provenance: z.enum(['given', 'converted']).default('given'),
});
export type ReadingToken = z.infer<typeof ReadingTokenSchema>;

export const ReadingVerseSchema = z.object({
  /** `${sourceId}:${book} ${chapter}:${verse}` — unique per source. */
  id: z.string(),
  /** Display reference, e.g. "John 1:1". */
  ref: z.string(),
  testament: TestamentSchema,
  language: ReadingLanguageSchema,
  book: z.string(),
  bookNum: z.number().int().positive(),
  chapter: z.number().int().positive(),
  verse: z.number().int().positive(),
  tokens: z.array(ReadingTokenSchema),
  editionText: z.object({
    label: z.string(),
    text: z.string(),
    heading: z.string(),
    gapBefore: z.boolean().optional(),
    lines: z.array(z.object({
      text: z.string(),
      indent: z.number().optional(),
      title: z.boolean().optional(),
      gap: z.boolean().optional(),
    })).optional(),
    /** Only in LXX chapters saved before v1.2.1, whose `text` was the uncorrected scan. */
    display: z.string().optional(),
  }).optional(),
  /** Syntax metadata for Greek word slots lacking a morphology entry (keyed by 1-based wordIndex). */
  lxxExtraSyntax: z.record(ReadingTokenSchema.shape.syntax.unwrap()).optional(),
});
export type ReadingVerse = z.infer<typeof ReadingVerseSchema>;

export const ReadingChapterSchema = z.object({
  sourceId: z.string(),
  testament: TestamentSchema,
  language: ReadingLanguageSchema,
  book: z.string(),
  bookNum: z.number().int().positive(),
  chapter: z.number().int().positive(),
  chapterLabel: z.string().optional(),
  verses: z.array(ReadingVerseSchema),
});
export type ReadingChapter = z.infer<typeof ReadingChapterSchema>;

/** A contiguous run of loaded chapters within one book (continuous scroll). */
export interface ReadingRange {
  sourceId: string;
  bookNum: number;
  startChapter: number;
  endChapter: number;
  chapters: ReadingChapter[];
}

/** Canonical verse reference for navigation/search results. */
export interface VerseRef {
  testament: Testament;
  bookNum: number;
  chapter: number;
  verse: number;
}
