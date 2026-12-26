#!/usr/bin/env python3
"""Evaluate Aṣṭādhyāyī-based Sandhi against selected Rigveda Pada/Saṃhitā pairs.

This is an isolated experiment. It does not modify rigveda.json or the Krama
generator. Inputs are svara-free Devanagari Pada forms; the package returns
candidate Saṃhitā forms together with its Sandhi process and sūtra references.
"""

from __future__ import annotations

import argparse

from sandhi import Sandhi


CASES = [
    {
        "name": "RV 1.1.1: अग्निम् + ईळे",
        "first": "अग्निम्",
        "second": "ईळे",
        "expected": "अग्निमीळे",
    },
    {
        "name": "RV 1.1.1: यज्ञस्य + देवम्",
        "first": "यज्ञस्य",
        "second": "देवम्",
        "expected": "यज्ञस्यदेवम्",
    },
    {
        "name": "RV 1.1.1: देवम् + ऋत्विजम्",
        "first": "देवम्",
        "second": "ऋत्विजम्",
        "expected": "देवमृत्विजम्",
    },
    {
        "name": "RV 1.1.2: पूर्वेभिः + ऋषिभिः",
        "first": "पूर्वेभिः",
        "second": "ऋषिभिः",
        "expected": "पूर्वेभिर्ऋषिभिः",
    },
    {
        "name": "RV 1.1.2: ऋषिभिः + ईड्यः",
        "first": "ऋषिभिः",
        "second": "ईड्यः",
        "expected": "ऋषिभिरीड्यः",
    },
    {
        "name": "RV 1.1.2: नूतनैः + उत",
        "first": "नूतनैः",
        "second": "उत",
        "expected": "नूतनैरुत",
    },
    {
        "name": "RV 1.1.2: देवान् + आ (unresolved Vedic case)",
        "first": "देवान्",
        "second": "आ",
        "expected": None,
    },
    {
        "name": "RV 1.1.2: आ + इह",
        "first": "आ",
        "second": "इह",
        "expected": "एह",
    },
]


def compact(text: str) -> str:
    """Remove presentation spaces for comparison with continuous Saṃhitā text."""
    return "".join(text.split())


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--show-all",
        action="store_true",
        help="Show all generated candidates, not only the expected match.",
    )
    args = parser.parse_args()

    engine = Sandhi()
    matches = 0

    for case in CASES:
        results = engine.sandhi(case["first"], case["second"])
        forms = [result[0] for result in results]
        compact_forms = {compact(form) for form in forms}
        expected = case["expected"]
        matched = expected is not None and compact(expected) in compact_forms

        print(f"\n{case['name']}")
        print(f"  Input: {case['first']} + {case['second']}")

        if expected is None:
            print("  Expected: deliberately unspecified; inspect package output.")
        elif matched:
            matches += 1
            print(f"  Expected form FOUND: {expected}")
        else:
            print(f"  Expected form NOT FOUND: {expected}")

        selected = results if args.show_all or expected is None else [
            result for result in results if compact(result[0]) == compact(expected)
        ]
        if not selected:
            print("  No matching candidate returned.")
        for form, sutra, process in selected:
            print(f"  Candidate: {form}")
            if sutra:
                print(f"    Sūtra: {sutra}")
            if process:
                print(f"    Process: {process}")

    comparable = sum(case["expected"] is not None for case in CASES)
    print(f"\nExpected forms found: {matches}/{comparable}")
    print(
        "This is a package-compatibility experiment, not a claim of Vedic "
        "correctness. The original Saṃhitā text remains authoritative."
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
