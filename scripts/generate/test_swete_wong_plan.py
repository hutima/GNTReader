"""Unit and local integration tests for scripts/generate/swete_wong_plan.py."""
from __future__ import annotations

import json
import os
from pathlib import Path
import sys
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parent))

import swete_repairs
import swete_wong_plan as planner


def replay_plan(export: dict, plan: dict) -> dict[str, str]:
    result = dict(export["base"])
    for verse, edits in plan["auto_apply"].items():
        for before, after in edits:
            hits = swete_repairs.positions(result[verse], before)
            if len(hits) != 1:
                raise AssertionError(f"Non-unique preimage in {verse}: {before!r} (hits={len(hits)})")
            result[verse] = result[verse].replace(before, after, 1)
    return result


class WongPlanUnitTests(unittest.TestCase):
    def test_wong_only_single_and_multi_word_with_sequential_validation(self):
        # Single-word damaged, split, and merged words auto-apply cleanly with unique
        # sequential anchors; multi-word omissions and clean lexical substitutions
        # route to unresolved.
        export = {
            "work": "901",
            "base": {
                "1:1": "Καὶ εἶπεν πρόσαωπον πρὸς τὸυ ἄνδρα καὶ τὸυ παῖδα.",
                "1:2": "καὶ ὄστρα- κον ἔλαβεν καὶ τῶνπατέρων αὐτοῦ.",
                "1:3": "εἶπεν δὲ Κύριος καλὸς λόγος.",
                "1:4": "καὶ ἐπορεύθη πρὸς οἶκον.",
            },
            "duplicates": {},
            "protectedVerses": [],
        }
        wong = {
            "Test.1:1": "Καὶ εἶπεν πρόσωπον πρὸς τὸν ἄνδρα καὶ τὸν παῖδα.",
            "Test.1:2": "καὶ ὄστρακον ἔλαβεν καὶ τῶν πατέρων αὐτοῦ.",
            "Test.1:3": "εἶπεν δὲ Κύριος ἀγαθὸς λόγος.",
            "Test.1:4": "καὶ ἐπορεύθη πρὸς οἶκον μέγαν καὶ ἅγιον.",
        }
        plan = planner.plan_work(export, wong, jasinski_witness=None, jasinski_safe=False)
        replayed = replay_plan(export, plan)

        # 1:1 has two identical damaged tokens 'τὸυ' -> sequential pairs must disambiguate both
        self.assertEqual(
            replayed["1:1"],
            "Καὶ εἶπεν πρόσωπον πρὸς τὸν ἄνδρα καὶ τὸν παῖδα.",
        )
        self.assertEqual(len(plan["auto_apply"]["1:1"]), 3)
        self.assertEqual(replayed["1:2"], "καὶ ὄστρακον ἔλαβεν καὶ τῶν πατέρων αὐτοῦ.")

        # 1:3 clean-Greek lexical substitution and 1:4 multi-word passage stay unresolved
        unres = {(u["verse"], u["kind"]): u for u in plan["unresolved"]}
        self.assertIn(("1:3", "substitution"), unres)
        self.assertEqual(unres[("1:3", "substitution")]["wong"], "ἀγαθὸς")
        self.assertIn(("1:4", "missing_passage"), unres)
        self.assertEqual(unres[("1:4", "missing_passage")]["reason"], "multi_word_passage")
        self.assertNotIn("1:3", plan["auto_apply"])
        self.assertNotIn("1:4", plan["auto_apply"])

    def test_editorial_filtering(self):
        # Capitalization (including ALL-CAPS opening), punctuation, apostrophe/elision style,
        # spacing-breathing typography, and Wong acute/grave style must be filtered.
        export = {
            "work": "902",
            "base": {
                "1:1": "Λῆμμα λόγου· ἀπʼ ἀρχῆς, ῾ Υπολαβὼν δὲ εἶπεν.",
            },
            "duplicates": {},
            "protectedVerses": [],
        }
        wong = {
            "Test.1:1": "ΛΗΜΜΑ λόγου. ἀπ᾽ ἀρχῆς ῾Υπολαβὼν δέ εἶπεν·",
        }
        plan = planner.plan_work(export, wong, jasinski_witness=None, jasinski_safe=False)
        self.assertEqual(plan["auto_apply"], {})
        self.assertEqual(plan["unresolved"], [])
        self.assertGreaterEqual(plan["counts"]["filtered_editorial_total"], 4)

    def test_verse_boundary_omission_protection(self):
        # Trailing/leading words shifted across a verse boundary must NEVER be deleted
        # or flagged as missing_passage; they belong in non_gaps as verse_boundary_shift.
        export = {
            "work": "903",
            "base": {
                "1:1": "καὶ εἶπεν Κύριος πρὸς αὐτόν.",
                "1:2": "καὶ τοῦ μὴ δουλεύοντος ἐν τῷ οἴκῳ.",
                "1:3": "καὶ ἐγένετο ἐν τῇ ἡμέρᾳ ἐκείνῃ.",
            },
            "duplicates": {},
            "protectedVerses": [],
        }
        wong = {
            "Test.1:1": "καὶ εἶπεν Κύριος πρὸς αὐτόν καὶ τοῦ μὴ δουλεύοντος.",
            "Test.1:2": "ἐν τῷ οἴκῳ.",
            "Test.1:3": "καὶ ἐγένετο ἐν τῇ ἡμέρᾳ ἐκείνῃ.",
        }
        plan = planner.plan_work(export, wong, jasinski_witness=None, jasinski_safe=False)
        self.assertEqual(plan["auto_apply"], {})
        self.assertEqual(plan["unresolved"], [])
        shift_verses = {g["verse"] for g in plan["non_gaps"] if g["kind"] == "verse_boundary_shift"}
        self.assertEqual(shift_verses, {"1:1", "1:2"})

    def test_duplicate_label_quarantine(self):
        export = {
            "work": "904",
            "base": {
                "1:1": "Ματαιότης ματαιοτήτων εἶπεν ὁ ἐκκλησιαστής.",
                "1:2": "Πλὴν ἴδε τοῦτο εὗρον ὃ ἐποίησεν ὁ θεός.",
                "1:3": "Τίς οἶδεν σοφοὺς καὶ λύσιν ῥήματος;",
            },
            "duplicates": {
                "1:2": [
                    {"text": "Πλὴν ἴδε τοῦτο εὗρον ὃ ἐποίησεν ὁ θεός.", "display": "Πλὴν ἴδε τοῦτο εὗρον ὃ ἐποίησεν ὁ θεός."},
                    {"text": "Δεύτερος στίχος μετὰ τοῦ αὐτοῦ ἀριθμοῦ.", "display": "Δεύτερος στίχος μετὰ τοῦ αὐτοῦ ἀριθμοῦ."},
                ]
            },
            "protectedVerses": [],
        }
        wong = {
            "Test.1:1": "Ματαιότης ματαιοτήτων εἶπεν ὁ ἐκκλησιαστής.",
            "Test.1:2": "Πλὴν ἴδε τοῦτο εὗρον ὃ ἐποίησεν ὁ θεός.",
            "Test.1:3": "Τίς οἶδεν σοφοὺς καὶ λύσιν ῥήματος;",
        }
        plan = planner.plan_work(export, wong, jasinski_witness=None, jasinski_safe=False)
        self.assertEqual(plan["auto_apply"], {})
        quarantined = [u for u in plan["unresolved"] if u["kind"] == "duplicate_label_quarantine"]
        self.assertEqual(len(quarantined), 1)
        self.assertEqual(quarantined[0]["verse"], "1:2")
        self.assertFalse(any(u["kind"] == "missing_passage" for u in plan["unresolved"]))

    def test_ruth_1_2_regression_synthetic(self):
        # Already-corrected Ruth 1:2 reading must produce zero auto_apply edits on 1:2
        # even when Wong differs in apostrophe style or punctuation.
        export = {
            "work": "010",
            "base": {
                "1:1": "Καὶ ἐγένετο ἐν τῷ κρίνειν τοὺς κριτάς.",
                "1:2": "καὶ ὄνομα τοῖς δυσὶν υἱοῖς αὐτοῦ Μααλὼν καὶ Κελαιών, ᾿Εφραθαῖοι ἐκ Βαιθλέεμ τῆς Ἰούδα· καὶ ἤλθοσαν εἰς ἀγρὸν Μωὰβ καὶ ἦσαν ἐκεῖ.",
            },
            "original": {
                "1:1": "Καὶ ἐγένετο ἐν τῷ κρίνειν τοὺς κριτάς.",
                "1:2": "καὶ ὄνομα τοῖς δυσὶν υἱοῖς αὐτοῦ Μααλὼν καὶ ών, ᾿Εφραθαῖοι ἐκ Βαιθλέεμ τῆς Ἰούδα· καὶ ἥλθοσαν εἰς ἀγρὸν καὶ ἦσαν ἐκεῖ.",
            },
            "duplicates": {},
            "protectedVerses": ["1:2"],
        }
        witness = {
            "1:1": "Καὶ ἐγένετο ἐν τῷ κρίνειν τοὺς κριτάς.",
            "1:2": "καὶ ὄνομα τοῖς δυσὶν υἱοῖς αὐτοῦ Μααλὼν καὶ Κελαιών, ᾽Εφραθαῖοι ἐκ Βαιθλέεμ τῆς Ἰούδα· καὶ ἤλθοσαν εἰς ἀγρὸν Μωὰβ καὶ ἦσαν ἐκεῖ.",
        }
        plan = planner.plan_work(export, witness, jasinski_witness=witness, jasinski_safe=True)
        self.assertNotIn("1:2", plan["auto_apply"])
        self.assertFalse(any(u["verse"] == "1:2" for u in plan["unresolved"]))

    def test_unspaced_elision_split_and_glitch_guard(self):
        export = {
            "work": "013",
            "original": {"1:33": "Δάβετε τοὺς δούλους μεθ’ὑμῶν."},
            "base": {
                "1:33": "Λάβετε τοὺς δούλους μεθ’ὑμῶν.",
                "1:34": "Ἀν’άβλεψον.",
            },
            "duplicates": {},
            "protectedVerses": ["1:33"],
        }
        witness = {
            "1:33": "Λάβετε τοὺς δούλους μεθ᾽ ὑμῶν.",
            "1:34": "Ἀνάβλεψον.",
        }
        plan = planner.plan_work(export, witness)
        replay_plan(export, plan)
        self.assertEqual(plan["auto_apply"].get("1:33"), [["μεθ’ὑμῶν", "μεθ’ ὑμῶν"]])
        self.assertEqual(
            [d["kind"] for d in plan["auto_apply_details"] if d["verse"] == "1:33"],
            ["merged_word"],
        )
        # Stray apostrophe inside a single Wong word must NOT trigger the elision split.
        self.assertFalse(
            any(d["verse"] == "1:34" and d["kind"] == "merged_word" for d in plan["auto_apply_details"])
        )


