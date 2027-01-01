import type { ReadingChapter, ReadingToken } from '@/domain/schema';
import { LXX_SOURCE } from './lxxBooks';
import type { LxxSyntax } from './lxxSyntax';
import { lxxVerseFingerprint } from './lxxMorphology';
import { placeWords, type SentencePlace } from './sentences';

interface Slot {
  chapter: string;
  verse: string;
  token?: ReadingToken;
  syntax?: ReadingToken['syntax'];
  set(sentence: SentencePlace): void;
}

/** The main word among the words tagged as a clause's subject. */
function subjectWord(tokens: ReadingToken[]): ReadingToken | undefined {
  const words = tokens.filter((t) => t.pos !== 'article' && t.pos !== 'conjunction' && t.pos !== 'particle');
  const nouns = words.filter((t) => t.pos === 'noun' || t.pos === 'propernoun' || t.pos === 'pronoun');
  const nominative = (t: ReadingToken) => /\bnom\b/u.test(t.lxxAnnotation?.parsing ?? '');
  return nouns.find(nominative) ?? words.find(nominative) ?? nouns[0] ?? words[0];
}

const refOf = ({ chapter, verse }: Slot) => (chapter ? `${chapter}:${verse}` : verse);

function place(slots: Slot[], id: string): void {
  if (!slots.length) return;
  const first = slots[0]!;
  const last = slots[slots.length - 1]!;
  const range = refOf(first) === refOf(last) ? refOf(first)
    : `${refOf(first)}–${first.chapter === last.chapter ? last.verse : refOf(last)}`;
  placeWords({ id, range }, slots.map((s) => s.syntax?.clauseId), (words) => {
    const own = words.map((i) => slots[i]!).filter((s) => s.token && s.syntax?.role === 's');
    const word = subjectWord(own.map((s) => s.token!));
    const at = own.find((s) => s.token === word);
    if (!word || !at) return undefined;
    const noun = word.pos === 'noun' || word.pos === 'propernoun' ? word.lemma : undefined;
    const text = noun || (word.pos === 'adjective' && word.lemma) || word.surface;
    return { id: word.id, word: word.id, text, ref: refOf(at), ...(noun ? { noun } : {}) };
  }).forEach((sentence, i) => slots[i]!.set(sentence));
}

/**
 * Adds each word's place in its sentence, which can run over verses and chapters. The
 * LXX tags name a clause's subject only where it stands in the clause, so clauses are
 * known to share one only where the same noun is repeated.
 */
export function addLxxSentences(chapters: ReadingChapter[], syntax: LxxSyntax | undefined): void {
  if (!syntax?.sentences) return;
  let slots: Slot[] = [];
  let id = '';
  const flush = () => {
    place(slots, id);
    slots = [];
  };
  for (const chapter of chapters) {
    const label = chapter.chapterLabel ?? String(chapter.chapter);
    for (const verse of chapter.verses) {
      const { label: verseLabel, text } = verse.editionText!;
      const key = label ? `${label}:${verseLabel}` : verseLabel;
      if (syntax.verses[key]?.[0] !== lxxVerseFingerprint(text)) {
        flush();
        id = '';
        continue;
      }
      const starts = new Set(syntax.sentences[key]);
      const tokens = new Map(verse.tokens.map((t) => [t.wordIndex, t]));
      text.split(' ').forEach((_, index) => {
        if (starts.has(index)) {
          flush();
          id = `${LXX_SOURCE}:${chapter.bookNum}:s${key}!${index + 1}`;
        }
        if (!id) return;
        const token = tokens.get(index + 1);
        const extra = verse.lxxExtraSyntax?.[String(index + 1)];
        if (token) {
          slots.push({
            chapter: label, verse: verseLabel, token, syntax: token.syntax,
            set: (sentence) => { token.syntax = { ...token.syntax, sentence }; },
          });
        } else if (extra) {
          slots.push({ chapter: label, verse: verseLabel, syntax: extra, set: (sentence) => { extra.sentence = sentence; } });
        }
      });
    }
  }
  flush();
}
