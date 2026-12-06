#!/usr/bin/env python3
"""Insert a Parishishta Sukta after an existing canonical Sukta.

Manifest format:
{
  "after_sukta": "01.085",
  "source": "Optional source citation",
  "mantras": [
    {
      "text": {
        "devanagari": "...",
        "kannada": "...",
        "telugu": "..."
      },
      "pada_dev_acc": {
        "devanagari": "...",
        "kannada": "...",
        "telugu": "..."
      }
    }
  ]
}

Run once for each script dataset, using the same manifest:
  python scripts/add_parishishta.py --manifest parishishta.json --file rigveda.json
  python scripts/add_parishishta.py --manifest parishishta.json --file rigveda_kannada.json
  python scripts/add_parishishta.py --manifest parishishta.json --file rigveda_telugu.json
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
SCRIPT_NAMES = ("devanagari", "kannada", "telugu")


def load_json(path: Path) -> Any:
    try:
        with path.open("r", encoding="utf-8") as handle:
            return json.load(handle)
    except FileNotFoundError:
        raise SystemExit(f"File not found: {path}")
    except json.JSONDecodeError as exc:
        raise SystemExit(f"Invalid JSON in {path}: {exc}")


def resolve_script(path: Path, explicit: str | None) -> str:
    if explicit:
        return explicit
    name = path.name.lower()
    if "kannada" in name:
        return "kannada"
    if "telugu" in name:
        return "telugu"
    return "devanagari"


def script_value(value: Any, script: str, label: str, required: bool = False) -> str:
    if isinstance(value, dict):
        value = value.get(script, "")
    if value is None:
        value = ""
    if not isinstance(value, str):
        raise SystemExit(f"{label} must be text or an object keyed by script.")
    value = value.strip()
    if required and not value:
        raise SystemExit(f"{label} is required for {script}.")
    return value


def main() -> None:
    parser = argparse.ArgumentParser(description="Add a Parishishta Sukta to a Rigveda dataset.")
    parser.add_argument("--manifest", type=Path, required=True, help="JSON file containing the anchor and mantra texts.")
    parser.add_argument("--file", type=Path, default=DEFAULT_DATA_FILE, help="Target Rigveda JSON dataset.")
    parser.add_argument("--script", choices=SCRIPT_NAMES, help="Dataset script; inferred from filename when omitted.")
    parser.add_argument("--yes", action="store_true", help="Write without an interactive confirmation.")
    parser.add_argument("--dry-run", action="store_true", help="Validate and print the proposed records without writing.")
    args = parser.parse_args()

    data_path = args.file.resolve()
    manifest_path = args.manifest.resolve()
    data = load_json(data_path)
    manifest = load_json(manifest_path)
    if not isinstance(data, dict):
        raise SystemExit("Expected the target dataset to be a top-level JSON object.")
    if not isinstance(manifest, dict):
        raise SystemExit("Expected the manifest to be a JSON object.")

    anchor = str(manifest.get("after_sukta", "")).strip()
    match = re.fullmatch(r"(\d{1,2})\.(\d{1,3})", anchor)
    if not match:
        raise SystemExit('after_sukta must be a Mandala.Sukta reference, e.g. "01.085".')
    mandala, sukta = (int(match.group(1)), int(match.group(2)))
    anchor_ref = f"{mandala:02d}.{sukta:03d}"
    prefix = f"{anchor_ref}-Parishisht."
    script_name = resolve_script(data_path, args.script)

    mantras = manifest.get("mantras")
    if not isinstance(mantras, list) or not mantras:
        raise SystemExit("The manifest must contain a non-empty 'mantras' array.")

    anchor_indexes = []
    for index, (key, item) in enumerate(data.items()):
        rik_num = str(item.get("rik_num", key))
        if re.fullmatch(r"\d{2}\.\d{3}\.\d{2}", rik_num):
            if rik_num.startswith(anchor_ref + "."):
                anchor_indexes.append(index)
    if not anchor_indexes:
        raise SystemExit(f"Could not find canonical Sukta {anchor_ref} in {data_path.name}.")

    existing = [
        key for key, item in data.items()
        if str(item.get("rik_num", key)).startswith(prefix)
        or (item.get("is_parishisht") is True and item.get("parishishta_after") == anchor_ref)
    ]
    if existing:
        raise SystemExit(
            f"Parishishta {anchor_ref}-Parishisht already exists ({existing[0]}). "
            "No changes made; do not add the same group twice."
        )

    source = str(manifest.get("source", "")).strip()
    proposed: list[tuple[str, dict[str, Any]]] = []
    for number, mantra in enumerate(mantras, start=1):
        if not isinstance(mantra, dict):
            raise SystemExit(f"Mantra {number} must be a JSON object.")
        text = script_value(mantra.get("text"), script_name, f"Mantra {number} text", required=True)
        pada = script_value(mantra.get("pada_dev_acc", ""), script_name, f"Mantra {number} pada patha")
        ref = f"{prefix}{number:02d}"
        entry: dict[str, Any] = {
            "rik_num": ref,
            "ashtaka_ref": "",
            "anuvaka_ref": "",
            "text": text,
            "pada_dev_acc": pada,
            "is_parishisht": True,
            "parishishta_after": anchor_ref,
        }
        if source:
            entry["source"] = source
        if ref in data:
            raise SystemExit(f"Reference {ref} already exists. No changes made.")
        proposed.append((ref, entry))

    print(f"Target: {data_path}")
    print(f"Script: {script_name}")
    print(f"Insertion: after Sukta {anchor_ref}, before the next canonical Sukta")
    print(json.dumps(dict(proposed), ensure_ascii=False, indent=2))

    if args.dry_run:
        print("Dry run only. No files were changed.")
        return
    if not args.yes:
        answer = input("Add this Parishishta Sukta? [y/N]: ").strip().lower()
        if answer not in {"y", "yes"}:
            print("Cancelled. No files were changed.")
            return

    items = list(data.items())
    insertion_index = anchor_indexes[-1] + 1
    items[insertion_index:insertion_index] = proposed
    updated = dict(items)

    timestamp = datetime.now().strftime("%Y%m%d-%H%M%S")
    backup = data_path.with_name(f"{data_path.stem}.backup-{timestamp}{data_path.suffix}")
    shutil.copy2(data_path, backup)
    try:
        with data_path.open("w", encoding="utf-8", newline="\n") as handle:
            json.dump(updated, handle, ensure_ascii=False, indent=2)
            handle.write("\n")
    except OSError as exc:
        shutil.copy2(backup, data_path)
        raise SystemExit(f"Could not write {data_path}: {exc}. Original restored from backup.")

    print(f"Added {len(proposed)} Parishishta mantras as {prefix}01–{prefix}{len(proposed):02d}.")
    print(f"Backup: {backup}")


if __name__ == "__main__":
    main()
