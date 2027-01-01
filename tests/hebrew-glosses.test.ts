import { describe, expect, it } from 'vitest';
import { OT_BOOKS } from '@/io/books';
import { placeGlosses, type GlossPart } from '@/io/hebrewGlosses';
import { hebrewXmlToChapters } from '@/io/lowfat';

const part = (kind: string, gloss: string, type?: string, strong?: string): GlossPart => ({ kind, gloss, type, strong });
const placed = (...parts: GlossPart[]) => placeGlosses(parts).join(' | ');
const my = (gloss: string) => part('pron', gloss, 'pronominal');

describe('placeGlosses', () => {
  it('gives an Aramaic noun its meaning and the article after it "the"', () => {
    expect(placed(part('noun', 'the'), part('art', 'king', 'definite article'))).toBe('king | the');
    expect(placed(part('noun', 'of'), part('art', 'the.king', 'definite article'))).toBe('of.king | the');
    expect(placed(part('noun', 'of.(the)'), part('art', 'antiquity', 'definite article'))).toBe('of.antiquity | (the)');
    expect(placed(part('noun', 'O'), part('art', 'king', 'definite article'))).toBe('O.king | (the)');
    expect(placed(part('noun', 'fourth'), part('art', 'fourth', 'definite article'))).toBe('fourth | (the)');
    expect(placed(part('prep', ''), part('noun', ''), part('art', 'for.all', 'definite article'))).toBe('for | all | (the)');
  });

  it('gives a noun its meaning and the ending its pronoun', () => {
    expect(placed(part('noun', 'of'), my('your.father'))).toBe('of.father | your');
    expect(placed(part('noun', 'loyalty'), my('his.covenant'))).toBe('covenant.loyalty | his');
    expect(placed(part('prep', 'in'), part('noun', 'his.own'), my('eyes'))).toBe('in | eyes | his.own');
    expect(placed(part('prep', '(in).his'), part('noun', 'own'), my('image'))).toBe('(in) | image | his.own');
  });

  it('keeps the subject with a finite verb and gives the ending the object', () => {
    expect(placed(part('cj', 'and'), part('verb', 'he', 'wayyiqtol'), my('put.him'))).toBe('and | he.put | him');
    expect(placed(part('verb', 'you', 'qatal'), my('have.made.known.to.me'))).toBe('you.have.made.known | to.me');
    expect(placed(part('prep', 'when'), part('verb', 'he', 'infinitive construct'), my('became.king'))).toBe('when | became.king | he');
    expect(placed(part('verb', 'you', 'infinitive construct'), my('send.[it]'))).toBe('send.[it] | you');
  });

  it('joins phrases cut at a prefix, a direction or a silent ending', () => {
    expect(placed(part('prep', 'according'), part('noun', 'to'), my('our.likeness'))).toBe('according.to | likeness | our');
    expect(placed(part('art', 'to'), part('noun', 'the'), part('x', 'house', 'directional he'))).toBe('the | house | to');
    expect(placed(part('verb', 'they', 'yiqtol'), part('x', 'will.return', 'paragogic nun'))).toBe('they.will.return | ');
    expect(placed(part('art', 'the.burnt'), part('noun', 'offering'))).toBe('the | burnt.offering');
    expect(placed(part('art', '[who].came'), part('verb', 'out'))).toBe('[who] | came.out');
    expect(placed(part('prep', '[will'), part('noun', 'be]'), my('in.my.mouth'))).toBe('[will.be].in | mouth | my');
    expect(placed(part('cj', ''), part('noun', 'and.Abednego'))).toBe('and | Abednego');
  });

  it('names the literal sense of a word that an idiom leaves out', () => {
    expect(placed(part('prep', 'before'), part('noun', '', 'common', '6440'))).toBe('before | (face)');
    expect(placed(part('prep', '(cmp)'), part('verb', '', 'infinitive construct', '0559'))).toBe('(to) | saying');
  });

  it.each([
    [part('noun', 'father'), my('your')],
    [part('noun', 'father'), my('[is].your')],
    [part('noun', 'of.father'), my('our')],
    [part('prep', 'in'), part('noun', 'the.beginning')],
    [part('art', 'the'), part('noun', 'heavens')],
    [part('adv', 'upward'), part('x', 'upwards', 'directional he')],
    [part('prep', 'to'), my('me')],
    [part('om', ''), my('him')],
  ])('leaves a word alone that is right', (...parts) => {
    expect(placeGlosses(parts)).toEqual(parts.map(({ gloss }) => gloss));
  });
});

describe('glosses of an Aramaic chapter', () => {
  const w = (at: string, text: string, attrs: string) => `<w xml:id="o${at}" ref="DAN ${Number(at.slice(2, 5))}:${Number(at.slice(5, 8))}!${Number(at.slice(8, 11))}" lang="A" ${attrs}>${text}</w>`;
  const xml = `<chapter><sentence><wg class="cl">${[
    w('270020230031', 'אֲבָהָתִ֗', 'class="noun" type="common" state="construct" lemma="אַב" strongnumberx="0002" gloss="of" english="fathers"'),
    w('270020230032', 'י', 'class="pron" type="pronominal" lemma="הוּא" strongnumberx="2967b" gloss="my.fathers" english="my" after=" "'),
    w('270020230033', 'א', 'class="noun" type="common" lemma="x" gloss="thanks" english="thanks" after=" "').replace('!3"', '!4"'),
  ].join('')}</wg></sentence></chapter>`;
  const [chapter] = hebrewXmlToChapters(xml, { sourceId: 'macula-hebrew-wlc-lowfat', book: OT_BOOKS.find(({ name }) => name === 'Daniel')! });

  it('shows "fathers" at the word for father in Daniel 2:23', () => {
    expect(chapter!.verses[0]!.tokens.map(({ gloss }) => gloss)).toEqual(['of.fathers', 'my', 'thanks']);
  });
});
