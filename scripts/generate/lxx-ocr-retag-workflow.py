"""Dynamic workflow to re-tag post-OCR sentences in 013 and 014 using parallel Flash agents.

Args:
  works: list[str]      — Swete work codes (e.g. ["013", "014"])
  mode: str             — "bucketA" or "bucketB_changed"
  concurrency: int      — max concurrent Flash batches (default 2)
  max_tokens: int       — workflow token budget cap (default 130_000)
  model: str            — agent model tier (default "flash")
  repo_root: str        — path to GNTReader repo
"""
import json
import os
import re
from pathlib import Path

REPO_ROOT = Path(args.get("repo_root", "/Users/hutima/.gemini/antigravity/scratch/GNTReader"))
WORKS = list(args["works"])
MODE = str(args.get("mode", "bucketA"))
CONCURRENCY = int(args.get("concurrency", 2))
MAX_TOKENS = int(args.get("max_tokens", 130_000))
MODEL = str(args.get("model", "flash"))

RETAG_DIR = REPO_ROOT / ".generate-cache" / "lxx-syntax" / "ocr-retag"
TAG_RE = re.compile(r"^(-|[1-9][0-9]*(s|v|o|o2|io|p|vc|adv|aux))$")

SCHEMA = {
    "type": "object",
    "properties": {
        "sentences": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "id": {"type": "integer"},
                    "tags": {"type": "string"},
                },
                "required": ["id", "tags"],
            },
        }
    },
    "required": ["sentences"],
}

INSTRUCTIONS = """You are a Koine Greek (Septuagint / LXX) morphosyntactic tagger using MACULA Greek light-syntax conventions.
CRITICAL: Do NOT call any file, search, shell, or web tools. All text and morphology are already provided below. Immediately call `finish` with the JSON result.

TASK
For every sentence `S{id} ({N} words)` below, return an entry `{"id": id, "tags": "..."}` where `tags` has EXACTLY `N` space-separated tokens, one per word in exact surface order (`1..N`).

TAG FORMAT
Each word token MUST match one of:
- `-`  (unroled: coordinating/subordinating clause-linking conjunctions like καί, δέ, γάρ, ἀλλά, οὖν, ὅτι, ἵνα, ἐάν, εἰ, ὡς, μέν, μήτε when introducing/linking a clause; also rare discourse particles outside a clause body)
- `<clauseNum><role>`  where `<clauseNum>` is a 1-based integer local to THAT sentence (`1`, `2`, `3`, ...) and `<role>` is one of the 9 exact MACULA roles:
  - `s`   : Subject (nominative subject of finite verb/copula, or accusative subject of infinitive; includes its article, modifiers, and dependent genitive/prepositional phrases!)
  - `v`   : Verbal predicate (non-copula finite verb, infinitive, or participle heading its own clause)
  - `vc`  : Verbal copula (εἰμί, γίνομαι when linking S and P, ὑπάρχω when equative)
  - `p`   : Predicate complement of a copula/verbless clause (predicate nominative, predicate adjective, or locative/equative PP predicate; includes its article/modifiers/genitives)
  - `o`   : Direct object (usually accusative; also genitive/dative direct objects of verbs that take them, e.g. ἀκούω + gen, προσκυνέω + dat, πείθομαι + dat; includes its article/modifiers/genitives)
  - `o2`  : Second object in double-accusative constructions (e.g. καλέω X Y, ποιέω X Y, διδάσκω X Y)
  - `io`  : Indirect object (dative recipient/addressee, e.g. εἶπεν αὐτῷ, ἔδωκεν τῷ λαῷ; includes its modifiers)
  - `adv` : Adverbial modifier (adverbs, negation οὐ/μή inside a clause, prepositional phrases modifying a verb/clause, temporal/instrumental/dative-of-means/genitive-absolute modifiers, vocatives)
  - `aux` : Auxiliary verb in periphrastic constructions (rare; e.g. ἦν + participle when auxiliary)

CLAUSE SEGMENTATION RULES (Innermost Clause — MACULA style)
1. Clauses MUST stay strictly inside the given sentence `S{id}` — never merge sentences.
2. Each finite verb, copula, verbless predication, relative clause, participial clause, or infinitival complement clause forms its own innermost clause (`1`, `2`, `3`, ...), numbered 1..K in order of first appearance within the sentence.
3. Coordinating/subordinating conjunctions linking clauses (καί, δέ, γάρ, ἀλλά, ὅτι, ἵνα, ὡς, ἐάν, εἰ, μήποτε, διότι, etc.) get `-`. Inside a noun phrase or compound phrase (e.g. "τὸν οὐρανὸν καὶ τὴν γῆν"), καί stays in the SAME role & clause (`1o 1o 1o 1o 1o`)!
4. Keep articles, adjectives, dependent genitives, and prepositional modifiers WITH their head noun's role (e.g. `ὁ θεὸς τοῦ οὐρανοῦ` as subject = `1s 1s 1s 1s`; `πρὸς τὸν λαὸν αὐτοῦ` as adverbial = `1adv 1adv 1adv 1adv`).
5. Target natural concise innermost clauses (like MACULA GNT: typical clause length 2–7 words).
6. For `καὶ εἶπεν ὁ θεός Γενηθήτω φῶς`: `καί` = `-`, `εἶπεν ὁ θεός` = `1v 1s 1s`, `Γενηθήτω φῶς` = `2v 2s`.
7. For `ὁ θεὸς` / proper names without a morph tag, still assign the right clause & role from Greek syntax and context!

Double-check: EVERY sentence id listed in INPUT must appear in `sentences` with the EXACT word count N.
"""


