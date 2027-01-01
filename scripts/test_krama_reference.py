#!/usr/bin/env python3
"""Regression tests for the PDF-derived Suparṇa Krama-Pāṭha reference fixture.

Run from the repository root:
  python -m unittest scripts/test_krama_reference.py
"""
from __future__ import annotations

import json
import unittest
from pathlib import Path

from scripts.generate_krama_sukta import (
    parse_pada_words,
    split_ardha_richas,
    pair_html,
    _restore_initial_pada_prefix,
    _restore_external_pada_ending,
    _restore_final_pada_ending_from_surface,
    source_pair_surface,
)


FIXTURE = Path(__file__).parent / "fixtures" / "krama-rv10-114-suparna.json"


class NoCandidateSandhi:
    """Keep this test focused on Krama presentation triggers, not Sandhi rules."""

    def sandhi(self, first: str, second: str):
        return []


class SuparnaKramaReferenceTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.reference = json.loads(FIXTURE.read_text(encoding="utf-8"))
        cls.engine = NoCandidateSandhi()

    def test_pada_members_align_to_the_two_samhita_halves(self):
        words = parse_pada_words(self.reference["pada_patha"])
        halves = split_ardha_richas(words, self.reference["samhita_patha"])

        self.assertEqual(len(halves), 2)
        self.assertEqual(
            halves[0][0],
            self.reference["expected_first_ardha_pada_members"],
        )
        self.assertEqual(len(halves[0][0]), 8)

    def test_iti_is_shown_only_for_the_two_expected_triggers(self):
        pairs = self.reference["expected_krama_pairs"]
        expected_indexes = set(self.reference["iti_pair_indexes_zero_based"])
        for index, pair in enumerate(pairs):
            with self.subTest(pair=index, first=pair["first"]):
                rendered = pair_html(
                    self.engine,
                    pair["first"],
                    pair["second"],
                    is_final_of_ardha=(index == len(pairs) - 1),
                )
                self.assertEqual("iti-note" in rendered, index in expected_indexes)

    def test_terminal_iti_is_attached_to_final_pada(self):
        pair = self.reference["expected_krama_pairs"][-1]
        rendered = pair_html(
            self.engine, pair["first"], pair["second"], is_final_of_ardha=True
        )
        self.assertIn("अर्धर्चायाः अन्तिमपदम्", rendered)
        self.assertIn(pair["second"], rendered)

    def test_reference_records_all_seven_joined_forms(self):
        pairs = self.reference["expected_krama_pairs"]
        self.assertEqual(len(pairs), 7)
        self.assertEqual(
            [pair["joined"] for pair in pairs],
            [
                "सु॒प॒र्णंविप्राः॑",
                "विप्रा॑:क॒वयः॑",
                "क॒वयो॒वचो॑भि॒:",
                "वचो॑भि॒रेकं॑",
                "एकं॒संतं॑",
                "संतं॑बहु॒धा",
                "बहु॒धाक॑ल्पयंति",
            ],
        )
        self.assertEqual(
            pairs[-1]["terminal_iti"], "क॒ल्प॒य॒न्तीति॑ कल्पयन्ति"
        )


class KramaBoundaryInvariantTests(unittest.TestCase):
    def test_left_boundary_restores_independent_initial_vowel(self):
        actual = _restore_initial_pada_prefix(
            "रीड्यो॒नूत॑नैः", "ईड्यः॑"
        )
        self.assertEqual(actual, "ईड्यो॒नूत॑नैः")

    def test_right_boundary_restores_original_visarga_and_its_svara(self):
        actual = _restore_external_pada_ending(
            "ऋषि॑भि॒रीड्यो॒",
            "ईड्यो॒",
            "ईड्यः॑",
            "ईड्यः",
        )
        self.assertEqual(actual, "ऋषि॑भि॒रीड्यः॑")

    def test_right_boundary_fallback_restores_full_accented_pada_suffix(self):
        actual = _restore_final_pada_ending_from_surface(
            "ऋषि॑भि॒रीड्यो॒", "ईड्यः॑"
        )
        self.assertEqual(actual, "ऋषि॑भि॒रीड्यः॑")

    def test_internal_samhita_join_is_not_rewritten(self):
        actual = _restore_final_pada_ending_from_surface(
            "ऋषि॑भि॒रीड्यो॒", "ईड्यः॑"
        )
        self.assertTrue(actual.startswith("ऋषि॑भि॒री"))
        self.assertEqual(actual, "ऋषि॑भि॒रीड्यः॑")

    def test_rigveda_0100102_second_pair_preserves_internal_sandhi_and_final_pada(self):
        words = parse_pada_words(
            "अ॒ग्निः । पूर्वे॑भिः । ऋषि॑ऽभिः । ईड्यः॑ । नूत॑नैः । उ॒त"
        )
        source = "अ॒ग्निःपूर्वे॑भि॒र्ऋषि॑भि॒रीड्यो॒नूत॑नैरु॒त"
        actual = source_pair_surface(
            self.engine, words, source, pair_index=2, pair_end_index=4
        )
        self.assertEqual(actual, "ऋषि॑भि॒रीड्यः॑")

    def test_rigveda_0100102_third_pair_restores_initial_vowel(self):
        words = parse_pada_words(
            "अ॒ग्निः । पूर्वे॑भिः । ऋषि॑ऽभिः । ईड्यः॑ । नूत॑नैः । उ॒त"
        )
        source = "अ॒ग्निःपूर्वे॑भि॒र्ऋषि॑भि॒रीड्यो॒नूत॑नैरु॒त"
        actual = source_pair_surface(
            self.engine, words, source, pair_index=3, pair_end_index=5
        )
        self.assertEqual(actual, "ईड्यो॒नूत॑नैः")


if __name__ == "__main__":
    unittest.main()
