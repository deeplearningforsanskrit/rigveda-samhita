#!/usr/bin/env python3
"""Import Parishishta mantras into the flat Rigveda JSON dataset.

The source file is plain UTF-8 text with one mantra per non-empty line.
Each line becomes one Parishishta entry, numbered independently from 1.

Example:
    python scripts/add_parishishta.py \
        --input parishishta.txt \
        --after 1.85.12 \
        --label 85-Parishisht \
        --title "परिशिष्ट १"

The insertion anchor uses the canonical Mandala.Sukta.Mantra reference.
Parishishta entries retain their own non-canonical identifiers and record
the anchor in `parishisht_after`.
"""

from __future__ import annotations

import argparse
import json
import re
import shutil
from datetime import datetime
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parent.parent
DEFAULT_DATA_FILE = ROOT / "rigveda.json"

# Keep this list and joining behavior aligned with make_mantras_correct.py.
SWARS = set("अ आ इ ई उ ऊ ऋ ए ऐ ऑ ओ औ अं अः".split())
CANONICAL_REF_RE = re.compile(r"^\d+\.\d+\.\d+$")
LABEL_RE = re.compile(r"^[\w-]+$", re.UNICODE)


def join_words_with_avagraha(text: str) -> str:
    """Apply the existing word-joining and avagraha behavior."""
    words = text.split()
    if not words:
        return ""

    joined = words[0]
    for word in words[1:]:
        if word in {"।", "॥"}:
            joined += f" {word} "
        elif word[0] in SWARS:
            joined += "ऽ" + word
        else:
            joined += word

    return joined.strip()


def load_mantras(input_path: Path) -> list[str]:
    try:
        raw_text = input_path.read_text(encoding="utf-8-sig")
    except FileNotFoundError:
        raise SystemExit(f"Input file not found: {input_path}")

    mantras = [
        join_words_with_avagraha(line.strip())
        for line in raw_text.splitlines()
        if line.strip()
    ]
    if not mantras:
        raise SystemExit("The input file contains no non-empty mantra lines.")

    return mantras


def load_data(data_path: Path) -> dict[str, Any]:
    try:
        with data_path.open("r", encoding="utf-8") as handle:
            data = json.load(handle)
    except FileNotFoundError:
        raise SystemExit(f"Data file not found: {data_path}")
    except json.JSONDecodeError as exc:
        raise SystemExit(f"Could not parse {data_path}: {exc}")

    if not isinstance(data, dict):
        raise SystemExit("Expected the data file to contain a top-level JSON object.")

    return data


def find_anchor(data: dict[str, Any], anchor_ref: str) -> tuple[str, dict[str, Any]]:
    matches = [
        (key, value)
        for key, value in data.items()
        if isinstance(value, dict)
        and str(value.get("rik_num", key)).strip() == anchor_ref
        and value.get("is_parishisht") is not True
    ]

    if len(matches) != 1:
        raise SystemExit(
            f"Expected exactly one canonical anchor {anchor_ref}; "
            f"found {len(matches)}. No changes made."
        )

    return matches[0]


def build_entries(
    data: dict[str, Any],
    mantras: list[str],
    label: str,
    title: str,
    anchor_ref: str,
    anchor: dict[str, Any],
) -> list[tuple[str, dict[str, Any]]]:
    existing_refs = {
        str(value.get("rik_num", key)).strip()
        for key, value in data.items()
        if isinstance(value, dict)
    }

    entries = []
    for number, mantra in enumerate(mantras, start=1):
        ref = f"{label}.{number}"
        if ref in existing_refs:
            raise SystemExit(f"Identifier {ref} already exists. No changes made.")

        entries.append(
            (
                ref,
                {
                    "text": mantra,
                    "pada_dev_acc": "",
                    "rik_num": ref,
                    "ashtaka_ref": str(anchor.get("ashtaka_ref", "")),
                    "is_parishisht": True,
                    "parishisht_after": anchor_ref,
                    "parishisht_title": title,
                },
            )
        )

    return entries


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Import Parishishta mantras into the Rigveda JSON dataset."
    )
    parser.add_argument(
        "--input", type=Path, required=True,
        help="UTF-8 text file containing one mantra per non-empty line.",
    )
    parser.add_argument(
        "--after", required=True,
        help="Canonical insertion anchor in Mandala.Sukta.Mantra format.",
    )
    parser.add_argument(
        "--label", required=True,
        help="Parishishta identifier prefix, e.g. 85-Parishisht.",
    )
    parser.add_argument(
        "--title", required=True,
        help="Display heading stored in JSON, e.g. परिशिष्ट १.",
    )
    parser.add_argument(
        "--file", type=Path, default=DEFAULT_DATA_FILE,
        help="Path to the Rigveda JSON data file.",
    )
    args = parser.parse_args()

    if not CANONICAL_REF_RE.fullmatch(args.after):
        raise SystemExit("--after must use Mandala.Sukta.Mantra format (e.g. 1.85.12).")
    if not LABEL_RE.fullmatch(args.label):
        raise SystemExit("--label may contain letters, numbers, underscores, and hyphens.")

    input_path = args.input.resolve()
    data_path = args.file.resolve()

    if input_path == data_path:
        raise SystemExit("The mantra input file and JSON data file must be different.")

    mantras = load_mantras(input_path)
    data = load_data(data_path)
    anchor_key, anchor = find_anchor(data, args.after)
    new_entries = build_entries(data, mantras, args.label, args.title, args.after, anchor)

    print("\nProposed Parishishta import")
    print("---------------------------")
    print(f"Anchor: {args.after} (JSON key: {anchor_key})")
    print(f"Identifier prefix: {args.label}")
    print(f"Display heading: {args.title}")
    print(f"Mantras: {len(new_entries)}")
    print(f"Identifiers: {new_entries[0][0]} to {new_entries[-1][0]}")

    confirm = input("\nAdd these entries to the JSON data file? [y/N]: ").strip().lower()
    if confirm not in {"y", "yes"}:
        print("Cancelled. No files were changed.")
        return

    items = list(data.items())
    anchor_index = next(i for i, (key, _) in enumerate(items) if key == anchor_key)
    items[anchor_index + 1:anchor_index + 1] = new_entries
    updated_data = dict(items)

    timestamp = datetime.now().strftime("%Y%m%d-%H%M%S")
    backup_path = data_path.with_name(
        f"{data_path.stem}.backup-{timestamp}{data_path.suffix}"
    )
    shutil.copy2(data_path, backup_path)

    try:
        with data_path.open("w", encoding="utf-8", newline="\n") as handle:
            json.dump(updated_data, handle, ensure_ascii=False, indent=2)
            handle.write("\n")
    except OSError as exc:
        shutil.copy2(backup_path, data_path)
        raise SystemExit(
            f"Could not write {data_path}: {exc}. Original restored from backup."
        )

    print(f"\nImported {len(new_entries)} Parishishta mantras.")
    print(f"Backup created: {backup_path}")
    print(
        "Note: the reader must honor is_parishisht and parishisht_after "
        "to display these entries at the requested anchor."
    )


if __name__ == "__main__":
    main()
