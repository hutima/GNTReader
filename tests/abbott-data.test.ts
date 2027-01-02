import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import revision from '@/io/abbottSmithRevision.json';

describe('shipped Abbott-Smith file', () => {
  it('matches the revision in its URL', () => {
    const body = readFileSync('public/wordstudy/abbott-smith.json');
    expect(createHash('sha256').update(body).digest('hex').slice(0, 16)).toBe(revision.rev);
    const data = JSON.parse(body.toString()) as Record<string, unknown>;
    expect(Object.values(data).every((e) => typeof e === 'string' ? Array.isArray(data[e]) : Array.isArray(e))).toBe(true);
    expect(Array.isArray(data['παρακαλέω|G3870'])).toBe(true);
  });
});
