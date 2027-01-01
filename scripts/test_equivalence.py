"""Tests for conservative Sanskrit form comparison."""
import unittest

from scripts.sanskrit.equivalence import (
    EquivalenceStatus,
    compare_forms,
)


class EquivalenceTests(unittest.TestCase):
    def test_identical_source_is_exact(self):
        result = compare_forms("ऋत्विजम्", "ऋत्विजम्")
        self.assertEqual(result.status, EquivalenceStatus.EXACT)
        self.assertTrue(result.equivalent)

    def test_svara_only_difference_is_phonological_equivalence(self):
        result = compare_forms("होता॑", "होता")
        self.assertEqual(
            result.status, EquivalenceStatus.PHONOLOGICALLY_EQUIVALENT
        )

    def test_anusvara_and_dead_m_are_not_globally_equivalent(self):
        result = compare_forms("मं", "म्")
        self.assertEqual(result.status, EquivalenceStatus.NO_MATCH)
        self.assertFalse(result.equivalent)

    def test_independent_and_dependent_vowel_are_not_collapsed(self):
        result = compare_forms("ऋ", "रि")
        self.assertEqual(result.status, EquivalenceStatus.NO_MATCH)

    def test_different_consonants_do_not_match(self):
        result = compare_forms("अग्निः", "अग्निम्")
        self.assertEqual(result.status, EquivalenceStatus.NO_MATCH)


if __name__ == "__main__":
    unittest.main()
