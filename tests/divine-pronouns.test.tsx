import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { bookInfo } from '@/io/books';
import { bsbJsonToChapter, restyleBsbChapter } from '@/io/bsb';
import { restyleBsbInterlinear } from '@/io/bsbInterlinear';
import type { ReadingToken } from '@/domain/schema';
import { lowercaseDivineGlosses, lowercaseDivinePronouns, lowercaseListedGloss, newSentenceState } from '@/io/divinePronouns';
import { DivineName } from '@/ui/DivineName';

/** Each argument is a verse. */
function restyle(...verses: string[]): string {
  const state = newSentenceState();
  return verses.map((verse) => lowercaseDivinePronouns([verse], state)[0]).join(' | ');
}

describe('divine pronouns in the BSB', () => {
  it.each([
    ['inside a sentence', 'But You, O LORD, are a shield around me', 'But you, O LORD, are a shield around me'],
    ['after a full stop', 'God is good. He hears Me.', 'God is good. He hears me.'],
    ['in a quotation', 'And a voice said, “This is My beloved Son, in whom I am well pleased!”', 'And a voice said, “This is my beloved Son, in whom I am well pleased!”'],
    ['first in a quotation', 'They said to Him, “You are God,” and ‘He is.’', 'They said to him, “You are God,” and ‘He is.’'],
    ['after a semicolon or dash', 'God is merciful; He saves — He alone.', 'God is merciful; he saves — he alone.'],
    ['after a colon, a clause', 'This is the sign: You will see Him.', 'This is the sign: You will see him.'],
    ['after a colon, a list', 'the discipline of God: His greatness, His mighty hand', 'the discipline of God: his greatness, his mighty hand'],
    ['narrator after a question', '“Where is your faith?” He asked. He left.', '“Where is your faith?” he asked. He left.'],
    ['new sentence after a question', '“Are You the Son of God?” He replied, “You say that I am.”', '“Are you the Son of God?” He replied, “You say that I am.”'],
    ['interrupted quotation', '“Rabbi,” Nathanael answered, “You are the Son of God!', '“Rabbi,” Nathanael answered, “you are the Son of God!'],
    ['a second quotation', 'Some said, “He is Elijah,” and still others, “He is a prophet.”', 'Some said, “He is Elijah,” and still others, “He is a prophet.”'],
    ['ellipsis', 'to forgive sins...” He said to the man,', 'to forgive sins...” he said to the man,'],
    ['parentheses', 'They went (He had sent them). (He knew.) Then He left.', 'They went (he had sent them). (He knew.) Then he left.'],
    ['titles with One', 'the Holy One and the One who sent Me', 'the Holy One and the one who sent me'],
    ['the LORD is One', 'the LORD our God, the LORD is One.', 'the LORD our God, the LORD is One.'],
    ['names', 'named it The LORD Is My Banner, near Me-zahab', 'named it The LORD Is My Banner, near Me-zahab'],
    ['I', 'what I say, I and My Father', 'what I say, I and my Father'],
  ])('%s', (_, before, after) => {
    expect(restyle(before)).toBe(after);
    expect(restyle(after)).toBe(after); // running it again changes nothing
  });

  it('carries the sentence over verse breaks and Selah', () => {
    expect(restyle('In love', 'He predestined us.', 'He is good; Selah', 'His works stand. Selah', 'His glory'))
      .toBe('In love | he predestined us. | He is good; Selah | his works stand. Selah | His glory');
  });

  it('finds sentence starts across phrases and keeps the phrases', () => {
    expect(lowercaseDivinePronouns(['He said,', '“My', 'Son.”', 'He', 'and His', 'people?”', 'He', 'asked.'], newSentenceState()))
      .toEqual(['He said,', '“My', 'Son.”', 'He', 'and his', 'people?”', 'he', 'asked.']);
  });

  it('changes lines and text of a chapter alike, and leaves headings', () => {
    const raw = { chapter: { content: [
      { type: 'heading', content: ['Deliver Me, O LORD!'] },
      { type: 'verse', number: 8, content: [
        { text: 'Salvation belongs to the LORD;', poem: 1 }, { text: 'may Your blessing be on Your people.', poem: 2 }, 'Selah'] },
    ] } };
    const chapter = bsbJsonToChapter(raw, bookInfo('ot', 19)!, 3);
    const verse = chapter.verses[0]!.editionText!;
    expect(verse.heading).toBe('Deliver Me, O LORD!');
    expect(verse.text).toBe('Salvation belongs to the LORD; may your blessing be on your people. Selah');
    expect(verse.lines!.map((line) => line.text)).toEqual(['Salvation belongs to the LORD;', 'may your blessing be on your people. Selah']);
    expect(restyleBsbChapter(chapter)).toEqual(chapter);
  });

  it('keeps word links in the interlinear, with untranslated words', () => {
    const data = { version: 2 as const, book: 'PSA', chapters: { 3: { 8: [
      ['may Your blessing', 'א ב', 3, 4], ['', 'ג', 1], ['be on Your people.', 'ד', 2],
    ] as [string, string, ...number[]][] } } };
    expect(restyleBsbInterlinear(data).chapters[3]![8]).toEqual([
      ['may your blessing', 'א ב', 3, 4], ['', 'ג', 1], ['be on your people.', 'ד', 2],
    ]);
  });
});

