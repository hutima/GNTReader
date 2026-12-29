import { describe, expect, it } from 'vitest';
import {
  LXX_MANIFEST, findLxxManifestEntry, lxxSweteFilename, lxxSweteRawUrl, lxxSweteRepoPath,
} from '@/io/lxxManifest';
import { LXX_BOOKS, LXX_WORKS, lxxBookUrl } from '@/io/lxxBooks';

describe('Full-LXX Swete build manifest', () => {
  it('registers all 59 pinned inventory entries with unique stable IDs', () => {
    expect(LXX_MANIFEST).toHaveLength(59);
    const ids = LXX_MANIFEST.map((entry) => entry.id);
    expect(new Set(ids).size).toBe(59);
    const ctsWorks = LXX_MANIFEST.map((entry) => entry.work).filter(Boolean);
    expect(new Set(ctsWorks).size).toBe(ctsWorks.length);
  });

  it('tracks released, staged, parser-blocked, and source-blocked counts accurately', () => {
    const released = LXX_MANIFEST.filter((entry) => entry.state === 'released');
    const staged = LXX_MANIFEST.filter((entry) => entry.state === 'staged');
    const pending = LXX_MANIFEST.filter((entry) => entry.state === 'pending');
    const parserBlocked = LXX_MANIFEST.filter((entry) => entry.state === 'blocked' && entry.blockReason === 'parser');
    const sourceBlocked = LXX_MANIFEST.filter((entry) => entry.state === 'blocked' && entry.blockReason === 'source');

    expect(released).toHaveLength(8);
    expect(staged).toHaveLength(49);
    expect(pending).toHaveLength(0);
    expect(parserBlocked).toHaveLength(0);
    expect(sourceBlocked.map((e) => e.id)).toEqual([
      'swete:judges-b', 'swete:enoch',
    ]);
    for (const entry of sourceBlocked) {
      expect(entry.filename).toBeNull();
      expect(entry.swetePath).toBeNull();
    }
  });

  it('uses grc2 for Swete Sirach and grc1 for other available works', () => {
    const sirach = findLxxManifestEntry('034');
    expect(sirach).toMatchObject({
      editionSuffix: 'grc2',
      filename: 'tlg0527.tlg034.1st1K-grc2.xml',
      swetePath: 'public/lxx/tlg0527.tlg034.1st1K-grc2.xml',
      ctsUrn: 'urn:cts:greekLit:tlg0527.tlg034.1st1K-grc2',
    });
    expect(lxxSweteFilename('034', 'grc2')).toBe('tlg0527.tlg034.1st1K-grc2.xml');
    expect(lxxSweteRepoPath('001')).toBe('data/tlg0527/tlg001/tlg0527.tlg001.1st1K-grc1.xml');
    expect(lxxSweteRawUrl('001', 'grc1')).toContain('OpenGreekAndLatin/First1KGreek');
  });

  it('marks Haggai, Ruth, and Judith as validation holdbacks', () => {
    const holdbacks = LXX_MANIFEST.filter((entry) => entry.holdback).map((entry) => entry.work);
    expect(holdbacks).toEqual(['010', '020', '045']);
  });

  it('exposes all 57 available works in LXX_WORKS and LXX_BOOKS with unique book numbers', () => {
    expect(LXX_WORKS).toHaveLength(57);
    expect(LXX_BOOKS).toHaveLength(57);
    expect(new Set(LXX_WORKS.map((w) => w.bookNum)).size).toBe(57);
    expect(lxxBookUrl(1)).toBe('/lxx/tlg0527.tlg001.1st1K-grc1.xml');
    expect(lxxBookUrl(1050)).toBe('/lxx/tlg0527.tlg050.1st1K-grc1.xml');
    expect(lxxBookUrl(1034)).toBe('/lxx/tlg0527.tlg034.1st1K-grc2.xml');
    expect(lxxBookUrl(21)).toBe('/lxx/tlg0527.tlg030.openlxx-grc1.xml');
    expect(lxxBookUrl(1022)).toBe('/lxx/tlg0527.tobit-s.openlxx-grc1.xml');
  });
});
