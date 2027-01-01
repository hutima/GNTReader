/**
 * Compile validated Flash syntax-tagging chunks into compact, verse-fingerprinted
 * per-book JSON under `public/lxx-syntax/<work>.json`.
 *
 * Usage:
 *   node --import tsx scripts/generate/lxx-syntax-compile.ts [work...]
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { LXX_REVISION, LXX_WORKS } from '@/io/lxxBooks';
import {
  LXX_SYNTAX_ROLES,
  LXX_SYNTAX_SCHEMA_VERSION,
  LxxSyntaxSchema,
  type LxxSyntax,
} from '@/io/lxxSyntax';
import { REPO_ROOT } from './harness';
import type { ExtractedWork } from './lxx-syntax-extract';

interface ChunkFile {
  work: string;
  batchId: string;
  sentences: Array<{
    id: number;
    tags: string; // space-separated tags matching ^(-|[1-9][0-9]*(s|v|o|o2|io|p|vc|adv|aux))$
    fallback?: boolean;
  }>;
}

const ROLE_TO_INDEX = new Map<string, number>(
  LXX_SYNTAX_ROLES.map((r, i) => [r, i + 1]),
);
const TAG_RE = /^(-|([1-9][0-9]*)(s|v|o|o2|io|p|vc|adv|aux))$/;

function deriveClauseRule(roleSeq: string[]): string {
  const collapsed: string[] = [];
  for (const r of roleSeq) {
    const up = r.toUpperCase();
    if (collapsed[collapsed.length - 1] !== up) collapsed.push(up);
  }
  return collapsed.join('-');
}

function compileWork(work: string, outDir: string): {
  work: string;
  name: string;
  verses: number;
  words: number;
  roled: number;
  clauses: number;
  crossVerseClauses: number;
  medianClause: number;
  p90Clause: number;
  fallbacks: number;
  bytes: number;
  roles: Record<string, number>;
} {
  const extractedPath = join(REPO_ROOT, '.generate-cache/lxx-syntax/extracted', `${work}.json`);
  if (!existsSync(extractedPath)) throw new Error(`Missing extracted file: ${extractedPath}`);
  const extracted = JSON.parse(readFileSync(extractedPath, 'utf8')) as ExtractedWork;

  const chunkDir = join(REPO_ROOT, '.generate-cache/lxx-syntax/chunks', work);
  if (!existsSync(chunkDir)) throw new Error(`Missing chunk directory: ${chunkDir}`);
  const chunkFiles = readdirSync(chunkDir).filter((f) => f.endsWith('.json')).sort();
  if (chunkFiles.length === 0) throw new Error(`No chunk files in ${chunkDir}`);

  const sentTags = new Map<number, { tags: string[]; fallback: boolean }>();
  for (const file of chunkFiles) {
    const chunk = JSON.parse(readFileSync(join(chunkDir, file), 'utf8')) as ChunkFile;
    for (const s of chunk.sentences) {
      sentTags.set(s.id, { tags: s.tags.trim().split(/\s+/), fallback: Boolean(s.fallback) });
    }
  }

  // Initialize flatPairs arrays per verse
  const versePairs = new Map<string, number[]>();
  for (const [vk, meta] of Object.entries(extracted.verses)) {
    versePairs.set(vk, new Array<number>(2 * meta.chunkCount).fill(0));
  }

  const ruleToIdx = new Map<string, number>();
  const rules: string[] = [];
  const clauses: number[] = []; // clauses[clauseNum - 1] = ruleIdx (0 = no rule)

  const roleCounts: Record<string, number> = {};
  for (const r of LXX_SYNTAX_ROLES) roleCounts[r] = 0;

  let totalWords = 0;
  let totalRoled = 0;
  let fallbacks = 0;
  let crossVerseClauses = 0;
  const clauseLengths: number[] = [];
  let missingSents = 0;
  const sentences: NonNullable<LxxSyntax['sentences']> = {};

  for (const para of extracted.paragraphs) {
    for (const sent of para.sentences) {
      const rec = sentTags.get(sent.id);
      if (!rec) {
        missingSents++;
        throw new Error(`Work ${work}: missing tags for sentence S${sent.id}`);
      }
      if (rec.tags.length !== sent.words.length) {
        throw new Error(`Work ${work} S${sent.id}: got ${rec.tags.length} tags, expected ${sent.words.length}`);
      }
      if (rec.fallback) fallbacks++;
      const first = sent.words[0];
      if (first) (sentences[first.verseKey] ??= []).push(first.chunkIdx);

      const localToGlobal = new Map<number, number>();
      const globalRoles = new Map<number, string[]>();
      const globalVerses = new Map<number, Set<string>>();
      const globalCounts = new Map<number, number>();

      for (let i = 0; i < sent.words.length; i++) {
        const w = sent.words[i]!;
        const raw = rec.tags[i]!;
        const m = TAG_RE.exec(raw);
        if (!m) {
          throw new Error(`Work ${work} S${sent.id} word ${i + 1}: invalid tag "${raw}"`);
        }
        totalWords++;
        if (raw === '-') continue;

        const localClause = Number(m[2]!);
        const role = m[3]!;
        const roleIdx = ROLE_TO_INDEX.get(role)!;

        let globalClause = localToGlobal.get(localClause);
        if (!globalClause) {
          globalClause = clauses.length + 1;
          clauses.push(0); // placeholder for ruleIdx
          localToGlobal.set(localClause, globalClause);
          globalRoles.set(globalClause, []);
          globalVerses.set(globalClause, new Set());
          globalCounts.set(globalClause, 0);
        }

        const arr = versePairs.get(w.verseKey);
        if (!arr) throw new Error(`Work ${work}: unknown verseKey ${w.verseKey}`);
        arr[2 * w.chunkIdx] = globalClause;
        arr[2 * w.chunkIdx + 1] = roleIdx;

        globalRoles.get(globalClause)!.push(role);
        globalVerses.get(globalClause)!.add(w.verseKey);
        globalCounts.set(globalClause, (globalCounts.get(globalClause) ?? 0) + 1);
        roleCounts[role] = (roleCounts[role] ?? 0) + 1;
        totalRoled++;
      }

      for (const [gc, roleSeq] of globalRoles) {
        const ruleStr = deriveClauseRule(roleSeq);
        let rIdx = 0;
        if (ruleStr) {
          const existing = ruleToIdx.get(ruleStr);
          if (existing) {
            rIdx = existing;
          } else {
            rIdx = rules.push(ruleStr);
            ruleToIdx.set(ruleStr, rIdx);
          }
        }
        clauses[gc - 1] = rIdx;
        clauseLengths.push(globalCounts.get(gc) ?? 0);
        if ((globalVerses.get(gc)?.size ?? 0) > 1) crossVerseClauses++;
      }
    }
  }

  if (missingSents > 0) throw new Error(`Work ${work}: ${missingSents} missing sentences`);

  const versesOut: LxxSyntax['verses'] = {};
  for (const [vk, meta] of Object.entries(extracted.verses)) {
    const arr = versePairs.get(vk)!;
    if (arr.some((v) => v > 0)) {
      versesOut[vk] = [meta.fingerprint, arr];
    }
  }

  const payload: LxxSyntax = {
    version: LXX_SYNTAX_SCHEMA_VERSION,
    textRevision: LXX_REVISION,
    work,
    rules,
    clauses,
    verses: versesOut,
    sentences,
  };

  // Validate with Zod before writing
  LxxSyntaxSchema.parse(payload);
  const serialized = JSON.stringify(payload);
  writeFileSync(join(outDir, `${work}.json`), serialized);

  clauseLengths.sort((a, b) => a - b);
  const medianClause = clauseLengths.length ? clauseLengths[Math.floor(clauseLengths.length / 2)]! : 0;
  const p90Clause = clauseLengths.length ? clauseLengths[Math.floor(clauseLengths.length * 0.9)]! : 0;

  return {
    work,
    name: extracted.name,
    verses: Object.keys(versesOut).length,
    words: totalWords,
    roled: totalRoled,
    clauses: clauses.length,
    crossVerseClauses,
    medianClause,
    p90Clause,
    fallbacks,
    bytes: Buffer.byteLength(serialized, 'utf8'),
    roles: roleCounts,
  };
}

function main() {
  const outDir = join(REPO_ROOT, 'public/lxx-syntax');
  mkdirSync(outDir, { recursive: true });
  const requested = new Set(process.argv.slice(2));
  const works = LXX_WORKS.filter((w) => w.annotations && (!requested.size || requested.has(w.work)));
  if (requested.size && requested.size !== works.length) {
    throw new Error('Unknown LXX work code');
  }

  let totWords = 0;
  let totRoled = 0;
  let totClauses = 0;
  let totCross = 0;
  let totFallbacks = 0;
  let totBytes = 0;
  const totRoles: Record<string, number> = {};

  for (const w of works) {
    const stat = compileWork(w.work, outDir);
    totWords += stat.words;
    totRoled += stat.roled;
    totClauses += stat.clauses;
    totCross += stat.crossVerseClauses;
    totFallbacks += stat.fallbacks;
    totBytes += stat.bytes;
    for (const [k, v] of Object.entries(stat.roles)) totRoles[k] = (totRoles[k] ?? 0) + v;
    const pct = stat.words ? ((100 * stat.roled) / stat.words).toFixed(1) : '0.0';
    console.log(
      `${stat.work} ${stat.name.padEnd(28)} ${String(stat.words).padStart(5)}w | ${pct}% roled | ${String(stat.clauses).padStart(4)} cl (${stat.crossVerseClauses} xv, med=${stat.medianClause}, p90=${stat.p90Clause}) | fb=${stat.fallbacks} | ${(stat.bytes / 1024).toFixed(1)}KB`,
    );
  }
  const pctAll = totWords ? ((100 * totRoled) / totWords).toFixed(1) : '0.0';
  console.log(`\nTOTAL (${works.length} works): ${totWords} words, ${totRoled} roled (${pctAll}%), ${totClauses} clauses (${totCross} cross-verse), fallbacks=${totFallbacks}, size=${(totBytes / 1024 / 1024).toFixed(2)} MB`);
  console.log('Role distribution:', Object.entries(totRoles).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k}=${v} (${((100 * v) / Math.max(1, totRoled)).toFixed(1)}%)`).join(', '));
}

main();
