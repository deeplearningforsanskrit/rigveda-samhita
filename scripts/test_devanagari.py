"""Tests for the lossless Devanagari orthographic parser."""
import unittest

from scripts.sanskrit.devanagari import parse_devanagari, reconstruct


class DevanagariParserTests(unittest.TestCase):
    def test_round_trip_preserves_vedic_text_exactly(self):
        samples = [
            "होता॑रंरत्न॒धात॑मं",
            "ऋ॒त्विजं॑ इति ऋ॒त्विज॑म्",
            "पूर्वे॑भि॒र्ऋषि॑भि॒र",
            "सदे॒वाँऽएहव॑क्षति ॥",
            "अग्निइःपूर्वेभिः",
            "क्‍ष",
        ]
        for source in samples:
            with self.subTest(source=source):
                self.assertEqual(reconstruct(parse_devanagari(source)), source)

    def test_independent_vowel_is_distinguished(self):
        units = parse_devanagari("ऋ")
        self.assertEqual(len(units), 1)
        self.assertEqual(units[0].kind, "independent_vowel")
        self.assertEqual(units[0].base, "ऋ")

    def test_consonant_cluster_and_dependent_vowel(self):
        units = parse_devanagari("क्त्रि")
        self.assertEqual(len(units), 1)
        self.assertEqual(units[0].kind, "consonant_akshara")
        self.assertEqual(units[0].consonants, ("क", "त", "र"))
        self.assertEqual(units[0].vowel_sign, "ि")

    def test_svara_and_anusvara_are_retained_as_marks(self):
        units = parse_devanagari("तां॑")
        self.assertEqual(len(units), 1)
        self.assertIn("ं", units[0].marks)
        self.assertIn("॑", units[0].marks)

    def test_separators_are_preserved(self):
        units = parse_devanagari("अ । इ")
        self.assertEqual([u.kind for u in units],
                         ["independent_vowel", "separator", "punctuation",
                          "separator", "independent_vowel"])


if __name__ == "__main__":
    unittest.main()
