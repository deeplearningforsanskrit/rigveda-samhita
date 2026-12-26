#!/usr/bin/env python3
"""Evaluate Vidyut's Sandhi splitter against selected Rigveda Pada/Samhita pairs.

This is an isolated experiment. It does not modify rigveda.json or the Krama
generator. Vidyut's splitter expects SLP1, so examples are transliterated
before analysis and converted back to Devanagari for display.
"""

from __future__ import annotations

import argparse
from pathlib import Path

import vidyut
from vidyut.lipi import Scheme, transliterate
from vidyut.sandhi import Splitter


ROOT = Path(__file__).resolve().parents[1]

# Plain-text samples (without svara marks). Original source text is never
# rewritten; these are only inputs to the Sandhi package experiment.
CASES = [
    {
        "name": "RV 1.1.1: अग्निम् + ईळे",
        "surface": "अग्निमीळे",
        "first": "अग्निम्",
        "second": "ईळे",
    },
    {
        "name": "RV 1.1.2: पूर्वेभिः + ऋषिभिः",
        "surface": "पूर्वेभिर्ऋषिभिः",
        "first": "पूर्वेभिः",
        "second": "ऋषिभिः",
    },
    {
        "name": "RV 1.1.2: ऋषिभिः + ईड्यः",
        "surface": "ऋषिभिरीड्यः",
        "first": "ऋषिभिः",
        "second": "ईड्यः",
    },
    {
        "name": "RV 1.1.2: नूतनैः + उत",
        "surface": "नूतनैरुत",
        "first": "नूतनैः",
        "second": "उत",
    },
    {
        "name": "RV 1.1.2: आ + इह (Vedic case to evaluate)",
        "surface": "एह",
        "first": "आ",
        "second": "इह",
    },
]


def slp1(text: str) -> str:
    return transliterate(text, Scheme.Devanagari, Scheme.Slp1)


def devanagari(text: str) -> str:
    return transliterate(text, Scheme.Slp1, Scheme.Devanagari)


def load_splitter(data_dir: Path) -> Splitter:
    rules_path = data_dir / "sandhi" / "rules.csv"
    if not rules_path.is_file():
        print(f"Downloading Vidyut data to: {data_dir}")
        vidyut.download_data(str(data_dir))

    if not rules_path.is_file():
        raise FileNotFoundError(
            f"Vidyut Sandhi rules not found at {rules_path}. "
            "Check the installed Vidyut version and downloaded data layout."
        )

    return Splitter.from_csv(str(rules_path))


def find_splits(splitter: Splitter, surface: str):
    encoded = slp1(surface)
    found = {}
    # SLP1 is ASCII, so each index is a character boundary.
    for index in range(1, len(encoded)):
        for split in splitter.split_at(encoded, index):
            key = (split.first, split.second)
            found[key] = bool(split.is_valid)
    return encoded, found


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--data-dir",
        type=Path,
        default=ROOT / "vidyut-data-0.4.0",
        help="Directory where Vidyut's linguistic data is stored.",
    )
    args = parser.parse_args()

    splitter = load_splitter(args.data_dir)
    passed = 0

    for case in CASES:
        encoded, candidates = find_splits(splitter, case["surface"])
        expected = (slp1(case["first"]), slp1(case["second"]))
        valid = candidates.get(expected)

        print(f"\n{case['name']}")
        print(f"  Saṃhitā surface : {case['surface']}  [{encoded}]")
        print(f"  Pada pair       : {case['first']} + {case['second']}")

        if valid is not None:
            passed += 1
            print(f"  EXPECTED SPLIT  : FOUND (is_valid={valid})")
        else:
            print("  EXPECTED SPLIT  : NOT FOUND")

        if candidates:
            print("  Other candidates:")
            for (first, second), is_valid in sorted(candidates.items()):
                marker = "  <-- expected" if (first, second) == expected else ""
                print(
                    f"    {devanagari(first)} + {devanagari(second)}"
                    f" (is_valid={is_valid}){marker}"
                )
        else:
            print("  No candidate splits returned.")

    print(f"\nExpected splits found: {passed}/{len(CASES)}")
    print(
        "Note: is_valid is Vidyut's basic phonetic heuristic, "
        "not a Vedic correctness judgment."
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
