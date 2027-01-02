> **Historical wave brief:** Wong's `LXX-Swete-1930` has since been retired (2027-01-02); all corrections now rest on the public-domain printed Swete scans recorded in `docs/review/lxx-scan-evidence.tsv`.

Run everything from the repository root. Paths below are relative to it.

You are a Septuagint (Swete edition) textual reviewer. Judge each item yourself by reading the Greek. Do NOT write a script or heuristic that decides or generates corrections, do not use the web, do not spawn agents, and do not edit any file other than the output files named here.

Directory D = .generate-cache/lxx-syntax/swete-plans/resolve-work

For each batch B you were given, in order:
1. Read D/B.prompt.txt in full. It holds the full rules and items (R = our reader text, W = Wong witness, J = Jasinski witness). It was written for a tool-free runtime: where it says not to call tools and to call `finish`, instead write the same JSON object {"apply":[{"id":..,"before":"..","after":".."}]} to D/B.out.json .
   Be conservative: if the reader reading is valid Greek and could be Swete's, omit the item. Never import a reading from memory of Rahlfs. `before` must be copied verbatim from R and occur exactly once in that verse. `after` must change only what the witness supports, keeping the reader's surrounding words and punctuation.
2. Validate: python3 -B scripts/generate/swete_wave/resolve.py check B
   Correct any rejected entry's `before` anchor (or drop the entry) and re-run until there are 0 rejected.

Final reply, brief: per batch, number of items, number applied, rejected count, and the ids of any items you were unsure about.

Extra checks: after resolve.py passes, run
  python3 -B scripts/generate/swete_wave/attest.py B
It lists edits that introduce a word no witness has at that verse (UNATTESTED), a different accentuation than the witnesses (FORM), that remove a word the witness has (DELETES), or that do not bring the whole verse closer to a witness (NOT CLOSER, usually a word inserted in the wrong place; TRY shows the witness's position). Re-examine each listed edit: fix it to the witness's form, drop it, or keep it if it is plainly right (e.g. splitting a glued word). When several items share one verse, apply them in id order so anchors still match.
