#!/usr/bin/env python3
"""Apply validated Swete text-correction waves to lxxManifest.ts and build targeted retag plans.

Phase 1 (default):
  Back up manifest, service worker, glosses, and per-work artifacts under
  `.generate-cache/lxx-syntax/swete-wave-backup/<wave>/`, merge existing manifest
  `textCorrections` with `swete-plans/<w>.json` (`auto_apply`) and `<w>-resolved.json`
  (`accepted`), validate 100% sequential replay against `swete/<w>.json` (using
  `lxxOpeningText` for chapter 1 verse 0), and update ONLY the targeted works in
  `src/io/lxxManifest.ts` (bumping `morphologyRevision`).

Phase 2 (--retag-plan):
  Verify all unmodified verses match the wave backup, compute `pending` sentence IDs
  via `scripts/generate/swete_retag.py`, optionally reconcile `ocr-retag/<w>.json`
  `bucketB` sentences (--include-bucket-b), and emit `retag-plan-<w>.json` under
  `.generate-cache/lxx-syntax/swete-wave-backup/<wave>/`.
"""
from __future__ import annotations

import argparse
import json
import shutil
import subprocess
import sys
from pathlib import Path
from typing import Any

DEFAULT_REPO_ROOT = Path(__file__).resolve().parents[3]


def run_tsx_manifest_info(repo_root: Path, works: list[str]) -> dict[str, dict[str, Any]]:
    """Read manifest configs and lxxOpeningText directly from TypeScript sources."""
    script = """
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { LXX_MANIFEST } from './src/io/lxxManifest.ts';
import { lxxOpeningText } from './src/io/lxx.ts';

const works = JSON.parse(process.argv[1]);
const out = {};
for (const w of works) {
  const entry = LXX_MANIFEST.find((e) => e.work === w);
  if (!entry) throw new Error(`Missing LXX_MANIFEST entry for work ${w}`);
  if (!entry.reader) throw new Error(`Missing reader config for work ${w}`);
  const swPath = join('.generate-cache/lxx-syntax/swete', `${w}.json`);
  let firstKey = null;
  let openingText = null;
  if (existsSync(swPath)) {
    const sw = JSON.parse(readFileSync(swPath, 'utf8'));
    const keys = Object.keys(sw.original || {});
    if (keys.length > 0) {
      firstKey = keys[0];
      openingText = lxxOpeningText(sw.original[firstKey], entry.reader.bookNum);
    }
  }
  out[w] = {
    work: w,
    name: entry.name,
    bookNum: entry.reader.bookNum,
    morphologyRevision: entry.reader.morphologyRevision ?? null,
    textCorrections: entry.reader.textCorrections ?? {},
    verseInsertions: entry.reader.verseInsertions ?? [],
    firstKey,
    openingText,
  };
}
console.log(JSON.stringify(out));
"""
    proc = subprocess.run(
        ['node', '--import', 'tsx', '-e', script, json.dumps(works)],
        cwd=repo_root,
        check=True,
        capture_output=True,
        text=True,
    )
    return json.loads(proc.stdout)


def normalize_correction_pairs(value: Any) -> list[list[str]]:
    """Normalize a manifest textCorrections verse value into a list of [before, after] pairs."""
    if not value:
        return []
    if isinstance(value[0], str):
        return [[str(value[0]), str(value[1])]]
    return [[str(p[0]), str(p[1])] for p in value]


def ts_string_literal(value: str) -> str:
    """Format a Python string as a single-quoted TypeScript string literal."""
    escaped = (
        value.replace('\\', '\\\\')
        .replace("'", "\\'")
        .replace('\n', '\\n')
        .replace('\r', '\\r')
        .replace('\t', '\\t')
    )
    return f"'{escaped}'"


