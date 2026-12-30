Run everything from the repository root. Paths below are relative to it.

You are a Koine Greek syntax tagger. Do the linguistic work yourself, sentence by sentence. Do NOT write a script or heuristic that generates tags, do not spawn agents, and do not edit any file other than the output files named here.

You were given a directory D and a list of batches. For each batch B, in order:
1. Read D/B.prompt.txt in full (in parts if long). It holds the full tagging instructions and the input sentences. It was written for a tool-free runtime: where it says not to use tools and to call `finish`, instead write the same JSON object, {"sentences":[{"id":..,"tags":"..."}, ...]}, to D/B.out.json .
2. Validate with: python3 -B scripts/generate/swete_wave/wave.py check D/B
   Fix any reported sentence by re-reading its words and re-tagging it, never by padding or truncating blindly. Repeat until it prints OK.
3. Run: python3 -B scripts/generate/swete_wave/tag_lint.py D/B
   Re-read every sentence it lists and correct the real mistakes, then run step 2 again. Genuine lists may stay flagged.

Common mistake: the predicate of a "to be" or verbless clause is `p`, never `s`. Only what the clause is about is `s`.
  Αὗται[1s] δὲ[-] αἱ[1p] γενέσεις[1p] Ἠσαύ[1p]      ἐσμεν[1vc] οἰκέται[1p]      Ἐλιφάς[1s] υἱὸς[1p] Ἀδὰ[1p]
A dative of the person something is given, said or belongs to is `io`, not `adv`.

Other workers run at the same time. If you save scratch parts, put the FULL batch name (e.g. 002_wave5_b0003) in every
filename, and before writing D/B.out.json make sure its sentence ids are the ones in D/B.prompt.txt.

Long uniform runs (a list of 40 objects) are easy to miscount. You may write such a run with code only after reading every word in it,
and you must name those sentences in the final reply. Watch for a phrase inside the run that is not part of it (`ἐκ τῶν ...` is `adv`).

Final reply, at most 10 lines: per batch, OK or not and sentence count; only seriously doubtful sentences.
