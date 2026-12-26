#!/usr/bin/env python3
"""Print a svara-free Krama-Pāṭha *working draft* for one Rigveda mantra.

Usage:
  python scripts/test_krama.py 01.001.01
  python scripts/test_krama.py 1.1.1 --input rigveda.json

This is deliberately a diagnostic tool, not an authoritative Krama generator:
it preserves Pada-Pāṭha word boundaries and does not invent Saṃhitā sandhi.
"""
from __future__ import annotations

import argparse
import json
import re
import sys
import unicodedata
from difflib import SequenceMatcher
from pathlib import Path

# Vedic svara/recitation marks commonly present in the Devanagari source.
VEDIC_MARKS = {
    chr(code)
    for code in (
        0x0951, 0x0952, 0x1CDA, 0x1CDB, 0x1CDC, 0x1CDD, 0x1CDE,
        0x1CDF, 0x1CE0, 0x1CE1, 0x1CE2, 0x1CE3, 0x1CE4, 0x1CE5,
        0x1CE6, 0x1CE7, 0x1CE8, 0x1CE9, 0x1CEA, 0x1CEB, 0x1CEC,
        0x1CED, 0x1CEE, 0x1CEF, 0x1CF0, 0x1CF1, 0x1CF2,
    )
}


def strip_svara(text: str) -> str:
    return "".join(ch for ch in unicodedata.normalize("NFC", text) if ch not in VEDIC_MARKS)


def pada_tokens(text: str) -> list[str]:
    # Pada separators are not word content; keep avagraha (ऽ) for the iti note.
    return [strip_svara(token) for token in re.split(r"[\s।॥]+", text or "") if token]


def normalize_for_alignment(text: str) -> str:
    text = strip_svara(text).replace("ऽ", "")
    return "".join(ch for ch in text if not ch.isspace() and ch not in "।॥,;:।")


def split_samhita_halves(text: str) -> list[str]:
    # In the source data, the single danda separates the two ardha-ṛcās.
    halves = [part for part in re.split(r"।", text or "") if part.strip()]
    return halves if len(halves) == 2 else []


def infer_boundary(words: list[str], samhita: str) -> tuple[int | None, float]:
    halves = split_samhita_halves(samhita)
    if len(halves) != 2 or len(words) < 2:
        return None, 0.0

    left, right = map(normalize_for_alignment, halves)
    best_split, best_score = None, -1.0
    for split in range(1, len(words)):
        candidate_left = normalize_for_alignment("".join(words[:split]))
        candidate_right = normalize_for_alignment("".join(words[split:]))
        left_score = SequenceMatcher(None, candidate_left, left).ratio()
        right_score = SequenceMatcher(None, candidate_right, right).ratio()
        score = (left_score + right_score) / 2
        if score > best_score:
            best_split, best_score = split, score
    return best_split, best_score


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("mantra_id", help="Mantra ID, e.g. 01.001.01")
    parser.add_argument("--input", type=Path, default=Path("rigveda.json"))
    parser.add_argument(
        "--boundary-confidence",
        type=float,
        default=0.72,
        help="Minimum text-alignment score required to infer the ardha-ṛcā break (default: 0.72)",
    )
    args = parser.parse_args()

    # Accept 1.1.1 as well as the canonical 01.001.01 form.
    parts = args.mantra_id.split(".")
    if len(parts) != 3 or not all(part.isdigit() for part in parts):
        parser.error("mantra ID must have three numeric parts, e.g. 01.001.01")
    mantra_id = f"{int(parts[0]):02d}.{int(parts[1]):03d}.{int(parts[2]):02d}"

    try:
        source = json.loads(args.input.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        print(f"Could not read {args.input}: {exc}", file=sys.stderr)
        return 2

    item = source.get(mantra_id)
    if not isinstance(item, dict):
        print(f"Mantra {mantra_id} was not found in {args.input}", file=sys.stderr)
        return 2

    pada = item.get("pada_dev_acc") or item.get("pada_patha")
    samhita = item.get("samh_dev_acc") or ""
    if not pada:
        print(f"{mantra_id} has no Pada-Pāṭha field.", file=sys.stderr)
        return 2

    words = pada_tokens(pada)
    boundary, confidence = infer_boundary(words, samhita)
    if boundary is None or confidence < args.boundary_confidence:
        print(
            f"Could not confidently locate the ardha-ṛcā boundary "
            f"(alignment={confidence:.2f}). Refusing to guess or create a cross-boundary pair.",
            file=sys.stderr,
        )
        print("Source Saṃhitā:", samhita, file=sys.stderr)
        return 3

    print(f"{mantra_id} — Krama working draft (svara removed)")
    print(f"Ardha-ṛcā boundary after Pada {boundary} (alignment={confidence:.2f})")
    print()

    sequence = 0
    for start, end in ((0, boundary), (boundary, len(words))):
        for index in range(start, end - 1):
            sequence += 1
            first, second = words[index], words[index + 1]
            print(f"{sequence:02d}. {first} + {second}")
            if "ऽ" in second:
                print(f"    इति-विवरण: {first} इति {second}")

        if end == boundary:
            print()

    print("\nNote: '+' marks the two Pada-Pāṭha members. No Sandhi has been regenerated.")
    print("Use the source Saṃhitā as the authority when deciding the joined Krama form.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