def format_text_corrections_ts(
    corrections: dict[str, list[list[str]]],
    key_order: list[str],
    indent: str,
) -> str:
    """Format merged textCorrections as clean TypeScript matching lxxManifest.ts style."""
    ordered_keys = [k for k in key_order if k in corrections]
    extra_keys = sorted(k for k in corrections if k not in set(ordered_keys))
    all_keys = ordered_keys + extra_keys
    inner_indent = indent + '  '
    lines = ['textCorrections: {']
    for k in all_keys:
        pairs = corrections[k]
        if len(pairs) == 1:
            b, a = pairs[0]
            val_ts = f'[{ts_string_literal(b)}, {ts_string_literal(a)}]'
        else:
            inner = ', '.join(
                f'[{ts_string_literal(b)}, {ts_string_literal(a)}]' for b, a in pairs
            )
            val_ts = f'[{inner}]'
        lines.append(f'{inner_indent}{ts_string_literal(k)}: {val_ts},')
    lines.append(f'{indent}}}')
    return '\n'.join(lines)


def skip_ts_string(src: str, pos: int) -> int:
    """Return index immediately after a quoted string or template literal starting at pos."""
    quote = src[pos]
    i = pos + 1
    n = len(src)
    while i < n:
        ch = src[i]
        if ch == '\\':
            i += 2
            continue
        if quote == '`' and ch == '$' and i + 1 < n and src[i + 1] == '{':
            i = find_matching_delim(src, i + 1, '{', '}') + 1
            continue
        if ch == quote:
            return i + 1
        i += 1
    raise ValueError(f'Unterminated string literal at offset {pos}')


def find_matching_delim(src: str, open_pos: int, open_ch: str, close_ch: str) -> int:
    """Find matching closing delimiter from open_pos, respecting TS strings and comments."""
    depth = 0
    i = open_pos
    n = len(src)
    while i < n:
        ch = src[i]
        if ch in ("'", '"', '`'):
            i = skip_ts_string(src, i)
            continue
        if ch == '/' and i + 1 < n:
            nxt = src[i + 1]
            if nxt == '/':
                nl = src.find('\n', i + 2)
                i = n if nl == -1 else nl + 1
                continue
            if nxt == '*':
                end = src.find('*/', i + 2)
                if end == -1:
                    raise ValueError(f'Unterminated block comment at offset {i}')
                i = end + 2
                continue
        if ch == open_ch:
            depth += 1
        elif ch == close_ch:
            depth -= 1
            if depth == 0:
                return i
        i += 1
    raise ValueError(f'Unmatched {open_ch} at offset {open_pos}')


def iter_top_level_properties(obj_src: str, obj_start: int, obj_end: int) -> list[tuple[str, int, int]]:
    """Return top-level (prop_name, key_start, value_end) spans inside `{ ... }`."""
    props: list[tuple[str, int, int]] = []
    i = obj_start + 1
    while i < obj_end:
        ch = obj_src[i]
        if ch.isspace() or ch == ',':
            i += 1
            continue
        if ch == '/' and i + 1 < obj_end:
            nxt = obj_src[i + 1]
            if nxt == '/':
                nl = obj_src.find('\n', i + 2, obj_end)
                i = obj_end if nl == -1 else nl + 1
                continue
            if nxt == '*':
                end = obj_src.find('*/', i + 2, obj_end)
                i = obj_end if end == -1 else end + 2
                continue
        # Parse property key (identifier or quoted string)
        key_start = i
        if ch in ("'", '"'):
            key_end = skip_ts_string(obj_src, i)
            prop_name = obj_src[i + 1 : key_end - 1]
            i = key_end
        elif ch.isalpha() or ch in ('_', '$'):
            while i < obj_end and (obj_src[i].isalnum() or obj_src[i] in ('_', '$')):
                i += 1
            prop_name = obj_src[key_start:i]
        else:
            raise ValueError(f'Unexpected token in object literal at {i}: {obj_src[i:i+30]!r}')

        while i < obj_end and obj_src[i].isspace():
            i += 1
        if i >= obj_end or obj_src[i] != ':':
            raise ValueError(f'Expected ":" after property {prop_name!r} at {i}')
        i += 1
        # Scan until top-level comma or obj_end
        val_end = i
        while val_end < obj_end:
            vc = obj_src[val_end]
            if vc in ("'", '"', '`'):
                val_end = skip_ts_string(obj_src, val_end)
                continue
            if vc == '/' and val_end + 1 < obj_end:
                nxt = obj_src[val_end + 1]
                if nxt == '/':
                    nl = obj_src.find('\n', val_end + 2, obj_end)
                    val_end = obj_end if nl == -1 else nl + 1
                    continue
                if nxt == '*':
                    end = obj_src.find('*/', val_end + 2, obj_end)
                    val_end = obj_end if end == -1 else end + 2
                    continue
            if vc == '{':
                val_end = find_matching_delim(obj_src, val_end, '{', '}') + 1
                continue
            if vc == '[':
                val_end = find_matching_delim(obj_src, val_end, '[', ']') + 1
                continue
            if vc == '(':
                val_end = find_matching_delim(obj_src, val_end, '(', ')') + 1
                continue
            if vc == ',':
                break
            val_end += 1
        props.append((prop_name, key_start, val_end))
        i = val_end + 1
    return props


