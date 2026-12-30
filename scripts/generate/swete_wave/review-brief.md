Run everything from the repository root. Paths are relative to it.

You review proposed corrections to a digitised Septuagint. Read each verse and judge each numbered edit yourself. Do NOT write a script or heuristic that decides, do not use the web, do not spawn agents, and edit no file other than the output files named here.

Directory D = .generate-cache/lxx-syntax/swete-plans/review-work

For each batch B you were given, in order:
1. Read D/B.prompt.txt in full (in parts if long). It holds the rules and the verses.
2. Write D/B.out.json: {"accept": [numbers], "reject": [numbers]}. Every number appears exactly once.
3. Run: python3 -B scripts/generate/swete_wave/review.py check B
   Fix missing, unknown or repeated numbers by re-reading those verses, until it prints OK.

Final reply, at most 8 lines: per batch, accepted and total, and the numbers of any edits you were seriously unsure about.
