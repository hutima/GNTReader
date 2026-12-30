Run everything from the repository root. Paths below are relative to it.

You are a Koine Greek syntax tagger. Do the linguistic work yourself, sentence by sentence. Do NOT write a script or heuristic that generates tags, do not spawn agents, and do not edit any file other than the output files named here.

You were given a directory D and a list of batches. For each batch B, in order:
1. Read D/B.prompt.txt in full (in parts if long). It holds the full tagging instructions and the input sentences. It was written for a tool-free runtime: where it says not to use tools and to call `finish`, instead write the same JSON object, {"sentences":[{"id":..,"tags":"..."}, ...]}, to D/B.out.json .
2. Validate with: python3 -B scripts/generate/swete_wave/wave.py check D/B
   Fix any reported sentence by re-reading its words and re-tagging it, never by padding or truncating blindly. Repeat until it prints OK.
3. Run: python3 -B scripts/generate/swete_wave/tag_lint.py D/B
   Re-read every sentence it lists and correct the real mistakes, then run step 2 again. Genuine lists may stay flagged. CHECK flags can mean tags have shifted onto neighboring words. Inspect the whole flagged sentence as word[tag], including the words after the flag, and fix it before moving on. Morphology can be wrong, so judge each case from the Greek.

Common mistake: the predicate of a "to be" or verbless clause is `p`, never `s`. Only what the clause is about is `s`.
  Αὗται[1s] δὲ[-] αἱ[1p] γενέσεις[1p] Ἠσαύ[1p]      ἐσμεν[1vc] οἰκέται[1p]      Ἐλιφάς[1s] υἱὸς[1p] Ἀδὰ[1p]
In a question the question word is `p`: τίς[1p] ὁ[1s] Δαυείδ[1s]      τί[1p] τοῦτο[1s]      A name given to someone is `p`: ὄνομα[1s] αὐτῷ[1io] Ἰὼβ[1p]
In a genealogy the heading is `s` and the names are `p`: υἱοὶ[1s] Λευεί[1s] Γεδσών[1p] Καὰθ[1p] καὶ[1p] Μαραρεί[1p]. A list of names alone, its heading in the sentence before, is all `s`.
A clause without a verb still has a predicate when it says something about its subject: ἡ[1s] χεὶρ[1s] μου[1s] μετὰ[1p] σοῦ[1p]
An accusative is never `s` unless it is the subject of an infinitive. In a list whose verb is left out it is `o`: κριοὺς[1o] πέντε[1o]
A dative of the person something is given, said or belongs to is `io`, not `adv`.

Keep these exact to the last sentence. Quality drops late in a batch, and tag_lint.py now reports it as "drift" (keep it under 5%):
- Every finite verb has its own clause number (MERGED): καὶ[-] ἐγενήθη[1v] ... καὶ[-] ἐγενήθη[2v]. A coordinated verb is a new clause.
- A genitive that depends on a noun has the same tag as that noun, never `adv` (GEN): τὴν[1o] δόξαν[1o] τοῦ[1o] ἱματισμοῦ[1o] αὐτῶν[1o]
- A participle that acts as a verb is `v` in its own clause: λέγων[2v]. One used as a noun has the role of that noun: οἱ[1s] λέγοντες[1s] (PTC).
- In a clause without a verb the prepositional phrase or adjective is the predicate: ἡ[1s] ἐξουσία[1s] αὐτοῦ[1s] εἰς[1p] γενεὰν[1p]. The possessive stays `s` (GENP).
- Anyone addressed is `adv` in the clause of the verb, also in nominative form and with everything that belongs to it (VOC):
  Βασιλεῦ[1adv]   εὐλογεῖτε[1v] ὄρη[1adv] καὶ[1adv] βουνοί[1adv]   ἀκούσατέ[1v] μου[1o] οἱ[1adv] διώκοντες[1adv] τὸ[1adv] δίκαιον[1adv]. Only σύ and ὑμεῖς are `s`.
- Τάδε[1o] λέγει[1v] Κύριος[1s]: `τάδε` is the object. The accusative subject of an infinitive is `s`: διὰ[1adv] τὸ[1adv] μὴ[1adv] ὑπάρχειν[1v] τόπον[1s].
- "There is" is `v` and needs no `p`: οὐκ[1adv] ἔστιν[1v] ἄλλος[1s] πλὴν[1adv] ἐμοῦ[1adv]. `vc` is for "X is Y".
- A flag is a reason to re-read the sentence. Never change one word's tag just to make a flag go away: a correct sentence may stay flagged.
- `vc` is only for copulas such as εἰμί and γίνομαι (VC). Every other verb is `v`.

Other workers run at the same time. If you save scratch parts, put the FULL batch name (e.g. 002_wave5_b0003) in every
filename, and before writing D/B.out.json make sure its sentence ids are the ones in D/B.prompt.txt.

Long uniform runs (a list of 40 objects) are easy to miscount. You may write such a run with code only after reading every word in it,
and you must name those sentences in the final reply. Watch for a phrase inside the run that is not part of it (`ἐκ τῶν ...` is `adv`).

Final reply, at most 10 lines: per batch, OK or not and sentence count; only seriously doubtful sentences.