@unittest.skipUnless(
    os.environ.get("SWETE_REPO") or os.environ.get("GNTREADER_ROOT"),
    "requires local pinned Swete exports and Wong cache",
)
class RealCorpusPlanTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.root = Path(os.environ.get("GNTREADER_ROOT") or os.environ["SWETE_REPO"])
        import swete_inventory
        import swete_sources
        cls.wong_all, cls.wong_report = swete_inventory.inspect(cls.root)
        cls.jas_all = swete_sources.load(cls.root)

    def _plan_for(self, work: str) -> tuple[dict, dict]:
        cache = self.root / ".generate-cache/lxx-syntax"
        export = json.loads((cache / "swete" / f"{work}.json").read_text(encoding="utf-8"))
        audit_path = cache / "swete-audit" / f"{work}.json"
        audit = json.loads(audit_path.read_text(encoding="utf-8")) if audit_path.exists() else None
        plan = planner.plan_work(
            export=export,
            wong_witness=self.wong_all[work],
            jasinski_witness=self.jas_all.get(work),
            jasinski_safe=work in self.jas_all,
            audit_report=audit,
            wong_books=self.wong_report[work]["books"],
        )
        return export, plan

    def test_ruth_1_2_and_completed_works_clean(self):
        # Ruth 1:2 is protected & already corrected -> zero changes on 1:2.
        _, ruth = self._plan_for("010")
        self.assertNotIn("1:2", ruth["auto_apply"])
        self.assertFalse(any(u["verse"] == "1:2" for u in ruth["unresolved"]))

        # Recently repaired 039, 040, 045 must have 0 auto_apply (and stale audit flagged).
        for w in ("039", "040", "045"):
            _, plan = self._plan_for(w)
            self.assertEqual(plan["counts"]["auto_apply_pairs"], 0, msg=f"{w} unexpected auto_apply")
            self.assertTrue(plan["audit_stale"], msg=f"{w} should detect stale audit")

        # 013/014 unspaced elisions are repaired in the reader text and no longer proposed.
        for w in ("013", "014"):
            export, plan = self._plan_for(w)
            self.assertEqual(plan["counts"]["auto_apply_pairs"], 0, msg=f"{w} unexpected auto_apply")
            if w == "013":
                self.assertIn("μεθ’ ὑμῶν", export["base"]["1:33"])

    def test_known_non_gaps_and_030_labels(self):
        # 004 Numbers and 006 Joshua reordered labels recorded as non_gaps
        for w in ("004", "006"):
            export, plan = self._plan_for(w)
            replay_plan(export, plan)
            self.assertTrue(any(g["kind"] == "reordered_label_present" for g in plan["non_gaps"]))

        # 057 Daniel Th 3:77 present in reader & witness -> reordered_label_present
        _, dan_th = self._plan_for("057")
        self.assertTrue(
            any(g["kind"] == "reordered_label_present" and g["verse"] == "3:77" for g in dan_th["non_gaps"])
        )

        # 030 Ecclesiastes: its labels were set from Swete's print (2026-12-31), so nothing is quarantined
        _, eccl = self._plan_for("030")
        self.assertEqual(eccl["counts"]["auto_apply_pairs"], 0)
        quarantined = {u["verse"] for u in eccl["unresolved"] if u["kind"] == "duplicate_label_quarantine"}
        self.assertEqual(quarantined, set())
        self.assertFalse(any(u["kind"] == "missing_passage" for u in eccl["unresolved"]))

    def test_next_wave_sequential_replay(self):
        for w in ("042", "043", "044", "046", "047"):
            export, plan = self._plan_for(w)
            replay_plan(export, plan)


if __name__ == "__main__":
    unittest.main()