def find_work_reader_span(manifest_src: str, work: str) -> tuple[int, int]:
    """Locate the `{ ... }` span of `reader` inside `entry({ ... work: '<work>' ... })`."""
    marker = f"work: '{work}'"
    idx = manifest_src.find(marker)
    if idx == -1:
        marker = f'work: "{work}"'
        idx = manifest_src.find(marker)
    if idx == -1:
        raise ValueError(f'Could not find entry for work {work!r} in lxxManifest.ts')
    entry_call = manifest_src.rfind('entry({', 0, idx)
    if entry_call == -1:
        raise ValueError(f'Could not find entry({{ for work {work!r}')
    entry_open = entry_call + len('entry(')
    entry_close = find_matching_delim(manifest_src, entry_open, '{', '}')
    if not (entry_open < idx < entry_close):
        raise ValueError(f'Work marker {work!r} outside entry({{...}}) span')
    for prop, kstart, vend in iter_top_level_properties(manifest_src, entry_open, entry_close):
        if prop == 'reader':
            brace_open = manifest_src.find('{', kstart, vend)
            brace_close = find_matching_delim(manifest_src, brace_open, '{', '}')
            return brace_open, brace_close
    raise ValueError(f'Could not find reader object for work {work!r}')


def update_manifest_work_block(
    manifest_src: str,
    work: str,
    new_morph_rev: int,
    merged_corrections: dict[str, list[list[str]]],
    key_order: list[str],
) -> str:
    """Update ONLY the targeted work's `reader` block with morphologyRevision and textCorrections."""
    r_open, r_close = find_work_reader_span(manifest_src, work)
    line_start = manifest_src.rfind('\n', 0, r_open) + 1
    entry_indent = ''
    for ch in manifest_src[line_start:r_open]:
        if ch in (' ', '\t'):
            entry_indent += ch
        else:
            break
    # Determine property indentation inside reader: { ... }
    is_multiline = '\n' in manifest_src[r_open : r_close + 1]
    if is_multiline:
        prop_indent = entry_indent + '  '
    else:
        prop_indent = entry_indent + '  '

    reader_body = manifest_src[r_open : r_close + 1]
    props = iter_top_level_properties(reader_body, 0, len(reader_body) - 1)

    if is_multiline:
        # Modify existing properties in reverse offset order so indices remain valid.
        tc_prop = next((p for p in props if p[0] == 'textCorrections'), None)
        mr_prop = next((p for p in props if p[0] == 'morphologyRevision'), None)

        # Infer actual property indent from first multiline property if available.
        for _, ks, _ in props:
            ls = reader_body.rfind('\n', 0, ks)
            if ls != -1:
                ind = reader_body[ls + 1 : ks]
                if ind and all(c in (' ', '\t') for c in ind):
                    prop_indent = ind
                    break

        edits: list[tuple[int, int, str]] = []
        tc_ts = format_text_corrections_ts(merged_corrections, key_order, prop_indent)
        if tc_prop is not None:
            edits.append((tc_prop[1], tc_prop[2], tc_ts))
        if mr_prop is not None:
            edits.append((mr_prop[1], mr_prop[2], f'morphologyRevision: {new_morph_rev}'))

        # Apply edits from right to left
        updated_body = reader_body
        for s, e, rep in sorted(edits, key=lambda x: x[0], reverse=True):
            updated_body = updated_body[:s] + rep + updated_body[e:]

        # Insert missing properties cleanly
        if mr_prop is None:
            # Insert morphologyRevision right after opening `{` (or before closing `}`)
            first_nl = updated_body.find('\n')
            if first_nl != -1:
                updated_body = (
                    updated_body[: first_nl + 1]
                    + f'{prop_indent}morphologyRevision: {new_morph_rev},\n'
                    + updated_body[first_nl + 1 :]
                )
        if tc_prop is None and merged_corrections:
            close_brace = len(updated_body) - 1
            last_nl = updated_body.rfind('\n', 0, close_brace)
            before_close = updated_body[:close_brace].rstrip()
            trailing_comma = '' if before_close.endswith(',') or before_close.endswith('{') else ','
            tc_ts = format_text_corrections_ts(merged_corrections, key_order, prop_indent)
            if last_nl != -1:
                updated_body = (
                    before_close
                    + trailing_comma
                    + '\n'
                    + prop_indent
                    + tc_ts
                    + ',\n'
                    + updated_body[last_nl + 1 :]
                )
        return manifest_src[:r_open] + updated_body + manifest_src[r_close + 1 :]

    # Single-line reader: { ... } -> expand cleanly to multi-line reader block.
    prop_snippets: list[str] = []
    has_mr = False
    for name, ks, ve in props:
        if name == 'morphologyRevision':
            prop_snippets.append(f'morphologyRevision: {new_morph_rev}')
            has_mr = True
        elif name == 'textCorrections':
            continue
        else:
            prop_snippets.append(reader_body[ks:ve].strip())
    if not has_mr:
        prop_snippets.append(f'morphologyRevision: {new_morph_rev}')
    if merged_corrections:
        prop_snippets.append(format_text_corrections_ts(merged_corrections, key_order, prop_indent))
    lines = ['{']
    for snip in prop_snippets:
        lines.append(f'{prop_indent}{snip},')
    lines.append(f'{entry_indent}}}')
    expanded = '\n'.join(lines)
    return manifest_src[:r_open] + expanded + manifest_src[r_close + 1 :]