describe('divine pronouns in Greek word glosses', () => {
  /** [gloss, punctuation after it, lemma] */
  const glosses = (...words: [string, string?, string?][]) =>
    lowercaseDivineGlosses(words.map(([gloss, after = ' ', lemma]) => ({ gloss, after, lemma }) as ReadingToken)).map((t) => t.gloss);

  it('keeps a capital only after a full stop, question mark or raised dot', () => {
    expect(glosses(['All things'], ['through'], ['Him'], ['came into being', ', '], ['He was', '. '], ['He'], ['of Him', '· '], ['You'], ['of Me', '; '], ['He Himself']))
      .toEqual(['All things', 'through', 'him', 'came into being', 'he was', 'He', 'of him', 'You', 'of me', 'He himself']);
    expect(glosses(['I', '\u0387 '], ['You', '\u037e '], ['He'])).toEqual(['I', 'You', 'He']);
  });

  it('passes over untranslated words, and takes one for speech as a quotation mark', () => {
    expect(glosses(['end', '. '], ['-'], ['He'])).toEqual(['end', '-', 'He']);
    expect(glosses(['saying', ' ', 'λέγω'], ['-', ' ', 'ὅτι'], ['You'], ['-'], ['You'])).toEqual(['saying', '-', 'You', '-', 'you']);
    expect(glosses(['hoping', ' ', 'ἐλπίζω'], ['-', ' ', 'ὅτι'], ['He'])).toEqual(['hoping', '-', 'he']);
  });

  it('keeps titles', () => {
    expect(glosses(['the'], ['Holy [One]'], ['and'], ['the [One]'], ['having sent'], ['Me'])).toEqual(['the', 'Holy [One]', 'and', 'the [one]', 'having sent', 'me']);
  });

  it('lowercases every pronoun of a listed gloss', () => {
    expect(['He healed', 'running to [Him]', 'Holy One', 'I am'].map(lowercaseListedGloss)).toEqual(['he healed', 'running to [him]', 'Holy One', 'I am']);
  });
});

describe('LORD in small capitals', () => {
  it.each([
    ['O LORD, the Lord GOD and the LORD’s people', ['ORD', 'OD', 'ORD']],
    ['the LORD GOD is my song', ['ORD', 'OD']],
    ['The LORD I know', ['ORD']],
    ['HOLY TO THE LORD', []],
    ['KING OF KINGS AND LORD OF LORDS', []],
    ['TO AN UNKNOWN GOD', []],
  ])('%s', (text, small) => {
    const { container } = render(<DivineName text={text} />);
    expect(container.textContent).toBe(text);
    expect([...container.querySelectorAll('.divine-name')].map((el) => el.textContent)).toEqual(small);
  });
});
