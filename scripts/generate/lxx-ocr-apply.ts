/**
 * Validate Flash OCR review decisions for `013` and `014`, resolve exact Swete
 * `verseDisplay` substrings for `textCorrections`, detect overlaps/collisions,
 * and write `scripts/generate/lxx-ocr-flags/<work>-reviewed.json` +
 * `.generate-cache/lxx-syntax/ocr-review/<work>-corrections.json`.
 *
 * Usage: node --import tsx scripts/generate/lxx-ocr-apply.ts 013 014
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { REPO_ROOT } from './harness';
import type { TriagedFlag } from './lxx-ocr-triage';

interface ReviewDecision {
  id: string;
  v: 'fix' | 'keep' | 'uncertain';
  source?: string;
  printed?: string;
  note?: string;
}

function normalizeOxia(s: string): string {
  // Map Greek oxia (U+1F71..1FFD etc.) via NFD->NFC so NFC comparison matches
  return s.normalize('NFC');
}

/**
 * Find the exact slice of `display` matching `source`, preferring the occurrence
 * nearest to `targetOffset`. Returns null if no safe match is found.
 */
function resolveExactSource(
  display: string,
  source: string,
  targetOffset: number,
): { start: number; end: number; exact: string } | null {
  // Build index mapping from NFC string back to original UTF-16 offsets if exact match fails
  const exactMatches: number[] = [];
  let pos = 0;
  for (let idx = display.indexOf(source, pos); idx !== -1; idx = display.indexOf(source, idx + 1)) {
    exactMatches.push(idx);
  }
  if (exactMatches.length > 0) {
    // Pick occurrence closest to targetOffset
    let best = exactMatches[0]!;
    let bestDist = Math.abs(best - targetOffset);
    for (const idx of exactMatches) {
      const dist = Math.abs(idx - targetOffset);
      if (dist < bestDist) {
        best = idx;
        bestDist = dist;
      }
    }
    return { start: best, end: best + source.length, exact: source };
  }

  // Fallback: match each character/grapheme by NFC
  const normSource = normalizeOxia(source);
  const chars = Array.from(display);
  const origOffsets: number[] = [];
  let off = 0;
  for (const ch of chars) {
    origOffsets.push(off);
    off += ch.length;
  }
  origOffsets.push(off);

  // Build normalized string with origin char indices
  let normStr = '';
  const normStart: number[] = [];
  const normEnd: number[] = [];
  for (let i = 0; i < chars.length; i++) {
    // Accumulate base + combining marks
    let j = i + 1;
    while (j < chars.length && /\p{M}/u.test(chars[j]!)) j++;
    const cluster = chars.slice(i, j).join('');
    const normCluster = normalizeOxia(cluster);
    for (let k = 0; k < normCluster.length; k++) {
      normStr += normCluster[k]!;
      normStart.push(origOffsets[i]!);
      normEnd.push(origOffsets[j]!);
    }
    i = j - 1;
  }

  const normMatches: number[] = [];
  pos = 0;
  for (let idx = normStr.indexOf(normSource, pos); idx !== -1; idx = normStr.indexOf(normSource, idx + 1)) {
    normMatches.push(idx);
  }
  if (normMatches.length === 0) return null;

  let bestIdx = normMatches[0]!;
  let bestDist = Math.abs(normStart[bestIdx]! - targetOffset);
  for (const idx of normMatches) {
    const dist = Math.abs(normStart[idx]! - targetOffset);
    if (dist < bestDist) {
      bestIdx = idx;
      bestDist = dist;
    }
  }
  const start = normStart[bestIdx]!;
  const end = normEnd[bestIdx + normSource.length - 1]!;
  return { start, end, exact: display.slice(start, end) };
}

function chunkOffset(display: string, chunkIdx: number): number {
  const chunks = display.split(' ');
  let off = 0;
  for (let i = 0; i < chunkIdx && i < chunks.length; i++) {
    off += chunks[i]!.length + 1;
  }
  return off;
}

