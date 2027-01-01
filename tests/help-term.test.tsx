import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import App from '@/App';
import type { ReadingToken } from '@/domain/schema';
import { LXX_SOURCE } from '@/io/lxxBooks';
import { clearMemoryCache } from '@/io/sources';
import { chipHelp, morphChips } from '@/ui/morph';

/**
 * The part-of-speech / morph-code help terms must be tappable: on touch there
 * is no hover, so tapping the term reveals its explanation inline (the `title`
 * tooltip alone never shows on a phone).
 */
const publicDir = join(__dirname, '..', 'public');

function fileFor(pathname: string): string | null {
  const rel = pathname.replace(/^\//, '');
  for (const candidate of [rel, `fixtures/${rel}`]) {
    try {
      return readFileSync(join(publicDir, candidate), 'utf8');
    } catch {
      /* try next */
    }
  }
  return null;
}

beforeAll(() => {
  clearMemoryCache();
  vi.stubGlobal('fetch', async (input: RequestInfo | URL) => {
    const url = new URL(String(input), 'http://localhost/');
    const body = fileFor(url.pathname);
    if (body == null) return { ok: false, status: 404 } as Response;
    return {
      ok: true,
      status: 200,
      text: async () => body,
      json: async () => JSON.parse(body),
    } as unknown as Response;
  });
});

afterAll(() => {
  vi.unstubAllGlobals();
});

describe('detail-panel help terms', () => {
  it('taps the part of speech to reveal its explanation', async () => {
    const user = userEvent.setup();
    render(<App />);

    await screen.findByRole('heading', { name: 'John 1' });
    // ἀρχῇ is a common noun in the fixture.
    await user.click(screen.getAllByText('ἀρχῇ')[0]!);
    const detail = await screen.findByRole('complementary', { name: 'Word details' });

    const term = within(detail).getByRole('button', { name: 'noun' });
    expect(detail).not.toHaveTextContent('Names a person, place, thing');
    await user.click(term);
    expect(detail).toHaveTextContent('Names a person, place, thing, or idea.');

    // Tapping a parsing chip (e.g. "dat") reveals its concise definition.
    const datChip = within(detail).getByRole('button', { name: 'dat' });
    await user.click(datChip);
    expect(detail).toHaveTextContent(/Dative case/i);
  });

  it('aligns LXX parsing chips with NT Greek and explains Greek and Hebrew terms', () => {
    const lxxVerb: ReadingToken = {
      id: 'lxx-1', sourceId: LXX_SOURCE, testament: 'ot', language: 'grc',
      book: 'Jonah', bookNum: 32, chapter: 1, verse: 2, wordIndex: 1, subIndex: 0,
      surface: 'Ἀνάστηθι', lemma: 'ἀνίστημι', pos: 'verb', provenance: 'converted',
      lxxAnnotation: { parsing: 'aor imperat act 2nd sg', confidence: 'high', verseLabel: '2' },
    };
    const lxxNoun: ReadingToken = {
      ...lxxVerb, id: 'lxx-2', surface: 'ἀρχῇ', lemma: 'ἀρχή', pos: 'noun',
      lxxAnnotation: { parsing: 'fem dat sg', confidence: 'high', verseLabel: '1' },
    };
    expect(morphChips(lxxVerb)).toEqual(['aor', 'act', 'impv', '2', 'sg']);
    expect(morphChips(lxxNoun)).toEqual(['dat', 'f', 'sg']);
    expect(chipHelp('dat')).toMatch(/Dative case/i);
    expect(chipHelp('qatal')).toMatch(/Qatal/i);
    expect(chipHelp('hiphil')).toMatch(/Hiphil/i);
    expect(chipHelp('cstr')).toMatch(/Construct state/i);
  });

  // Every stem and conjugation on a verb in the MACULA Hebrew WLC files, spelled as there.
  it.each([
    'qatal', 'yiqtol', 'wayyiqtol', 'weqatal', 'jussive', 'cohortative', 'imperative',
    'infinitive construct', 'infinitive absolute', 'participle active', 'participle passive',
    'common', 'proper', 'adjective', 'relative',
    'qal', 'qal passive', 'niphal', 'piel', 'pual', 'hiphil', 'hophal', 'hithpael', 'nithpael',
    'polel', 'polal', 'hithpolel', 'poel', 'poal', 'palel', 'pilel', 'pulal', 'pealal',
    'pilpel', 'polpal', 'hithpalpel',
    'peal', 'peil', 'pael', 'haphel', 'aphel', 'shaphel', 'saphel', 'hishtaphel',
    'hithpeel', 'hithpaal', 'ithpeel', 'ithpaal', 'ithpoel', 'unknown: x',
  ])('explains the Hebrew/Aramaic verb tag "%s"', (tag) => {
    expect(chipHelp(tag)).not.toBe('');
  });

  it('explains the LXX future perfect', () => {
    expect(chipHelp('futperf')).toMatch(/Future perfect/);
  });
});
