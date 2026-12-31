#!/usr/bin/env python3
"""Apply validated Swete text-correction waves to public/lxx/*.xml and build targeted retag plans.

Phase 1 (default):
  Back up the XML, correction record, service worker, glosses, and per-work artifacts under
  `.generate-cache/lxx-syntax/swete-wave-backup/<wave>/`, apply `swete-plans/<w>.json`
  (`auto_apply`) and `<w>-resolved.json` (`accepted`) to the current text, skipping pairs
  that lxx-scan-corrections.json lists as already in it, write the new verses into the
  targeted works' XML and add the pairs to that record.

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
import sys
from pathlib import Path
from typing import Any

DEFAULT_REPO_ROOT = Path(__file__).resolve().parents[3]
sys.dont_write_bytecode = True
sys.path.insert(0, str(DEFAULT_REPO_ROOT / 'scripts/generate'))
import lxx_text  # noqa: E402


def scan_record(repo_root: Path, work: str) -> dict[str, Any]:
    """Corrections already written into the XML of one work (lxx-scan-corrections.json)."""
    return lxx_text.record(repo_root)['works'].get(work, {})


def backup_wave_inputs(repo_root: Path, backup_dir: Path, works: list[str]) -> None:
    """Create pre-wave backup snapshot under swete-wave-backup/<wave>/."""
    if (backup_dir / 'applied-summary.json').exists():
        raise RuntimeError(
            f'Backup already exists with applied-summary.json at {backup_dir}; '
            'refusing to overwrite pre-wave backup.'
        )
    backup_dir.mkdir(parents=True, exist_ok=True)

    shared_files = [
        lxx_text.RECORD,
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
            lxx_text.xml_path(w, repo_root).relative_to(repo_root),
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
    """Back up inputs, validate the repairs, and write the repaired verses into public/lxx/*.xml."""
    cache_dir = repo_root / '.generate-cache/lxx-syntax'
    backup_dir = cache_dir / 'swete-wave-backup' / wave
    backup_wave_inputs(repo_root, backup_dir, works)

    summary: dict[str, Any] = {'wave': wave, 'works': {}}
    changes: dict[str, tuple[dict[str, str], dict[str, list[list[str]]]]] = {}

    for w in works:
        swete = json.loads((cache_dir / 'swete' / f'{w}.json').read_text(encoding='utf-8'))
        base: dict[str, str] = swete['base']
        for v in lxx_text.verses(lxx_text.xml_path(w, repo_root).read_bytes()):
            if v.key not in swete.get('duplicates', {}) and base.get(v.key) != v.text:
                raise ValueError(f'{w} {v.key}: the swete export is older than the XML; run swete-export.ts')

        plan = json.loads((cache_dir / 'swete-plans' / f'{w}.json').read_text(encoding='utf-8'))
        resolved: dict[str, list[list[str]]] = {}
        resolved_path = cache_dir / 'swete-plans' / f'{w}-resolved.json'
        if resolved_path.exists():
            for item in json.loads(resolved_path.read_text(encoding='utf-8')).get('accepted', []):
                resolved.setdefault(item['verse'], []).append(item['pair'])
        sources = {'auto_apply': plan.get('auto_apply', {}), 'resolved': resolved}
        shipped = scan_record(repo_root, w).get('corrections', {})

        texts: dict[str, str] = {}
        added: dict[str, list[list[str]]] = {}
        conflicts: list[dict[str, Any]] = []
        attempted = dict.fromkeys(sources, 0)
        applied = dict.fromkeys(sources, 0)
        for source, by_verse in sources.items():
            for v, pairs in by_verse.items():
                if v not in base:
                    raise ValueError(f'{w} {v}: verse missing from swete/{w}.json')
                for before, after in pairs:
                    if [before, after] in shipped.get(v, []):   # a second replay would double text in place
                        continue
                    attempted[source] += 1
                    text = texts.get(v, base[v])
                    if text.count(before) != 1:
                        conflicts.append({'verse': v, 'source': source, 'pair': [before, after]})
                        continue
                    texts[v] = ' '.join(text.replace(before, after, 1).split())
                    added.setdefault(v, []).append([before, after])
                    applied[source] += 1

        order = {k: i for i, k in enumerate(base)}
        changes[w] = (texts, added)
        summary['works'][w] = {
            'auto_attempted': attempted['auto_apply'],
            'auto_applied': applied['auto_apply'],
            'resolved_attempted': attempted['resolved'],
            'resolved_applied': applied['resolved'],
            'new_verses': sorted(added, key=order.__getitem__),
            'conflicts': conflicts,
        }

    for w, (texts, added) in changes.items():
        lxx_text.write_texts(w, texts, repo_root)
        lxx_text.add_pairs(w, added, repo_root)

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
            f"{after.rsplit(':', 1)[0]}:{label}" if ':' in after else label
            for after, label, _ in scan_record(repo_root, w).get('restored', [])
        }
        # Whole verses may be added only with `lxx_text.py insert`.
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
