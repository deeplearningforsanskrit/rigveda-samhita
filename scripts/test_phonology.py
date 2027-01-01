"""Tests for conservative Devanagari phonological analysis."""
import unittest

from scripts.sanskrit.phonology import analyze_devanagari


class PhonologyRepresentationTests(unittest.TestCase):
    def test_inherent_vowel_is_explicit(self):
        unit = analyze_devanagari("म")[0]
        self.assertEqual(unit.consonants, ("म",))
        self.assertEqual(unit.vowel, "a")

    def test_dependent_vowel_is_distinguished(self):
        unit = analyze_devanagari("री")[0]
        self.assertEqual(unit.consonants, ("र",))
        self.assertEqual(unit.vowel, "ī")

    def test_independent_vocalic_r_is_preserved(self):
        unit = analyze_devanagari("ऋ")[0]
        self.assertEqual(unit.kind, "vowel")
        self.assertEqual(unit.vowel, "ṛ")

    def test_anusvara_and_dead_consonant_are_not_collapsed(self):
        anusvara_form = analyze_devanagari("मं")[0]
        dead_consonant_form = analyze_devanagari("म्")[0]

        self.assertEqual(anusvara_form.vowel, "a")
        self.assertIn("anusvara", anusvara_form.markers)
        self.assertIsNone(dead_consonant_form.vowel)
        self.assertIn("virama", dead_consonant_form.markers)

    def test_conjunct_has_one_vowel_after_final_consonant(self):
        unit = analyze_devanagari("क्त्रि")[0]
        self.assertEqual(unit.consonants, ("क", "त", "र"))
        self.assertEqual(unit.vowel, "i")

    def test_svara_is_separate_metadata(self):
        units = analyze_devanagari("होता॑")
        self.assertEqual(units[0].vowel, "o")
        self.assertIn("॑", units[1].svaras)

    def test_avagraha_is_recognized(self):
        units = analyze_devanagari("ऽ")
        self.assertEqual(units[0].kind, "avagraha")


if __name__ == "__main__":
    unittest.main()