def backup_wave_inputs(repo_root: Path, backup_dir: Path, works: list[str]) -> None:
    """Create pre-wave backup snapshot under swete-wave-backup/<wave>/."""
    if (backup_dir / 'applied-summary.json').exists():
        raise RuntimeError(
            f'Backup already exists with applied-summary.json at {backup_dir}; '
            'refusing to overwrite pre-wave backup.'
        )
    backup_dir.mkdir(parents=True, exist_ok=True)

    shared_files = [
        Path('src/io/lxxManifest.ts'),
        Path('src/sw.ts'),
        Path('src/io/lxx-glosses/corpus.json'),
        Path('src/io/lxx-glosses/sources.json'),
    ]
    for rel in shared_files:
        src = repo_root / rel
        if src.exists():
            dst = backup_dir / rel
            dst.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(src, dst)

    for w in works:
        per_work_files = [
            Path(f'.generate-cache/lxx-syntax/extracted/{w}.json'),
            Path(f'.generate-cache/lxx-syntax/swete/{w}.json'),
            Path(f'public/lxx-morph/{w}.json'),
            Path(f'public/lxx-syntax/{w}.json'),
        ]
        flags_dir = repo_root / 'scripts/generate/lxx-ocr-flags'
        if flags_dir.is_dir():
            for flag_file in sorted(flags_dir.glob(f'{w}*.json')):
                per_work_files.append(flag_file.relative_to(repo_root))

        for rel in per_work_files:
            src = repo_root / rel
            if src.exists():
                dst = backup_dir / rel
                dst.parent.mkdir(parents=True, exist_ok=True)
                shutil.copy2(src, dst)

        chunks_src = repo_root / '.generate-cache/lxx-syntax/chunks' / w
        if chunks_src.is_dir():
            chunks_dst = backup_dir / '.generate-cache/lxx-syntax/chunks' / w
            if chunks_dst.exists():
                shutil.rmtree(chunks_dst)
            shutil.copytree(chunks_src, chunks_dst)


