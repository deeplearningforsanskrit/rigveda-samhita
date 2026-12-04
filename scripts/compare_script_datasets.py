#!/usr/bin/env python3
"""Compare script-specific Rigveda JSON datasets after converting to Devanagari.

This is an investigation/validation tool. It never modifies source datasets.
Run from the repository root:
  python scripts/compare_script_datasets.py
  python scripts/compare_script_datasets.py --json
"""
from __future__ import annotations

import argparse
import json
import sys
from collections import Counter
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[1]
FIELDS = ("text", "samh_dev_acc", "pada_dev_acc")
DATASETS = {
    "Kannada": ("rigveda_kannada.json", 0x0C80),
    "Telugu": ("rigveda_telugu.json", 0x0C00),
}


def to_devanagari(value: Any, source_block: int) -> str:
    """Mirror app.js's current fixed-offset conversion, including candrabindu."""
    result: list[str] = []
    for char in str(value or ""):
        codepoint = ord(char)
        if source_block <= codepoint <= source_block + 0x7F:
            codepoint -= source_block - 0x0900
        result.append(chr(codepoint))
    # Telugu candrabindu occupies the codepoint one slot below Devanagari's.
    return "".join(result).replace("\u0900", "\u0901")


def punctuation_equivalent(value: str) -> str:
    """Diagnostic-only comparison: treat single/double danda as equivalent."""
    return value.replace("।।", "॥").replace("।", "॥")


def load_json(path: Path) -> dict[str, Any]:
    with path.open(encoding="utf-8") as handle:
        data = json.load(handle)
    if not isinstance(data, dict):
        raise ValueError(f"{path} must contain a JSON object")
    return data


def compare_dataset(
    devanagari: dict[str, Any], alternate: dict[str, Any], source_block: int
) -> dict[str, Any]:
    missing_from_alternate = sorted(set(devanagari) - set(alternate))
    extra_in_alternate = sorted(set(alternate) - set(devanagari))
    field_counts: dict[str, dict[str, int]] = {}
    examples: dict[str, list[dict[str, str]]] = {}
    metadata_differences: Counter[str] = Counter()

    for field in FIELDS:
        exact = punctuation_only = 0
        samples: list[dict[str, str]] = []
        for ref in sorted(set(devanagari) & set(alternate)):
            expected = str(devanagari[ref].get(field, "") or "")
            converted = to_devanagari(alternate[ref].get(field, ""), source_block)
            if expected == converted:
                continue
            exact += 1
            if punctuation_equivalent(expected) == punctuation_equivalent(converted):
                punctuation_only += 1
            elif len(samples) < 5:
                samples.append({
                    "ref": ref,
                    "devanagari": expected[:180],
                    "converted": converted[:180],
                })
        field_counts[field] = {
            "exact_mismatches": exact,
            "danda_only_mismatches": punctuation_only,
            "other_mismatches": exact - punctuation_only,
        }
        examples[field] = samples

    for ref in set(devanagari) & set(alternate):
        for field in sorted(set(devanagari[ref]) | set(alternate[ref])):
            if field in FIELDS:
                continue
            if devanagari[ref].get(field) != alternate[ref].get(field):
                metadata_differences[field] += 1

    return {
        "devanagari_entries": len(devanagari),
        "alternate_entries": len(alternate),
        "missing_from_alternate": missing_from_alternate,
        "extra_in_alternate": extra_in_alternate,
        "field_comparison": field_counts,
        "metadata_differences_by_field": dict(metadata_differences),
        "non_punctuation_examples": examples,
    }


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--json", action="store_true", help="emit machine-readable JSON")
    args = parser.parse_args()

    try:
        devanagari = load_json(ROOT / "rigveda.json")
        results = {}
        for language, (filename, source_block) in DATASETS.items():
            alternate = load_json(ROOT / filename)
            results[language] = compare_dataset(devanagari, alternate, source_block)
    except (OSError, json.JSONDecodeError, ValueError) as error:
        print(f"Dataset comparison failed: {error}", file=sys.stderr)
        return 2

    if args.json:
        print(json.dumps(results, ensure_ascii=False, indent=2))
        return 0

    print(f"Devanagari reference entries: {len(devanagari)}")
    for language, result in results.items():
        print(f"\n{language}: {result['alternate_entries']} entries")
        print(f"  Missing keys: {len(result['missing_from_alternate'])}")
        print(f"  Extra keys: {len(result['extra_in_alternate'])}")
        print(f"  Metadata differences: {result['metadata_differences_by_field'] or 'none'}")
        for field, counts in result["field_comparison"].items():
            print(
                f"  {field}: {counts['exact_mismatches']} exact mismatches; "
                f"{counts['danda_only_mismatches']} danda-only; "
                f"{counts['other_mismatches']} other"
            )
            for sample in result["non_punctuation_examples"][field]:
                print(f"    {sample['ref']}: {sample['devanagari']!r}")
                print(f"      converted: {sample['converted']!r}")
    print("\nNo source dataset was modified. Any non-zero mismatch means deduplication is not yet safe.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
