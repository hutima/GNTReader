"""Dynamic workflow to tag LXX (Swete) syntax using parallel Flash agents.

Args:
  works: list[str]      — Swete work codes to tag (e.g. ["005", "006"])
  concurrency: int      — max concurrent Flash batches per wave (default 8)
  batch_words: int      — target Greek words per batch (default 2200)
  max_tokens: int       — workflow token budget cap (default 2_100_000, ~30% of Wave 1's 6.97M)
  max_batches: int|None — max batches to run in one invocation (default 16)
  model: str            — agent model tier ("flash" or "flash_lite", default "flash")
  repo_root: str        — path to GNTReader repo
"""
import json
import os
import re
from pathlib import Path

REPO_ROOT = Path(args.get("repo_root", "/Users/hutima/.gemini/antigravity/scratch/GNTReader"))
WORKS = list(args["works"])
CONCURRENCY = int(args.get("concurrency", 8))
BATCH_WORDS = int(args.get("batch_words", 2200))
MAX_TOKENS = int(args.get("max_tokens", 2_100_000))
MAX_BATCHES = args.get("max_batches", 16)
MODEL = str(args.get("model", "flash"))
MAX_PARA_WORDS = int(BATCH_WORDS * 1.25)

EXTRACTED_DIR = REPO_ROOT / ".generate-cache" / "lxx-syntax" / "extracted"
CHUNKS_DIR = REPO_ROOT / ".generate-cache" / "lxx-syntax" / "chunks"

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
                    "ocr": {
                        "type": "array",
                        "items": {
                            "type": "object",
                            "properties": {
                                "w": {"type": "integer"},
                                "surface": {"type": "string"},
                                "suggest": {"type": "string"},
                                "note": {"type": "string"},
                            },
                            "required": ["w", "surface", "suggest"],
                        },
                    },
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

OCR FLAGS (optional): the Swete text was OCR'd. If a word looks like a likely OCR corruption (impossible Greek form, wrong/missing accent or breathing making a non-word, Latin look-alike letters, split/merged words, lemma/parsing contradicting the surface), add to that sentence `"ocr": [{"w": <1-based word index>, "surface": "<as given>", "suggest": "<corrected form>", "note": "<brief reason>"}]`. Flag only confident cases; never change word count or tags because of it. Omit `ocr` when none.

EXAMPLES
Example 1 (copula + prepositional predicate + conjunction):
S1 (12 words):
1:Ἐν|ἐν|prep 2:ἀρχῇ|ἀρχή|noun|DSF 3:ἦν|εἰμί|verb|IAI3S 4:ὁ|ὁ|article|NSM 5:λόγος|λόγος|noun|NSM 6:καὶ|καί|conj 7:ὁ|ὁ|article|NSM 8:λόγος|λόγος|noun|NSM 9:ἦν|εἰμί|verb|IAI3S 10:πρὸς|πρός|prep 11:τὸν|ὁ|article|ASM 12:θεόν|θεός|noun|ASM
-> {"id": 1, "tags": "1p 1p 1vc 1s 1s - 2s 2s 2vc 2p 2p 2p"}

Example 2 (transitive + compound object + conjunction):
S2 (8 words):
1:ἐποίησεν|ποιέω|verb|AAI3S 2:ὁ|ὁ|article|NSM 3:θεὸς|θεός|noun|NSM 4:τὸν|ὁ|article|ASM 5:οὐρανὸν|οὐρανός|noun|ASM 6:καὶ|καί|conj 7:τὴν|ὁ|article|ASF 8:γῆν|γῆ|noun|ASF
-> {"id": 2, "tags": "1v 1s 1s 1o 1o 1o 1o 1o"}

Example 3 (double accusative + indirect object):
S3 (7 words):
1:καὶ|καί|conj 2:ἐκάλεσεν|καλέω|verb|AAI3S 3:ὁ|ὁ|article|NSM 4:θεὸς|θεός|noun|NSM 5:τὸ|ὁ|article|ASN 6:φῶς|φῶς|noun|ASN 7:ἡμέραν|ἡμέρα|noun|ASF
-> {"id": 3, "tags": "- 1v 1s 1s 1o 1o 1o2"}

Example 4 (relative clause embedded + negation + PP adverbial):
S4 (9 words):
1:οὗτος|οὗτος|pron|NSM 2:ὃν|ὅς|pron|ASM 3:ἀπέστειλεν|ἀποστέλλω|verb|AAI3S 4:οὐκ|οὐ|adv 5:ἦλθεν|ἔρχομαι|verb|AAI3S 6:εἰς|εἰς|prep 7:τὴν|ὁ|article|ASF 8:πόλιν|πόλις|noun|ASF 9:αὐτοῦ|αὐτός|pron|GSM
-> {"id": 4, "tags": "1s 2o 2v 1adv 1v 1adv 1adv 1adv 1adv"}

