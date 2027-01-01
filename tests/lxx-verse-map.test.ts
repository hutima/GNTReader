import { describe, expect, it } from 'vitest';
import data from '../public/lxx-verse-map.json';
import { lxxToBsb, type LxxVerseMap } from '../src/io/lxxVerseMap';

const map = data as unknown as LxxVerseMap;
const at = (work: string, chapter: string, verse: string) =>
  lxxToBsb(map, work, chapter, verse).map((ref) => `${ref.code} ${ref.chapter}:${ref.verse}`);

describe('Swete to BSB verse map', () => {
  // Each case was checked by reading the Greek beside the English.
  it.each([
    ['001', '1', '1', ['GEN 1:1']],
    ['002', '1', '13', ['EXO 1:13']],
    ['002', '20', '15', ['EXO 20:13']],
    ['002', '39', '16', ['EXO 39:37', 'EXO 39:38']],
    ['002', '40', '22', ['EXO 40:24']],
    ['015', '1', '17', ['1CH 1:17']],
    ['013', '6', '8', ['1KI 6:9']],
    ['013', '20', '1', ['1KI 21:1']],
    ['013', '21', '1', ['1KI 20:1']],
    ['018', '11', '1', ['NEH 1:1']],
    ['027', '50', '3', ['PSA 51:1']],
    ['027', '50', '17', ['PSA 51:15']],
    ['027', '113', '9', ['PSA 115:1']],
    ['027', '147', '1', ['PSA 147:12']],
    ['029', '15', '27', ['PRO 15:27', 'PRO 16:6']],
    ['029', '16', '5', ['PRO 16:4']],
    ['029', '29', '28', ['PRO 31:10']],
    ['047', '4', '4', ['MAL 4:5']],
    ['049', '25', '14', ['JER 49:34']],
    ['049', '31', '13', ['JER 48:13']],
    ['001', '6', '1', ['GEN 5:32', 'GEN 6:1']],
    ['002', '36', '9', ['EXO 39:2']],
    ['013', '7', '7', ['1KI 7:21']],
    ['013', '10', '24', ['1KI 9:19', '1KI 9:20', '1KI 9:21']],
    ['018', '17', '14', ['NEH 7:14']],
    ['029', '29', '45', ['PRO 31:26', 'PRO 31:27']],
    ['030', '7', '16', ['ECC 7:15']],
    ['049', '1', '19', ['JER 1:19']],
    ['004', '1', '9', ['NUM 1:9', 'NUM 1:10']],
    ['015', '1', '51', ['1CH 1:48', '1CH 1:51']],
    ['053', '2', '1', ['EZK 1:28', 'EZK 2:1']],
  ])('%s %s:%s', (work, chapter, verse, expected) => {
    expect(at(work, chapter, verse)).toEqual(expected);
  });

  it.each([
    ['019', 'prologue', '1'],
    ['019', '10', '1'],
    ['027', '151', '1'],
    ['032', '42', '17a'],
    ['057', '3', '50'],
    ['034', '1', '1'],
  ])('has no English for %s %s:%s', (work, chapter, verse) => {
    expect(at(work, chapter, verse)).toEqual([]);
  });
});