def apply_wave(repo_root: Path, wave: str, works: list[str]) -> dict[str, Any]:
    """Back up inputs, merge and validate repairs, and update lxxManifest.ts."""
    cache_dir = repo_root / '.generate-cache/lxx-syntax'
    backup_dir = cache_dir / 'swete-wave-backup' / wave
    backup_wave_inputs(repo_root, backup_dir, works)

    manifest_info = run_tsx_manifest_info(repo_root, works)
    manifest_path = repo_root / 'src/io/lxxManifest.ts'
    manifest_src = manifest_path.read_text(encoding='utf-8')

    summary: dict[str, Any] = {'wave': wave, 'works': {}}

    for w in works:
        info = manifest_info[w]
        swete_path = cache_dir / 'swete' / f'{w}.json'
        swete = json.loads(swete_path.read_text(encoding='utf-8'))
        original_verses: dict[str, str] = swete['original']
        base_verses: dict[str, str] = swete['base']
        first_key = info['firstKey']
        opening_text = info['openingText']

        plan_path = cache_dir / 'swete-plans' / f'{w}.json'
        plan = json.loads(plan_path.read_text(encoding='utf-8'))
        auto_apply: dict[str, list[list[str]]] = plan.get('auto_apply', {})

        resolved_path = cache_dir / 'swete-plans' / f'{w}-resolved.json'
        resolved_by_verse: dict[str, list[list[str]]] = {}
        if resolved_path.exists():
            resolved = json.loads(resolved_path.read_text(encoding='utf-8'))
            for item in resolved.get('accepted', []):
                resolved_by_verse.setdefault(item['verse'], []).append(item['pair'])

        existing_raw: dict[str, Any] = info['textCorrections']
        existing_pairs: dict[str, list[list[str]]] = {
            v: normalize_correction_pairs(val) for v, val in existing_raw.items()
        }

        all_verses = set(existing_pairs) | set(auto_apply) | set(resolved_by_verse)
        merged: dict[str, list[list[str]]] = {}
        conflicts: list[dict[str, Any]] = []
        auto_attempted = 0
        auto_applied = 0
        res_attempted = 0
        res_applied = 0
        new_verses: list[str] = []

        for v in all_verses:
            if v not in original_verses:
                raise ValueError(f'{w} {v}: verse missing from swete/{w}.json original')
            disp = opening_text if v == first_key and opening_text is not None else original_verses[v]
            verse_pairs: list[list[str]] = []

            # 1. Replay existing manifest pairs first and verify exact match with swete base.
            for before, after in existing_pairs.get(v, []):
                if before not in disp:
                    raise ValueError(
                        f'{w} {v}: stale existing textCorrection {before!r} not in {disp!r}'
                    )
                disp = disp.replace(before, after, 1)
                verse_pairs.append([before, after])
            if disp != base_verses[v]:
                raise ValueError(
                    f'{w} {v}: replay of existing textCorrections diverged from swete base'
                )

            # 2. Replay new auto_apply pairs, then resolved accepted pairs sequentially.
            verse_added = 0
            shipped = list(verse_pairs)   # applied by an earlier wave: a second replay would double text in place
            for before, after in auto_apply.get(v, []):
                if [before, after] in shipped:
                    continue
                auto_attempted += 1
                if disp.count(before) != 1:
                    conflicts.append({'verse': v, 'source': 'auto_apply', 'pair': [before, after]})
                    continue
                disp = disp.replace(before, after, 1)
                verse_pairs.append([before, after])
                auto_applied += 1
                verse_added += 1

            for before, after in resolved_by_verse.get(v, []):
                if [before, after] in shipped:
                    continue
                res_attempted += 1
                if disp.count(before) != 1:
                    conflicts.append({'verse': v, 'source': 'resolved', 'pair': [before, after]})
                    continue
                disp = disp.replace(before, after, 1)
                verse_pairs.append([before, after])
                res_applied += 1
                verse_added += 1

            if verse_pairs:
                merged[v] = verse_pairs
            if verse_added > 0:
                new_verses.append(v)

        # Final 100% replay check of the entire merged textCorrections[v] against original[v] / openingText
        for v, pairs in merged.items():
            disp = opening_text if v == first_key and opening_text is not None else original_verses[v]
            for before, after in pairs:
                if before not in disp:
                    raise ValueError(f'{w} {v}: final replay validation failed on {before!r}')
                disp = disp.replace(before, after, 1)

        old_rev = info['morphologyRevision']
        new_rev = (2 if old_rev is None else int(old_rev)) + 1  # an unset revision is cached as v2 (src/persistence/db.ts)
        key_order = list(original_verses.keys())
        manifest_src = update_manifest_work_block(
            manifest_src, w, new_rev, merged, key_order
        )

        existing_count = sum(len(v) for v in existing_pairs.values())
        merged_count = sum(len(v) for v in merged.values())
        summary['works'][w] = {
            'name': info['name'],
            'old_morphology_revision': old_rev,
            'new_morphology_revision': new_rev,
            'existing_pairs': existing_count,
            'auto_attempted': auto_attempted,
            'auto_applied': auto_applied,
            'resolved_attempted': res_attempted,
            'resolved_applied': res_applied,
            'merged_pairs': merged_count,
            'merged_verses': len(merged),
            'new_verses': sorted(new_verses, key=lambda k: key_order.index(k) if k in original_verses else 999999),
            'conflicts': conflicts,
        }

    tmp_manifest = manifest_path.with_suffix('.ts.tmp')
    tmp_manifest.write_text(manifest_src, encoding='utf-8')
    tmp_manifest.replace(manifest_path)

    (backup_dir / 'applied-summary.json').write_text(
        json.dumps(summary, ensure_ascii=False, indent=2) + '\n',
        encoding='utf-8',
    )
    return summary