function main() {
  const works = process.argv.slice(2);
  if (works.length === 0) throw new Error('Pass work codes, e.g. 013 014');

  for (const work of works) {
    const triagePath = join(REPO_ROOT, '.generate-cache/lxx-syntax/ocr-triage', `${work}.json`);
    const reviewDir = join(REPO_ROOT, '.generate-cache/lxx-syntax/ocr-review', work);
    const triage = JSON.parse(readFileSync(triagePath, 'utf8')) as TriagedFlag[];
    const triageById = new Map(triage.map((t) => [t.flagId, t]));

    const decisions = new Map<string, ReviewDecision>();
    if (existsSync(reviewDir)) {
      for (const file of readdirSync(reviewDir).filter((f) => f.endsWith('.json')).sort()) {
        const batch = JSON.parse(readFileSync(join(reviewDir, file), 'utf8')) as {
          decisions: ReviewDecision[];
        };
        for (const d of batch.decisions) decisions.set(d.id, d);
      }
    }

    const reviewedOut = triage.map((t) => {
      const d = decisions.get(t.flagId);
      return {
        flagId: t.flagId,
        verseKey: t.verseKey,
        sentenceId: t.sentenceId,
        w: t.w,
        category: t.category,
        surface: t.surface,
        suggest: t.suggest,
        verdict: d?.v ?? 'unreviewed',
        ...(d?.source ? { source: d.source } : {}),
        ...(d?.printed ? { printed: d.printed } : {}),
        ...(d?.note ? { note: d.note } : {}),
      };
    });

    writeFileSync(
      join(REPO_ROOT, 'scripts/generate/lxx-ocr-flags', `${work}-reviewed.json`),
      JSON.stringify(reviewedOut, null, 2) + '\n',
      'utf8',
    );

    // Group fixes by verseKey and resolve exact substrings
    const byVerse = new Map<
      string,
      Array<{ flagId: string; start: number; end: number; source: string; printed: string; display: string }>
    >();
    const rejected: Array<{ flagId: string; reason: string }> = [];

    for (const d of decisions.values()) {
      if (d.v !== 'fix' || !d.source || !d.printed) continue;
      const t = triageById.get(d.id);
      if (!t) continue;
      // Reject placeholder "[omit]" style non-literal outputs if any slipped through
      if (d.printed.includes('[omit]') || d.printed.includes('...')) {
        rejected.push({ flagId: d.id, reason: `non-literal printed: ${d.printed}` });
        continue;
      }
      const targetOff = chunkOffset(t.verseDisplay, t.chunkIdx);
      const resolved = resolveExactSource(t.verseDisplay, d.source, targetOff);
      if (!resolved) {
        rejected.push({ flagId: d.id, reason: `source not found in verse ${t.verseKey}: "${d.source}"` });
        continue;
      }
      // Ensure replacement doesn't accidentally collide at an earlier position when applied via replace()
      let finalStart = resolved.start;
      const finalEnd = resolved.end;
      let finalSrc = resolved.exact;
      let finalDst = d.printed;

      const firstMatch = t.verseDisplay.indexOf(finalSrc);
      if (firstMatch !== finalStart) {
        // Expand left to include preceding word(s) so first match == target match
        const before = t.verseDisplay.slice(0, finalStart).trimEnd();
        const lastSpace = before.lastIndexOf(' ');
        const prefixStart = lastSpace === -1 ? 0 : lastSpace + 1;
        const prefix = t.verseDisplay.slice(prefixStart, finalStart);
        finalStart = prefixStart;
        finalSrc = prefix + finalSrc;
        finalDst = prefix + finalDst;
        if (t.verseDisplay.indexOf(finalSrc) !== finalStart) {
          rejected.push({ flagId: d.id, reason: `ambiguous duplicate match in ${t.verseKey}: "${finalSrc}"` });
          continue;
        }
      }

      const list = byVerse.get(t.verseKey) ?? [];
      list.push({
        flagId: d.id,
        start: finalStart,
        end: finalEnd,
        source: finalSrc,
        printed: finalDst,
        display: t.verseDisplay,
      });
      byVerse.set(t.verseKey, list);
    }

    // Deduplicate identical spans or overlapping spans within each verse, and simulate sequential replace()
    const corrections: Record<string, [string, string] | Array<[string, string]>> = {};
    let totalPairs = 0;
    let chunkCountChanges = 0;
    let punctChanges = 0;
    const stopRe = /[.··;:;?!]/g;

    for (const [vk, items] of [...byVerse.entries()].sort((a, b) => a[0].localeCompare(b[0], undefined, { numeric: true }))) {
      items.sort((a, b) => a.start - b.start || b.end - a.end);
      const deduped: typeof items = [];
      for (const it of items) {
        const prev = deduped[deduped.length - 1];
        if (prev && it.start < prev.end) {
          // Overlapping or duplicate fix for same span
          if (it.source !== prev.source || it.printed !== prev.printed) {
            rejected.push({ flagId: it.flagId, reason: `overlaps ${prev.flagId} in ${vk}: "${it.source}" vs "${prev.source}"` });
          }
          continue;
        }
        deduped.push(it);
      }

      let sim = deduped[0]!.display;
      const beforeChunks = sim.split(' ').length;
      const beforeStops = (sim.match(stopRe) ?? []).length;
      const pairs: Array<[string, string]> = [];
      for (const it of deduped) {
        if (!sim.includes(it.source)) {
          rejected.push({ flagId: it.flagId, reason: `sequential replace failed in ${vk} for "${it.source}"` });
          continue;
        }
        sim = sim.replace(it.source, it.printed);
        pairs.push([it.source, it.printed]);
      }
      if (pairs.length === 0) continue;
      const afterChunks = sim.split(' ').length;
      const afterStops = (sim.match(stopRe) ?? []).length;
      if (afterChunks !== beforeChunks) chunkCountChanges++;
      if (afterStops !== beforeStops) punctChanges++;

      corrections[vk] = pairs.length === 1 ? pairs[0]! : pairs;
      totalPairs += pairs.length;
    }

    const outPath = join(REPO_ROOT, '.generate-cache/lxx-syntax/ocr-review', `${work}-corrections.json`);
    mkdirSync(join(REPO_ROOT, '.generate-cache/lxx-syntax/ocr-review'), { recursive: true });
    writeFileSync(outPath, JSON.stringify({ corrections, rejected }, null, 2) + '\n', 'utf8');

    const counts = { fix: 0, keep: 0, uncertain: 0, unreviewed: 0 };
    for (const r of reviewedOut) counts[r.verdict as keyof typeof counts]++;
    console.log(
      `${work}: reviewed=${decisions.size}/${triage.length} (${JSON.stringify(counts)}) | validPairs=${totalPairs} across ${Object.keys(corrections).length} verses | rejected=${rejected.length} | chunkCountChanges=${chunkCountChanges} | punctChanges=${punctChanges}`,
    );
    if (rejected.length > 0) {
      console.log('  Rejected samples:', rejected.slice(0, 10));
    }
  }
}

main();
