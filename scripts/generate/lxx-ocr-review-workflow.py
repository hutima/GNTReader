"""Dynamic workflow to review triaged LXX OCR flags using parallel Flash agents.

Args:
  works: list[str]      — Swete work codes to review (e.g. ["014", "013"])
  concurrency: int      — max concurrent Flash batches (default 2)
  batch_size: int       — flags per batch (default 100)
  max_batches: int|None — max batches to run (default None = all)
  max_tokens: int       — workflow token budget cap (default 320_000)
  model: str            — agent model tier (default "flash")
  repo_root: str        — path to GNTReader repo
"""
import json
import os
import unicodedata
from pathlib import Path

REPO_ROOT = Path(args.get("repo_root", "/Users/hutima/.gemini/antigravity/scratch/GNTReader"))
WORKS = list(args["works"])
CONCURRENCY = int(args.get("concurrency", 2))
BATCH_SIZE = int(args.get("batch_size", 100))
MAX_BATCHES = args.get("max_batches", None)
MAX_TOKENS = int(args.get("max_tokens", 320_000))
MODEL = str(args.get("model", "flash"))

TRIAGE_DIR = REPO_ROOT / ".generate-cache" / "lxx-syntax" / "ocr-triage"
OUT_DIR = REPO_ROOT / ".generate-cache" / "lxx-syntax" / "ocr-review"

SCHEMA = {
    "type": "object",
    "properties": {
        "decisions": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "id": {"type": "string"},
                    "v": {"type": "string", "enum": ["fix", "keep", "uncertain"]},
                    "source": {"type": "string"},
                    "printed": {"type": "string"},
                    "note": {"type": "string"},
                },
                "required": ["id", "v"],
            },
        }
    },
    "required": ["decisions"],
}

INSTRUCTIONS = """You are an expert Septuagint (Swete Cambridge edition, First1KGreek TEI) textual critic and Greek OCR reviewer.
CRITICAL: Do NOT call any file, search, shell, or web tools. All context is provided below. Immediately call `finish` with the JSON result.

TASK
Review every OCR flag `{id}` listed below and classify it into one of three verdicts:
- `"fix"`: Genuine OCR / transcription corruption of the printed Swete edition.
  Examples that MUST be `"fix"`:
  1. Latin letters, digits, or stray symbols inside Greek (`δεῖ 2:ρο` -> `δεῦρο`).
  2. Medial final sigma `ς` inside a word (`Μωυςῆς` -> `Μωυσῆς`, `τροςώπου` -> `προσώπου`).
  3. Broken/hyphenated line-break splits (`δω- ρεὰν` -> `δωρεάν`, `αὐ- τοῦ` -> `αὐτοῦ`, `ἐπι- στράφητε` -> `ἐπιστράφητε`) or merged words missing a space (`ὁυίὸς` -> `ὁ υἱὸς`, `Ἠλειοὺπρὸς` -> `Ἠλειοὺ πρὸς`) or clear OCR dittography (`ἐν ἐν` -> `ἐν`, `δακτύλων δακτύλων` -> `δακτύλων`).
  4. Letter misreadings producing impossible Greek or clear non-words (`ἀδελθὸν` -> `ἀδελφὸν`, `λέηει` -> `λέγει`, `ἄνυρωπος` -> `ἄνθρωπος`, `τῦρ` -> `πῦρ`, `ἑρέα` -> `ἱερέα`, `ὲπάφη` -> `ἐτάφη`, `Δαλωμὼν` -> `Σαλωμὼν`, `βασιλεπυ` -> `βασιλεῦ`).
  5. Clear OCR diacritic errors producing impossible Greek forms or wrong words in context (e.g. `ἦς` for relative `ἧς` after `ἐφ’`, `ὠς` for `ὡς`, `ὄς` for `ὃς`, `αὒτη` -> `αὕτη`, `ἔξήμαρτεν` double accent -> `ἐξήμαρτεν`, missing accent on regular words like `πονηρον` -> `πονηρὸν` or `ἀλλον` -> `ἄλλον`, `ελάλησεν` missing breathing -> `ἐλάλησεν`).
- `"keep"`: Legitimate Swete/Vaticanus reading, valid Koine/LXX morphology, or harmless Swete typography.
  Do NOT "correct" Swete to Rahlfs! Keep:
  1. Legitimate Swete/Koine forms (`Δαυείδ`, `Ἰσραήλ`, `Σαλωμών`, `ἐλήμφθη`, `λήμψομαι`, `εἶπαν`, `ἦλθαν`, unaugmented `ἴδεν`, movable `-ν`, Attic/Koine variant spellings).
  2. Proper-name spellings unless clearly mechanically garbled (like `Δαλωμὼν` or `βαβυῶνοςαβυλῶνος`). Do NOT normalize transliterated Hebrew names (like `Ἠλειού`, `Ἐλεισαῖε`, `Σαθώκ`) just because Rahlfs differs.
  3. Legitimate enclitic/proclitic accenting or Swete breathing/punctuation conventions where the word itself is valid Greek.
  4. Textual variants between Swete (Codex Vaticanus B) and Rahlfs where Swete's word is valid Greek in context.
- `"uncertain"`: Ambiguous case where the word is valid or nearly valid Greek, or could be either a real Swete variant or an OCR error needing manual check against printed Swete.

RULES FOR `"fix"` ENTRIES
When `v == "fix"`, you MUST provide:
- `"source"`: Exact substring copied VERBATIM from `sweteCtx` (do NOT drop brackets `[` `]`, punctuation, hyphens `- `, or change characters). If fixing a split/merged pair or dittography, include both parts (e.g. `"δω- ρεὰν"` -> `"δωρεάν"`, `"ἐν ἐν"` -> `"ἐν"`). If the target word appears multiple times in `sweteCtx`, include 1 adjacent word so `"source"` is unambiguous.
- `"printed"`: Exact replacement string, preserving any editorial brackets `[` `]` or trailing punctuation included in `"source"`.
Omit `"note"` when `v == "fix"` or `v == "keep"` to save tokens.
When `v == "uncertain"`, include a brief `"note"`.

Double-check: EVERY `{id}` in INPUT must appear in `decisions`.
"""