def reconcile_bucket_b(
    ocr_retag_path: Path,
    old_ext: dict[str, Any],
    new_ext: dict[str, Any],
    reused_old_to_new: dict[int, int],
    pending_set: set[int],
    retag_mod: Any,
) -> tuple[set[int], dict[str, int]]:
    """Map pre-wave Bucket B sentences to post-wave new sentence IDs."""
    ocr = json.loads(ocr_retag_path.read_text(encoding='utf-8'))
    bucket_b = ocr.get('bucketB', [])
    old_sents = retag_mod.sentences(old_ext)
    new_sents = retag_mod.sentences(new_ext)

    # Index new sentences by (verseKey, chunkIdx) and by verseKey for fallback matching.
    by_token: dict[tuple[str, int], set[int]] = {}
    by_verse: dict[str, set[int]] = {}
    for sid, sent in new_sents.items():
        for w in sent['words']:
            by_token.setdefault((w['verseKey'], w['chunkIdx']), set()).add(sid)
            by_verse.setdefault(w['verseKey'], set()).add(sid)

    matched_ids: set[int] = set()
    same_id = 0
    shifted_id = 0
    changed_in_pending = 0
    unmatched = 0

    for item in bucket_b:
        old_id = item['id']
        old_sent = item['sentence']
        if old_id in old_sents and old_sents[old_id]['words'] != old_sent['words']:
            raise ValueError(
                f'Bucket B S{old_id} words differ from pre-wave extracted work; stale ocr-retag'
            )

        if old_id in reused_old_to_new:
            new_id = reused_old_to_new[old_id]
            matched_ids.add(new_id)
            if new_id == old_id:
                same_id += 1
            else:
                shifted_id += 1
            continue

        # Sentence changed or shifted boundary during Wave 1: map by (verseKey, chunkIdx) / verseKey.
        cand_ids: set[int] = set()
        for w in old_sent['words']:
            cand_ids |= by_token.get((w['verseKey'], w['chunkIdx']), set())
        if not cand_ids:
            for w in old_sent['words']:
                cand_ids |= by_verse.get(w['verseKey'], set())
        if not cand_ids:
            unmatched += 1
            continue
        matched_ids |= cand_ids
        if cand_ids & pending_set:
            changed_in_pending += 1

    stats = {
        'bucket_b_total': len(bucket_b),
        'bucket_b_same_id': same_id,
        'bucket_b_shifted_id': shifted_id,
        'bucket_b_changed_overlapping_pending': changed_in_pending,
        'bucket_b_unmatched': unmatched,
        'bucket_b_unique_new_ids': len(matched_ids),
    }
    return matched_ids, stats


