#!/usr/bin/env python3
"""Print a svara-free, Saṃhitā-derived Krama-Pāṭha draft for one mantra.

Usage:
  python scripts/test_krama.py 01.001.01
  python scripts/test_krama.py 1.1.1 --input rigveda.json

The Saṃhitā text is never regenerated. The script aligns the Pada-Pāṭha
sequence to the original Saṃhitā and extracts each adjacent pair's surface
form from that source. Alignment is heuristic; inspect flagged/odd outputs.
"""
from __future__ import annotations

import argparse
import json
import re
import sys
import unicodedata
from difflib import SequenceMatcher
from pathlib import Path

VEDIC_MARKS = {
    chr(code) for code in (
        0x0951, 0x0952, *range(0x1CDA, 0x1CF3),
    )
}


def strip_svara(text: str) -> str:
    return "".join(
        ch for ch in unicodedata.normalize("NFC", text)
        if ch not in VEDIC_MARKS
    )


def pada_tokens(text: str) -> list[str]:
    return [
        strip_svara(token)
        for token in re.split(r"[\s।॥]+", text or "")
        if token
    ]


def normalize_char(ch: str) -> str:
    # Avagraha in Padapāṭha marks a split/underlying form; it is not
    # printed in the joined Saṃhitā surface form.
    return "" if ch in "ऽ ऽ।॥ \t\n\r" else ch


def normalized_with_positions(text: str) -> tuple[str, list[int]]:
    chars, positions = [], []
    for pos, ch in enumerate(strip_svara(text)):
        normalized = normalize_char(ch)
        for out_ch in normalized:
            chars.append(out_ch)
            positions.append(pos)
    return "".join(chars), positions


def split_samhita_halves(text: str) -> list[str]:
    # A single danda separates the two ardha-ṛcās in this data representation.
    return [part for part in re.split(r"।", text or "") if part.strip()]


def infer_boundary(words: list[str], samhita: str) -> tuple[int | None, float]:
    halves = split_samhita_halves(samhita)
    if len(halves) != 2 or len(words) < 2:
        return None, 0.0
    left, _ = normalized_with_positions(halves[0])
    right, _ = normalized_with_positions(halves[1])
    best_split, best_score = None, -1.0
    for split in range(1, len(words)):
        candidate_left, _ = normalized_with_positions("".join(words[:split]))
        candidate_right, _ = normalized_with_positions("".join(words[split:]))
        score = (
            SequenceMatcher(None, candidate_left, left, autojunk=False).ratio()
            + SequenceMatcher(None, candidate_right, right, autojunk=False).ratio()
        ) / 2
        if score > best_score:
            best_split, best_score = split, score
    return best_split, best_score


def source_boundary_map(pada_words: list[str], samhita_half: str) -> tuple[list[int], float]:
    """Map each Pada word boundary to an index in the original Saṃhitā half."""
    pada_norm, _ = normalized_with_positions("".join(pada_words))
    source_norm, source_positions = normalized_with_positions(samhita_half)
    matcher = SequenceMatcher(None, pada_norm, source_norm, autojunk=False)

    # Map every Pada character boundary to a source character boundary.
    char_map: dict[int, int] = {0: 0, len(pada_norm): len(source_norm)}
    for tag, a0, a1, b0, b1 in matcher.get_opcodes():
        if tag == "equal":
            for offset in range(a1 - a0 + 1):
                char_map[a0 + offset] = b0 + offset
        elif tag == "replace":
            char_map[a0] = b0
            char_map[a1] = b1
        elif tag == "delete":
            char_map[a0] = b0
            char_map[a1] = b0
        elif tag == "insert":
            char_map[a0] = b0
            char_map[a0] = b1

    # Fill unmapped boundaries by interpolating between nearest mapped anchors.
    anchors = sorted(char_map.items())
    for (a0, b0), (a1, b1) in zip(anchors, anchors[1:]):
        if a1 - a0 > 1:
            for a in range(a0 + 1, a1):
                char_map[a] = round(b0 + (b1 - b0) * (a - a0) / (a1 - a0))

    boundaries = [0]
    offset = 0
    for word in pada_words:
        offset += len(normalized_with_positions(word)[0])
        boundaries.append(max(0, min(len(source_norm), char_map.get(offset, len(source_norm)))))

    # Convert normalized-source offsets back to original source character positions.
    original_boundaries = []
    for boundary in boundaries:
        if boundary >= len(source_positions):
            original_boundaries.append(len(samhita_half))
        else:
            original_boundaries.append(source_positions[boundary])
    return original_boundaries, SequenceMatcher(
        None, pada_norm, source_norm, autojunk=False
    ).ratio()


def extract_surface(samhita_half: str, start: int, end: int) -> str:
    # Extract source glyphs, retaining the source's own sandhi; omit whitespace
    # and punctuation between adjacent words to print the joined Krama member.
    return "".join(
        ch for ch in strip_svara(samhita_half[start:end])
        if not ch.isspace() and ch not in "।॥"
    )


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("mantra_id", help="Mantra ID, e.g. 01.001.01")
    parser.add_argument("--input", type=Path, default=Path("rigveda.json"))
    parser.add_argument("--min-alignment", type=float, default=0.55)
    args = parser.parse_args()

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
    if not pada or not samhita:
        print(f"{mantra_id} needs both Pada-Pāṭha and Saṃhitā fields.", file=sys.stderr)
        return 2

    words = pada_tokens(pada)
    halves = split_samhita_halves(samhita)
    boundary, boundary_score = infer_boundary(words, samhita)
    if boundary is None or len(halves) != 2:
        print("Could not safely identify the two ardha-ṛcā halves; refusing to guess.", file=sys.stderr)
        return 3

    segments = ((words[:boundary], halves[0]), (words[boundary:], halves[1]))
    print(f"{mantra_id} — Krama working draft (svara removed)")
    print(f"Ardha-ṛcā split after Pada {boundary}; split score {boundary_score:.2f}")
    print()

    sequence = 0
    for half_index, (half_words, half_text) in enumerate(segments):
        boundaries, alignment = source_boundary_map(half_words, half_text)
        if alignment < args.min_alignment:
            print(
                f"WARNING: half {half_index + 1} alignment is weak ({alignment:.2f}); "
                "review this output against the source.",
                file=sys.stderr,
            )
        for index in range(len(half_words) - 1):
            sequence += 1
            surface = extract_surface(
                half_text, boundaries[index], boundaries[index + 2]
            )
            if not surface:
                print(
                    f"WARNING: could not extract pair {index + 1} in half {half_index + 1}.",
                    file=sys.stderr,
                )
                continue
            print(f"{sequence:02d}. {surface}")
            # Add an इति note for either member if its Pada form contains avagraha.
            for member_index in (index, index + 1):
                member = half_words[member_index]
                if "ऽ" in member:
                    member_surface = extract_surface(
                        half_text, boundaries[member_index], boundaries[member_index + 1]
                    )
                    print(f"    {member_surface} इति {member}")

        if half_index == 0:
            print()

    print("\nNote: each joined form is extracted from the original Saṃhitā field.")
    print("The source Saṃhitā and rigveda.json are not modified.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