Example 5 (dative indirect object + infinitive complement):
S5 (8 words):
1:καὶ|καί|conj 2:εἶπεν|λέγω|verb|AAI3S 3:αὐτῷ|αὐτός|pron|DSM 4:Πορεύθητι|πορεύομαι|verb|API2S 5:τοῦ|ὁ|article|GSN 6:κηρύξαι|κηρύσσω|verb|AAN 7:τὸν|ὁ|article|ASM 8:λόγον|λόγος|noun|ASM
-> {"id": 5, "tags": "- 1v 1io 2v 3adv 3v 3o 3o"}

Double-check: EVERY sentence id listed in INPUT must appear in `sentences` with the EXACT word count N.
"""


def fmt_word(idx: int, w: dict) -> str:
    parts = [w["surface"]]
    if w.get("lemma"):
        parts.append(w["lemma"])
    if w.get("pos"):
        parts.append(w["pos"])
    if w.get("parsing"):
        # Trim very long alternative parses to keep prompt compact
        p = w["parsing"].split(" or ")[0].strip()
        if p:
            parts.append(p)
    return f"{idx}:{'|'.join(parts)}"


def build_prompt(paragraphs: list[dict], heading: str, retry_note: str = "") -> str:
    lines = [INSTRUCTIONS]
    if retry_note:
        lines.append(f"\nRETRY NOTE: {retry_note}\n")
    lines.append(f"=== INPUT: {heading} ===")
    for p in paragraphs:
        lines.append(f"\n[P{p['id']} ch.{p['chapterLabel']}]")
        for s in p["sentences"]:
            ws = " ".join(fmt_word(i + 1, w) for i, w in enumerate(s["words"]))
            lines.append(f"S{s['id']} ({len(s['words'])} words): {ws}")
    lines.append("\nNow call `finish` with the JSON object containing exact tags for every S{id} above.")
    return "\n".join(lines)


def pack_batches(work_data: dict) -> list[dict]:
    """Pack consecutive paragraphs into batches of ~BATCH_WORDS Greek words."""
    work = work_data["work"]
    name = work_data["name"]
    batches = []
    cur_paras = []
    cur_words = 0

    def flush():
        nonlocal cur_paras, cur_words
        if not cur_paras:
            return
        idx = len(batches)
        batches.append({
            "work": work,
            "name": name,
            "batchId": f"{work}_b{idx:04d}",
            "paragraphs": cur_paras,
            "wordCount": cur_words,
        })
        cur_paras = []
        cur_words = 0

    for p in work_data["paragraphs"]:
        pw = sum(len(s["words"]) for s in p["sentences"])
        if pw == 0:
            continue
        if pw > MAX_PARA_WORDS:
            flush()
            # Split oversized paragraph strictly at sentence boundaries
            sub_sents = []
            sub_w = 0
            for s in p["sentences"]:
                sw = len(s["words"])
                if sub_sents and sub_w + sw > BATCH_WORDS:
                    batches.append({
                        "work": work,
                        "name": name,
                        "batchId": f"{work}_b{len(batches):04d}",
                        "paragraphs": [{
                            "id": p["id"],
                            "chapter": p["chapter"],
                            "chapterLabel": p["chapterLabel"],
                            "sentences": sub_sents,
                        }],
                        "wordCount": sub_w,
                    })
                    sub_sents = []
                    sub_w = 0
                sub_sents.append(s)
                sub_w += sw
            if sub_sents:
                batches.append({
                    "work": work,
                    "name": name,
                    "batchId": f"{work}_b{len(batches):04d}",
                    "paragraphs": [{
                        "id": p["id"],
                        "chapter": p["chapter"],
                        "chapterLabel": p["chapterLabel"],
                        "sentences": sub_sents,
                    }],
                    "wordCount": sub_w,
                })
            continue

        if cur_paras and cur_words + pw > BATCH_WORDS:
            flush()
        cur_paras.append(p)
        cur_words += pw

    flush()
    return batches


def validate_sentences(expected_sents: dict[int, dict], returned: list[dict]) -> tuple[dict[int, str], list[tuple[int, str]], dict[int, list[dict]]]:
    """Return (valid_map, errors_list, ocr_map)."""
    by_id = {}
    ocr_map: dict[int, list[dict]] = {}
    for item in returned:
        if not isinstance(item, dict) or not isinstance(item.get("id"), int):
            continue
        sid = item["id"]
        if isinstance(item.get("tags"), str):
            by_id[sid] = item["tags"].strip()
        raw_ocr = item.get("ocr")
        sent = expected_sents.get(sid)
        if sent is not None and isinstance(raw_ocr, list):
            n = len(sent["words"])
            cleaned = []
            for entry in raw_ocr:
                if not isinstance(entry, dict):
                    continue
                w = entry.get("w")
                surface = entry.get("surface")
                suggest = entry.get("suggest")
                if (
                    isinstance(w, int)
                    and not isinstance(w, bool)
                    and 1 <= w <= n
                    and isinstance(surface, str)
                    and isinstance(suggest, str)
                ):
                    surf_s = surface.strip()
                    sugg_s = suggest.strip()
                    if surf_s and sugg_s and surf_s != sugg_s:
                        rec = {"w": w, "surface": surf_s, "suggest": sugg_s}
                        note = entry.get("note")
                        if isinstance(note, str) and note.strip():
                            rec["note"] = note.strip()
                        cleaned.append(rec)
            if cleaned:
                ocr_map[sid] = cleaned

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
    return valid, errors, ocr_map


def fallback_tag_sentence(sent: dict) -> str:
    """Simple morphology-based fallback used ONLY if Flash fails 3 attempts."""
    out = []
    clause = 1
    seen_verb = False
    for w in sent["words"]:
        pos = (w.get("pos") or "").lower()
        parsing = (w.get("parsing") or "").upper()
        lemma = (w.get("lemma") or "").lower()
        if pos == "conj" and lemma in {"καί", "δέ", "γάρ", "ἀλλά", "οὖν", "ὅτι", "ἵνα", "ἐάν", "εἰ"}:
            out.append("-")
            if seen_verb:
                clause += 1
                seen_verb = False
        elif pos in {"verb", "infinitive", "participle"}:
            role = "vc" if lemma in {"εἰμί", "ὑπάρχω"} else "v"
            out.append(f"{clause}{role}")
            seen_verb = True
        elif pos in {"preposition", "adverb", "particle", "interjection"}:
            out.append(f"{clause}adv")
        elif "N" in parsing[:3] or pos == "article" and parsing.startswith("N"):
            out.append(f"{clause}s")
        elif "D" in parsing[:3]:
            out.append(f"{clause}io")
        elif "A" in parsing[:3]:
            out.append(f"{clause}o")
        else:
            out.append(f"{clause}adv")
    return " ".join(out)


async def run_batch(batch: dict) -> dict:
    work = batch["work"]
    batch_id = batch["batchId"]
    out_path = CHUNKS_DIR / work / f"{batch_id}.json"
    out_path.parent.mkdir(parents=True, exist_ok=True)

    expected_sents = {}
    for p in batch["paragraphs"]:
        for s in p["sentences"]:
            expected_sents[s["id"]] = s

    resolved = {}
    ocr_by_sid: dict[int, list[dict]] = {}
    fallbacks = set()
    retries = 0

    def merge_ocr(new_map: dict[int, list[dict]]) -> None:
        for sid, items in new_map.items():
            existing = ocr_by_sid.setdefault(sid, [])
            seen = {(e["w"], e["surface"], e["suggest"]) for e in existing}
            for e in items:
                key = (e["w"], e["surface"], e["suggest"])
                if key not in seen:
                    existing.append(e)
                    seen.add(key)

    try:
        prompt = build_prompt(batch["paragraphs"], f"{batch['name']} ({work}) {batch_id}")
        res = await agent(prompt, schema=SCHEMA, role=f"Tag {batch_id}", model=MODEL)
        valid, errs, ocr_map = validate_sentences(expected_sents, res.get("sentences", []))
        resolved.update(valid)
        merge_ocr(ocr_map)

        # Up to 2 targeted retries for only the failing sentences
        attempt = 0
        while errs and attempt < 2:
            attempt += 1
            retries += 1
            err_ids = {sid for sid, _ in errs}
            retry_paras = []
            for p in batch["paragraphs"]:
                sub = [s for s in p["sentences"] if s["id"] in err_ids]
                if sub:
                    retry_paras.append({
                        "id": p["id"],
                        "chapter": p["chapter"],
                        "chapterLabel": p["chapterLabel"],
                        "sentences": sub,
                    })
            note = "Previous attempt had errors on these sentences ONLY — fix them and match EXACT word counts: " + "; ".join(msg for _, msg in errs[:12])
            r_prompt = build_prompt(retry_paras, f"{batch['name']} ({work}) {batch_id} retry {attempt}", retry_note=note)
            r_res = await agent(r_prompt, schema=SCHEMA, role=f"Retry{attempt} {batch_id}", model=MODEL)
            subset = {sid: expected_sents[sid] for sid in err_ids}
            valid2, errs, ocr_map2 = validate_sentences(subset, r_res.get("sentences", []))
            resolved.update(valid2)
            merge_ocr(ocr_map2)
    except BudgetExceeded:
        raise
    except Exception as exc:
        log(f"ERROR in {batch_id}: {exc}")
        return {"batchId": batch_id, "work": work, "ok": False, "error": str(exc), "fallbacks": 0, "retries": retries, "ocr_flags": 0}

    # Apply deterministic fallback only for sentences that failed all attempts
    for sid, sent in expected_sents.items():
        if sid not in resolved:
            resolved[sid] = fallback_tag_sentence(sent)
            fallbacks.add(sid)

    ocr_count = sum(len(v) for v in ocr_by_sid.values())
    payload = {
        "work": work,
        "batchId": batch_id,
        "sentences": [
            {
                "id": sid,
                "tags": resolved[sid],
                **({"fallback": True} if sid in fallbacks else {}),
                **({"ocr": ocr_by_sid[sid]} if ocr_by_sid.get(sid) else {}),
            }
            for sid in sorted(expected_sents.keys())
        ],
    }
    tmp = out_path.with_suffix(".json.tmp")
    tmp.write_text(json.dumps(payload, ensure_ascii=False), encoding="utf-8")
    os.replace(tmp, out_path)

    return {
        "batchId": batch_id,
        "work": work,
        "ok": True,
        "sents": len(expected_sents),
        "words": batch["wordCount"],
        "fallbacks": len(fallbacks),
        "retries": retries,
        "ocr_flags": ocr_count,
    }


phase("Plan batches")
all_batches = []
skipped = 0
for w in WORKS:
    ext_file = EXTRACTED_DIR / f"{w}.json"
    if not ext_file.exists():
        raise FileNotFoundError(f"Missing extracted file: {ext_file}")
    wd = json.loads(ext_file.read_text(encoding="utf-8"))
    for b in pack_batches(wd):
        if (CHUNKS_DIR / w / f"{b['batchId']}.json").exists():
            skipped += 1
        else:
            all_batches.append(b)

if MAX_BATCHES is not None:
    all_batches = all_batches[:int(MAX_BATCHES)]

total_words = sum(b["wordCount"] for b in all_batches)
log(f"Works={WORKS} | pending={len(all_batches)} batches ({total_words} words) | skipped(cached)={skipped}")

total_ok = 0
total_err = 0
total_fb = 0
total_retries = 0
total_ocr = 0
failed_batches = []
budget_stopped = False

async def run_waves(scope):
    global total_ok, total_err, total_fb, total_retries, total_ocr
    for i in range(0, len(all_batches), CONCURRENCY):
        wave = all_batches[i : i + CONCURRENCY]
        wave_num = (i // CONCURRENCY) + 1
        total_waves = (len(all_batches) + CONCURRENCY - 1) // CONCURRENCY
        phase(f"Wave {wave_num}/{total_waves} ({len(wave)} batches)")
        results = await parallel(wave, run_batch)
        w_ok = sum(1 for r in results if r["ok"])
        w_err = sum(1 for r in results if not r["ok"])
        w_fb = sum(r["fallbacks"] for r in results)
        w_ret = sum(r["retries"] for r in results)
        w_ocr = sum(r.get("ocr_flags", 0) for r in results)
        total_ok += w_ok
        total_err += w_err
        total_fb += w_fb
        total_retries += w_ret
        total_ocr += w_ocr
        failed_batches.extend(r["batchId"] for r in results if not r["ok"])
        tu = tokens_used(scope)
        log(f"Wave {wave_num}/{total_waves} done: ok={w_ok}, err={w_err}, fb={w_fb}, retries={w_ret}, ocr={w_ocr} | total_tokens={tu['total_tokens']}/{MAX_TOKENS}")

try:
    await with_budget(run_waves, max_tokens=MAX_TOKENS)
except BudgetExceeded as exc:
    budget_stopped = True
    log(f"Stopped at token budget ({MAX_TOKENS}): {exc}")

print(json.dumps({
    "works": WORKS,
    "model": MODEL,
    "ok_batches": total_ok,
    "failed_batches": failed_batches,
    "skipped_batches": skipped,
    "fallbacks": total_fb,
    "retries": total_retries,
    "ocr_flags": total_ocr,
    "budget_stopped": budget_stopped,
    "max_tokens": MAX_TOKENS,
    "tokens_used": tokens_used(),
}, indent=2))
