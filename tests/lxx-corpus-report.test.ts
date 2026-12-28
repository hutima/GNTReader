import { describe, expect, it } from 'vitest';
import {
  blockedWorkRow, buildCorpusReport, evaluateWorkData, runWithConcurrency,
} from '../scripts/generate/lxx-corpus-report';
import { indexPooledForms, type UpstreamVerse } from '../scripts/generate/lxx-morphology';
import { buildLexicon } from '../scripts/generate/lxx-glosses.mjs';
import { LXX_MANIFEST, type LxxManifestEntry } from '@/io/lxxManifest';

const MOCK_TBESG = [
  'G3056\tG3056\tG3056\tλόγος\tlogos\tG:N-M\tword',
  'G2316\tG2316\tG2316\tθεός\ttheos\tG:N-M\tGod',
  'G3004\tG3004\tG3004\tλέγω\tlego\tG:V\tto say',
].join('\n');

function seedVerse(ref: string, words: { surface: string; lemma: string; pos: string; parsing?: string }[]): UpstreamVerse {
  return {
    ref,
    words: words.map((w) => ({
      surface: w.surface,
      lemma: w.lemma,
      pos: w.pos,
      parsing: w.parsing ?? 'masc nom sg',
      confidence: 'high',
    })),
  };
}

describe('LXX corpus-wide comparison pipeline', () => {
  it('recovers unambiguous pooled forms across works while refusing disputed homographs', () => {
    const tbesg = buildLexicon(MOCK_TBESG);
    const training: { workId: string; upstream: UpstreamVerse[] }[] = [
      {
        workId: 'swete:001',
        upstream: Array.from({ length: 5 }, (_, i) => seedVerse(`Gen 1:${i + 1}`, [
          { surface: 'λόγος', lemma: 'λόγος', pos: 'noun' },
          { surface: 'ἢν', lemma: 'ὅς', pos: 'pronoun', parsing: 'fem acc sg' },
        ])),
      },
      {
        workId: 'swete:002',
        upstream: [seedVerse('Exod 1:1', [
          { surface: 'ἢν', lemma: 'εἰμί', pos: 'verb', parsing: 'impf ind act 3rd sg' },
        ])],
      },
    ];
    const pooled = indexPooledForms(training);
    const entry: LxxManifestEntry = {
      id: 'swete:045', work: '045', editionSuffix: 'grc1',
      ctsUrn: 'urn:cts:greekLit:tlg0527.tlg045.1st1K-grc1',
      filename: 'tlg0527.tlg045.1st1K-grc1.xml',
      swetePath: 'data/tlg0527/tlg045/tlg0527.tlg045.1st1K-grc1.xml',
      name: 'Haggai', abbr: 'Hag', annotations: 'haggai', state: 'pending', holdback: true, note: 'Test holdback',
    };
    const xml = `<TEI xmlns="http://www.tei-c.org/ns/1.0"><text><body><div type="edition">
      <div subtype="chapter" n="1"><div subtype="verse" n="1"><p>λόγος ἢν</p></div></div>
    </div></body></text></TEI>`;

    // Empty per-book seed: baseline recovers 0, pooled recovers λόγος (unambiguous) but NOT ἢν (disputed).
    const evaluation = evaluateWorkData(entry, xml, [], [], new Map(), pooled, tbesg, {});
    expect(evaluation.row.recognizedWords).toBe(2);
    expect(evaluation.row.baseline).toMatchObject({ tagged: 0, dictionaryGlosses: 0, missingMorphology: 2 });
    expect(evaluation.row.pooled).toMatchObject({ tagged: 1, dictionaryGlosses: 1, missingMorphology: 1 });
    expect(evaluation.row.pooledGain).toEqual({ tagged: 1, dictionaryGlosses: 1, anyGloss: 1 });
  });

  it('keeps source-blocked works explicit with null word counts and fullLxxCoverage=unknown', () => {
    const blocked = LXX_MANIFEST.find((e) => e.id === 'swete:judges-b')!;
    const row = blockedWorkRow(blocked);
    expect(row).toMatchObject({
      id: 'swete:judges-b',
      status: 'blocked',
      blockReason: 'source',
      recognizedWords: null,
      baseline: null,
      pooled: null,
    });
    const report = buildCorpusReport([{ row }], new Map(), [blocked]);
    expect(report.fullLxxCoverage).toBe('unknown');
    expect(report.counts.blockedSource).toBe(1);
    expect(report.counts.blockedSourceIds).toEqual(['swete:judges-b']);
  });

  it('reduces parallel workers in deterministic input order regardless of completion timing', async () => {
    const items = [30, 5, 20, 1, 15, 10];
    const seq = await runWithConcurrency(items, 1, async (ms, idx) => `${idx}:${ms}`);
    const par = await runWithConcurrency(items, 4, async (ms, idx) => {
      await new Promise((resolve) => setTimeout(resolve, ms));
      return `${idx}:${ms}`;
    });
    expect(par).toEqual(seq);
  });
});
