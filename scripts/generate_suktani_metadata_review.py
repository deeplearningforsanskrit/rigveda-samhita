#!/usr/bin/env python3
"""Build a reviewable, AI-ready Richa-metadata brief for every Suktani.

This tool does not invent Sanskrit grammar or alter app data. It resolves each
Suktani section against richa-metadata.json, groups adjacent selected mantras
with identical Daithal metadata, and writes structured inputs for composing
Anukramani-style introductions in a separately reviewed step.

Usage:
  python scripts/generate_suktani_metadata_review.py
  python scripts/generate_suktani_metadata_review.py --output /tmp/review.json
"""
from __future__ import annotations

import argparse
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SUKTAS_FILE = ROOT / "suktas.json"
METADATA_FILE = ROOT / "richa-metadata.json"
DEFAULT_OUTPUT = ROOT / "suktani-metadata-review.json"


def load_json(path: Path):
    with path.open(encoding="utf-8") as stream:
        return json.load(stream)


def canonical_key(mandala: int, sukta: int, mantra: int) -> str:
    return f"{mandala}.{sukta}.{mantra}"


def mantra_number(value):
    """Return (whole mantra number, optional ardha suffix) from 5 or '5.1'."""
    if isinstance(value, int):
        return value, None
    match = re.fullmatch(r"\s*(\d+)(?:\.(\d+))?\s*", str(value))
    if not match:
        raise ValueError(f"Unsupported mantra reference: {value!r}")
    return int(match.group(1)), match.group(2)


def metadata_for(metadata, key):
    record = metadata.get(key)
    if not record:
        return None
    return {
        "rishi": record.get("rishi", ""),
        "devata": record.get("devata", ""),
        "chhanda": record.get("chhanda", ""),
    }


def metadata_signature(record):
    return tuple(record.get(field, "") for field in ("rishi", "devata", "chhanda"))


def group_adjacent(records):
    groups = []
    for item in records:
        signature = metadata_signature(item["metadata"]) if item["metadata"] else None
        if groups:
            previous = groups[-1]
            previous_signature = (
                metadata_signature(previous["metadata"])
                if previous["metadata"] else None
            )
            if (
                signature is not None
                and signature == previous_signature
                and item["mantra_number"] == previous["_last_number"] + 1
                and item["ardha"] is None
                and previous["_last_ardha"] is None
            ):
                previous["mantras"].append(item["ref"])
                previous["to"] = item["ref"]
                previous["_last_number"] = item["mantra_number"]
                previous["_last_ardha"] = item["ardha"]
                continue

        groups.append({
            "from": item["ref"],
            "to": item["ref"],
            "mantras": [item["ref"]],
            "metadata": item["metadata"],
            "_last_number": item["mantra_number"],
            "_last_ardha": item["ardha"],
        })
    for group in groups:
        group.pop("_last_number", None)
        group.pop("_last_ardha", None)
    return groups


def resolve_section(section, metadata):
    if "mandala" not in section or "sukta" not in section:
        return {
            "source": dict(section),
            "status": "unsupported-non-rigveda-section",
            "selected_count": 0,
            "groups": [],
            "missing": [],
        }

    mandala, sukta = int(section["mandala"]), int(section["sukta"])
    if "mantras" in section:
        refs = [mantra_number(value) for value in section["mantras"]]
    else:
        prefix = f"{mandala}.{sukta}."
        discovered = sorted(
            (int(key[len(prefix):]), None)
            for key in metadata
            if key.startswith(prefix) and key[len(prefix):].isdigit()
        )
        refs = discovered

    resolved, missing = [], []
    for number, ardha in refs:
        key = canonical_key(mandala, sukta, number)
        ref = key + (f".{ardha}" if ardha is not None else "")
        record = metadata_for(metadata, key)
        item = {
            "ref": ref,
            "mantra_number": number,
            "ardha": ardha,
            "metadata": record,
        }
        resolved.append(item)
        if record is None or not all(record.values()):
            missing.append(ref)

    return {
        "source": dict(section),
        "status": "resolved" if not missing else "incomplete-metadata",
        "selected_count": len(resolved),
        "groups": group_adjacent(resolved),
        "missing": missing,
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--suktas", type=Path, default=SUKTAS_FILE)
    parser.add_argument("--metadata", type=Path, default=METADATA_FILE)
    parser.add_argument("--output", type=Path, default=DEFAULT_OUTPUT)
    args = parser.parse_args()

    suktas = load_json(args.suktas)
    metadata = load_json(args.metadata)
    report = {
        "source": "Daithal per-Richa metadata (richa-metadata.json)",
        "purpose": "Review input for composing Suktani Anukramani-style introductions.",
        "generation_policy": (
            "Do not infer or silently normalize Sanskrit forms. Compose a draft "
            "from the groups, then have a Sanskrit-knowing reviewer approve it."
        ),
        "suktas": [],
    }

    for sukta in suktas:
        sections = [
            resolve_section(section, metadata)
            for section in sukta.get("sections", [])
        ]
        report["suktas"].append({
            "id": sukta.get("id"),
            "name": sukta.get("name"),
            "slug": sukta.get("slug"),
            "preserve_existing_sukta_metadata": bool(sukta.get("showSuktaMetadata")),
            "sections": sections,
            "selected_richa_count": sum(s["selected_count"] for s in sections),
            "missing_metadata": [
                ref for section in sections for ref in section["missing"]
            ],
            "composition_prompt": (
                "Compose a concise Sanskrit Anukramani-style introduction using "
                "only the supplied section order and Rishi/Devata/Chhanda groups. "
                "Keep distinct source-sukta groups distinct where required; do "
                "not fabricate genitives, sandhi, or metre names. Return a draft "
                "and flag any grammatical choice requiring human review."
            ),
        })

    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(
        json.dumps(report, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    section_count = sum(len(s["sections"]) for s in report["suktas"])
    missing_count = sum(len(s["missing_metadata"]) for s in report["suktas"])
    print(
        f"Wrote {args.output}: {len(report['suktas'])} Suktani, "
        f"{section_count} sections, {missing_count} unresolved Richa references."
    )


if __name__ == "__main__":
    main()
