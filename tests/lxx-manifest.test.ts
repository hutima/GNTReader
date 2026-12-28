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

  it('tracks released, pending, parser-blocked, and source-blocked counts accurately', () => {
    const released = LXX_MANIFEST.filter((entry) => entry.state === 'released');
    const pending = LXX_MANIFEST.filter((entry) => entry.state === 'pending');
    const parserBlocked = LXX_MANIFEST.filter((entry) => entry.state === 'blocked' && entry.blockReason === 'parser');
    const sourceBlocked = LXX_MANIFEST.filter((entry) => entry.state === 'blocked' && entry.blockReason === 'source');

    expect(released).toHaveLength(8);
    expect(pending).toHaveLength(44);
    expect(parserBlocked.map((e) => e.work)).toEqual(['028', '048', '052']);
    expect(sourceBlocked.map((e) => e.id)).toEqual([
      'swete:030', 'swete:judges-b', 'swete:tobit-s', 'swete:enoch',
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
      swetePath: 'data/tlg0527/tlg034/tlg0527.tlg034.1st1K-grc2.xml',
      ctsUrn: 'urn:cts:greekLit:tlg0527.tlg034.1st1K-grc2',
    });
    expect(lxxSweteFilename('034', 'grc2')).toBe('tlg0527.tlg034.1st1K-grc2.xml');
    expect(lxxSweteRepoPath('001')).toBe('data/tlg0527/tlg001/tlg0527.tlg001.1st1K-grc1.xml');
  });

  it('marks Haggai, Ruth, and Judith as validation holdbacks', () => {
    const holdbacks = LXX_MANIFEST.filter((entry) => entry.holdback).map((entry) => entry.work);
    expect(holdbacks).toEqual(['010', '020', '045']);
  });

  it('derives the public LXX_WORKS and LXX_BOOKS lists from released manifest entries', () => {
    expect(LXX_WORKS).toHaveLength(8);
    expect(LXX_BOOKS).toHaveLength(8);
    expect(LXX_WORKS.map((w) => w.work)).toEqual(['001', '027', '041', '042', '043', '044', '049', '050']);
    expect(lxxBookUrl(1)).toBe(lxxSweteRawUrl('001', 'grc1'));
    expect(lxxBookUrl(1050)).toBe(lxxSweteRawUrl('050', 'grc1'));
  });
});