def fold_for_match(s: str) -> str:
    return unicodedata.normalize("NFC", s)


def rahlfs_window(item: dict) -> str:
    r = item.get("rahlfsContext", "")
    if not r:
        return ""
    rw = r.split()
    if len(rw) <= 14:
        return r
    chunks = item.get("verseDisplay", "").split()
    n_swete = max(1, len(chunks))
    approx = int(round((item["chunkIdx"] / n_swete) * len(rw)))
    lo = max(0, approx - 6)
    hi = min(len(rw), approx + 7)
    return " ".join(rw[lo:hi])


def build_prompt(items: list[dict], batch_id: str, retry_note: str = "") -> str:
    lines = [INSTRUCTIONS]
    if retry_note:
        lines.append(f"\nRETRY NOTE: {retry_note}\n")
    lines.append(f"=== INPUT: {batch_id} ({len(items)} flags) ===")
    for it in items:
        rw = rahlfs_window(it)
        r_part = f" | rahlfs: {rw}" if rw else ""
        lines.append(
            f"{it['flagId']} | {it['verseKey']} | {it['category']} | "
            f"{it['surface']} -> {it['suggest']} ({it['note']}) | "
            f"morph: {it['morph']} | sweteCtx: {it['sweteContext']}{r_part}"
        )
    lines.append("\nNow call `finish` with exact decisions for every flag ID above.")
    return "\n".join(lines)


def validate_decisions(expected_ids: set[str], returned: list[dict]) -> tuple[dict[str, dict], list[str]]:
    by_id = {}
    for d in returned:
        if not isinstance(d, dict):
            continue
        fid = d.get("id")
        v = d.get("v")
        if not isinstance(fid, str) or fid not in expected_ids:
            continue
        if v not in ("fix", "keep", "uncertain"):
            continue
        if v == "fix":
            src = (d.get("source") or "").strip()
            prt = (d.get("printed") or "").strip()
            if not src or not prt or src == prt:
                continue
            rec = {"id": fid, "v": "fix", "source": src, "printed": prt}
            if isinstance(d.get("note"), str) and d["note"].strip():
                rec["note"] = d["note"].strip()
            by_id[fid] = rec
        elif v == "uncertain":
            rec = {"id": fid, "v": "uncertain"}
            if isinstance(d.get("note"), str) and d["note"].strip():
                rec["note"] = d["note"].strip()
            by_id[fid] = rec
        else:
            by_id[fid] = {"id": fid, "v": "keep"}

    missing = sorted(expected_ids - set(by_id.keys()))
    return by_id, missing