def build_retag_plans(
    repo_root: Path,
    wave: str,
    works: list[str],
    include_bucket_b: bool,
) -> dict[str, Any]:
    """Verify unmodified verses, compute pending via swete_retag, and write retag-plan-<w>.json."""
    cache_dir = repo_root / '.generate-cache/lxx-syntax'
    backup_dir = cache_dir / 'swete-wave-backup' / wave
    applied_summary = json.loads((backup_dir / 'applied-summary.json').read_text(encoding='utf-8'))

    scripts_dir = repo_root / 'scripts/generate'
    sys.dont_write_bytecode = True
    if str(scripts_dir) not in sys.path:
        sys.path.insert(0, str(scripts_dir))
    import swete_retag as retag

    summary: dict[str, Any] = {'wave': wave, 'include_bucket_b': include_bucket_b, 'works': {}}

    for w in works:
        old_ext = json.loads(
            (backup_dir / '.generate-cache/lxx-syntax/extracted' / f'{w}.json').read_text(encoding='utf-8')
        )
        new_ext = json.loads((cache_dir / 'extracted' / f'{w}.json').read_text(encoding='utf-8'))
        orig_chunks = [
            json.loads(p.read_text(encoding='utf-8'))
            for p in sorted((backup_dir / '.generate-cache/lxx-syntax/chunks' / w).glob('*.json'))
        ]

        # Verify all unmodified verses are 100% identical between backup and new extraction.
        touched_verses = set(applied_summary['works'][w]['new_verses'])
        old_verses = old_ext['verses']
        new_verses = new_ext['verses']
        inserted = {
            f"{ins['before'].split(':')[0]}:{verse['label']}"
            for ins in run_tsx_manifest_info(repo_root, [w])[w]['verseInsertions']
            for verse in ins['verses']
        }
        # Whole verses may be added only through the manifest's verseInsertions.
        if set(old_verses) - set(new_verses) or set(new_verses) - set(old_verses) - inserted:
            diff_keys = sorted(set(old_verses) ^ set(new_verses))
            raise ValueError(f'{w}: verse key set changed: {diff_keys[:10]}')
        unmodified_mismatches = [
            k for k in old_verses if k not in touched_verses and old_verses[k] != new_verses[k]
        ]
        # A correction may move a phrase boundary into the neighbouring verse: same words, different chunkCount.
        order = list(old_verses)
        unmodified_mismatches = [
            k for k in unmodified_mismatches
            if old_verses[k]['fingerprint'] != new_verses[k]['fingerprint']
            or not touched_verses & set(order[max(0, order.index(k) - 1):order.index(k) + 2])
        ]
        if unmodified_mismatches:
            raise ValueError(
                f'{w}: unmodified verses changed fingerprint/chunkCount: {unmodified_mismatches[:10]}'
            )

        backup_swete_path = backup_dir / '.generate-cache/lxx-syntax/swete' / f'{w}.json'
        new_swete_path = cache_dir / 'swete' / f'{w}.json'
        if backup_swete_path.exists() and new_swete_path.exists():
            old_swete = json.loads(backup_swete_path.read_text(encoding='utf-8'))
            new_swete = json.loads(new_swete_path.read_text(encoding='utf-8'))
            text_mismatches = [
                k for k in old_swete['base']
                if k not in touched_verses and old_swete['base'][k] != new_swete['base'].get(k)
            ]
            if text_mismatches:
                raise ValueError(
                    f'{w}: unmodified verses changed display text: {text_mismatches[:10]}'
                )

        rows, pending = retag.rebuild(old_ext, new_ext, orig_chunks, {})
        pending_set = set(pending)

        # Reconstruct exact old_id -> new_id map for uniquely reused sentences (same rule as rebuild).
        before = retag.sentences(old_ext)
        after = retag.sentences(new_ext)
        before_by_sig: dict[str, list[int]] = {}
        for sid, s in before.items():
            before_by_sig.setdefault(retag.signature(s), []).append(sid)
        after_counts: dict[str, int] = {}
        for s in after.values():
            sig = retag.signature(s)
            after_counts[sig] = after_counts.get(sig, 0) + 1
        reused_old_to_new: dict[int, int] = {}
        for sid, s in after.items():
            sig = retag.signature(s)
            matches = before_by_sig.get(sig, [])
            if len(matches) == 1 and after_counts[sig] == 1:
                reused_old_to_new[matches[0]] = sid

        bucket_b_ids: set[int] = set()
        bucket_b_stats: dict[str, int] = {}
        if include_bucket_b:
            ocr_path = cache_dir / 'ocr-retag' / f'{w}.json'
            if ocr_path.exists():
                bucket_b_ids, bucket_b_stats = reconcile_bucket_b(
                    ocr_path, old_ext, new_ext, reused_old_to_new, pending_set, retag
                )

        target_ids = pending_set | bucket_b_ids
        paragraphs_out: list[dict[str, Any]] = []
        word_count = 0
        for p in new_ext['paragraphs']:
            kept_sents = [s for s in p['sentences'] if s['id'] in target_ids]
            if kept_sents:
                paragraphs_out.append({
                    'id': p['id'],
                    'chapter': p['chapter'],
                    'chapterLabel': p['chapterLabel'],
                    'sentences': kept_sents,
                })
                word_count += sum(len(s['words']) for s in kept_sents)

        plan_payload = {
            'work': new_ext['work'],
            'name': new_ext['name'],
            'batchId': f'{w}_{wave}_retag',
            'wordCount': word_count,
            'paragraphs': paragraphs_out,
        }
        plan_path = backup_dir / f'retag-plan-{w}.json'
        plan_path.write_text(json.dumps(plan_payload, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')

        summary['works'][w] = {
            'old_sentences': len(before),
            'new_sentences': len(after),
            'reused_sentences': len(rows),
            'pending_changed_ids': pending,
            'pending_changed_count': len(pending),
            'unmodified_verses_checked': len(old_verses) - len(touched_verses),
            'unmodified_verses_identical': True,
            'bucket_b': bucket_b_stats,
            'bucket_b_added_beyond_pending': len(bucket_b_ids - pending_set),
            'union_target_count': len(target_ids),
            'union_word_count': word_count,
            'retag_plan_path': str(plan_path),
        }

    (backup_dir / 'retag-summary.json').write_text(
        json.dumps(summary, ensure_ascii=False, indent=2) + '\n',
        encoding='utf-8',
    )
    return summary


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--wave', required=True, help='Wave name, e.g. wave1')
    parser.add_argument('--works', required=True, nargs='+', help='Work IDs, e.g. 013 014')
    parser.add_argument('--include-bucket-b', action='store_true', help='Union ocr-retag bucketB backlog')
    parser.add_argument('--retag-plan', action='store_true', help='Build retag-plan-<w>.json after extraction')
    parser.add_argument('--repo-root', type=Path, default=DEFAULT_REPO_ROOT)
    args = parser.parse_args()

    if args.retag_plan:
        result = build_retag_plans(args.repo_root, args.wave, args.works, args.include_bucket_b)
    else:
        result = apply_wave(args.repo_root, args.wave, args.works)
    print(json.dumps(result, ensure_ascii=False, indent=2))


if __name__ == '__main__':
    main()
