#!/usr/bin/env python3
"""Regression tests for the PDF-derived Suparṇa Krama-Pāṭha reference fixture.

Run from the repository root:
  python -m unittest scripts/test_krama_reference.py
"""
from __future__ import annotations

import json
import unittest
from pathlib import Path

from scripts.generate_krama_sukta import parse_pada_words, split_ardha_richas, pair_html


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

    def test_iti_is_shown_for_avagraha_only_when_pada_is_first_member(self):
        pairs = self.reference["expected_krama_pairs"]
        for index, pair in enumerate(pairs[:7]):
            with self.subTest(pair=index, first=pair["first"]):
                rendered = pair_html(
                    self.engine,
                    pair["first"],
                    pair["second"],
                    is_final_of_ardha=(index == 6),
                )
                should_show_iti = index in (0, 3, 6)
                self.assertEqual("iti-note" in rendered, should_show_iti)

    def test_terminal_iti_is_attached_to_final_pada(self):
        pair = self.reference["expected_krama_pairs"][6]
        rendered = pair_html(
            self.engine, pair["first"], pair["second"], is_final_of_ardha=True
        )
        self.assertIn(pair["second"], rendered)
        self.assertIn("अर्धर्चायाः अन्तिमपदम्", rendered)

    def test_reference_records_expected_joined_forms(self):
        pairs = self.reference["expected_krama_pairs"]
        self.assertEqual(len(pairs), 8)
        self.assertEqual(
            [pair["joined"] for pair in pairs if "joined" in pair],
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


if __name__ == "__main__":
    unittest.main()