async def run_batch(batch: dict) -> dict:
    work = batch["work"]
    batch_id = batch["batchId"]
    out_path = OUT_DIR / work / f"{batch_id}.json"
    out_path.parent.mkdir(parents=True, exist_ok=True)

    items_by_id = {it["flagId"]: it for it in batch["items"]}
    expected_ids = set(items_by_id.keys())
    resolved = {}
    retries = 0

    try:
        prompt = build_prompt(batch["items"], batch_id)
        res = await agent(prompt, schema=SCHEMA, role=f"OCR {batch_id}", model=MODEL)
        valid, missing = validate_decisions(expected_ids, res.get("decisions", []))
        resolved.update(valid)

        if missing:
            retries += 1
            sub_items = [items_by_id[fid] for fid in missing]
            r_prompt = build_prompt(
                sub_items,
                f"{batch_id} retry",
                retry_note=f"Return decisions ONLY for these {len(missing)} missing/invalid IDs.",
            )
            r_res = await agent(r_prompt, schema=SCHEMA, role=f"OCR-Retry {batch_id}", model=MODEL)
            valid2, missing = validate_decisions(set(missing), r_res.get("decisions", []))
            resolved.update(valid2)
    except BudgetExceeded:
        raise
    except Exception as exc:
        log(f"ERROR in {batch_id}: {exc}")
        return {"batchId": batch_id, "work": work, "ok": False, "error": str(exc), "retries": retries}

    for fid in missing:
        resolved[fid] = {"id": fid, "v": "uncertain", "note": "unresolved in review"}

    payload = {
        "work": work,
        "batchId": batch_id,
        "decisions": [resolved[it["flagId"]] for it in batch["items"]],
    }
    tmp = out_path.with_suffix(".json.tmp")
    tmp.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")
    os.replace(tmp, out_path)

    counts = {"fix": 0, "keep": 0, "uncertain": 0}
    for d in payload["decisions"]:
        counts[d["v"]] += 1

    return {
        "batchId": batch_id,
        "work": work,
        "ok": True,
        "total": len(batch["items"]),
        "retries": retries,
        **counts,
    }


phase("Plan OCR review batches")
all_batches = []
skipped = 0
for w in WORKS:
    triage_path = TRIAGE_DIR / f"{w}.json"
    if not triage_path.exists():
        raise FileNotFoundError(f"Missing triage file: {triage_path}")
    items = json.loads(triage_path.read_text(encoding="utf-8"))
    for idx, start in enumerate(range(0, len(items), BATCH_SIZE)):
        bid = f"{w}_ocr_b{idx:04d}"
        if (OUT_DIR / w / f"{bid}.json").exists():
            skipped += 1
        else:
            all_batches.append({"work": w, "batchId": bid, "items": items[start : start + BATCH_SIZE]})

if MAX_BATCHES is not None:
    all_batches = all_batches[: int(MAX_BATCHES)]

log(f"OCR review works={WORKS} | pending={len(all_batches)} batches | skipped(cached)={skipped}")

tot_fix = 0
tot_keep = 0
tot_unc = 0
tot_ok = 0
tot_ret = 0
failed = []
budget_stopped = False

async def run_waves(scope):
    global tot_fix, tot_keep, tot_unc, tot_ok, tot_ret
    for i in range(0, len(all_batches), CONCURRENCY):
        wave = all_batches[i : i + CONCURRENCY]
        wave_num = (i // CONCURRENCY) + 1
        total_waves = (len(all_batches) + CONCURRENCY - 1) // CONCURRENCY
        phase(f"OCR Wave {wave_num}/{total_waves} ({len(wave)} batches)")
        results = await parallel(wave, run_batch)
        for r in results:
            if r["ok"]:
                tot_ok += 1
                tot_fix += r["fix"]
                tot_keep += r["keep"]
                tot_unc += r["uncertain"]
                tot_ret += r["retries"]
            else:
                failed.append(r["batchId"])
        tu = tokens_used(scope)
        log(f"OCR Wave {wave_num}/{total_waves}: fix={tot_fix}, keep={tot_keep}, unc={tot_unc} | tokens={tu['total_tokens']}/{MAX_TOKENS}")

try:
    await with_budget(run_waves, max_tokens=MAX_TOKENS)
except BudgetExceeded as exc:
    budget_stopped = True
    log(f"Stopped at token budget ({MAX_TOKENS}): {exc}")

print(json.dumps({
    "works": WORKS,
    "ok_batches": tot_ok,
    "failed_batches": failed,
    "skipped_batches": skipped,
    "fix": tot_fix,
    "keep": tot_keep,
    "uncertain": tot_unc,
    "retries": tot_ret,
    "budget_stopped": budget_stopped,
    "max_tokens": MAX_TOKENS,
    "tokens_used": tokens_used(),
}, indent=2))