def fmt_word(idx: int, w: dict) -> str:
    parts = [w["surface"]]
    if w.get("lemma"):
        parts.append(w["lemma"])
    if w.get("pos"):
        parts.append(w["pos"])
    if w.get("parsing"):
        p = w["parsing"].split(" or ")[0].strip()
        if p:
            parts.append(p)
    return f"{idx}:{'|'.join(parts)}"


def build_prompt(items: list[dict], heading: str, retry_note: str = "") -> str:
    lines = [INSTRUCTIONS]
    if retry_note:
        lines.append(f"\nRETRY NOTE: {retry_note}\n")
    lines.append(f"=== INPUT: {heading} ===")
    for it in items:
        s = it["sentence"]
        ws = " ".join(fmt_word(i + 1, w) for i, w in enumerate(s["words"]))
        lines.append(f"\n[ch.{it['chapterLabel']}] S{s['id']} ({len(s['words'])} words): {ws}")
    lines.append("\nNow call `finish` with the JSON object containing exact tags for every S{id} above.")
    return "\n".join(lines)


def validate_sentences(expected_sents: dict[int, dict], returned: list[dict]) -> tuple[dict[int, str], list[tuple[int, str]]]:
    by_id = {}
    for item in returned:
        if not isinstance(item, dict) or not isinstance(item.get("id"), int):
            continue
        if isinstance(item.get("tags"), str):
            by_id[item["id"]] = item["tags"].strip()
    valid = {}
    errors = []
    for sid, sent in expected_sents.items():
        n = len(sent["words"])
        raw = by_id.get(sid)
        if raw is None:
            errors.append((sid, f"S{sid} missing (expected {n} tags)"))
            continue
        toks = raw.split()
        if len(toks) != n:
            errors.append((sid, f"S{sid} had {len(toks)} tags, expected {n}"))
            continue
        bad = [t for t in toks if not TAG_RE.match(t)]
        if bad:
            errors.append((sid, f"S{sid} had invalid tag(s): {bad[:5]}"))
            continue
        valid[sid] = " ".join(toks)
    return valid, errors


async def run_batch(batch: dict) -> dict:
    work = batch["work"]
    batch_id = batch["batchId"]
    out_path = RETAG_DIR / f"{batch_id}.json"
    expected_sents = {it["sentence"]["id"]: it["sentence"] for it in batch["items"]}
    resolved = {}
    retries = 0

    try:
        prompt = build_prompt(batch["items"], f"{work} {batch_id}")
        res = await agent(prompt, schema=SCHEMA, role=f"Retag {batch_id}", model=MODEL)
        valid, errs = validate_sentences(expected_sents, res.get("sentences", []))
        resolved.update(valid)

        attempt = 0
        while errs and attempt < 2:
            attempt += 1
            retries += 1
            err_ids = {sid for sid, _ in errs}
            sub_items = [it for it in batch["items"] if it["sentence"]["id"] in err_ids]
            note = "Fix ONLY these sentences and match EXACT word counts: " + "; ".join(msg for _, msg in errs[:12])
            r_prompt = build_prompt(sub_items, f"{work} {batch_id} retry {attempt}", retry_note=note)
            r_res = await agent(r_prompt, schema=SCHEMA, role=f"Retry{attempt} {batch_id}", model=MODEL)
            subset = {sid: expected_sents[sid] for sid in err_ids}
            valid2, errs = validate_sentences(subset, r_res.get("sentences", []))
            resolved.update(valid2)
    except BudgetExceeded:
        raise
    except Exception as exc:
        return {"batchId": batch_id, "work": work, "ok": False, "error": str(exc), "retries": retries}

    if errs:
        return {"batchId": batch_id, "work": work, "ok": False, "error": f"unresolved: {errs[:3]}", "retries": retries}

    payload = {
        "work": work,
        "batchId": batch_id,
        "sentences": [{"id": sid, "tags": resolved[sid]} for sid in sorted(resolved.keys())],
    }
    tmp = out_path.with_suffix(".json.tmp")
    tmp.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")
    os.replace(tmp, out_path)
    return {"batchId": batch_id, "work": work, "ok": True, "sents": len(resolved), "retries": retries}


batches = []
for w in WORKS:
    data = json.loads((RETAG_DIR / f"{w}.json").read_text(encoding="utf-8"))
    if MODE == "bucketA":
        items = data["bucketA"]
    elif MODE == "bucketB_changed":
        items = [
            b for b in data["bucketB"]
            if any("(-)->" not in c for c in b["morphChanges"])
        ]
    else:
        raise ValueError(f"Unknown mode: {MODE}")
    if items:
        bid = f"{w}_{MODE}"
        if not (RETAG_DIR / f"{bid}.json").exists():
            batches.append({"work": w, "batchId": bid, "items": items})

log(f"Retag mode={MODE} | batches={len(batches)}")
ok_batches = 0
failed = []
retries_total = 0
budget_stopped = False

async def run_all(scope):
    global ok_batches, retries_total
    for i in range(0, len(batches), CONCURRENCY):
        wave = batches[i : i + CONCURRENCY]
        results = await parallel(wave, run_batch)
        for r in results:
            if r["ok"]:
                ok_batches += 1
                retries_total += r["retries"]
            else:
                failed.append(r)

try:
    await with_budget(run_all, max_tokens=MAX_TOKENS)
except BudgetExceeded as exc:
    budget_stopped = True
    log(f"Stopped at token budget ({MAX_TOKENS}): {exc}")

print(json.dumps({
    "mode": MODE,
    "ok_batches": ok_batches,
    "failed_batches": failed,
    "retries": retries_total,
    "budget_stopped": budget_stopped,
    "tokens_used": tokens_used(),
}, indent=2))
