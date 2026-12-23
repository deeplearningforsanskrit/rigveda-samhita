#!/usr/bin/env python3
"""Generate adjacent Pada Patha pairs in Krama order.

Usage:
  python scripts/generate_krama_patha.py rigveda.json --mandala 1 --sukta 1 --output krama-patha/mandala-01-sukta-001.json

The output is a pair-sequence draft. Pairwise Samhita sandhi is marked pending;
the source Samhita is retained for verification rather than guessing forms.
"""
import argparse
import json
from pathlib import Path


def pada_tokens(value):
    return [part for part in (value or "").replace("।", " ").replace("॥", " ").split() if part]


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("input", type=Path)
    parser.add_argument("--mandala", type=int, required=True)
    parser.add_argument("--sukta", type=int, required=True)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()

    source = json.loads(args.input.read_text(encoding="utf-8"))
    prefix = f"{args.mandala:02d}.{args.sukta:03d}."
    selected = sorted(
        (key, value) for key, value in source.items()
        if key.startswith(prefix)
        and len(key.split(".")) == 3
        and all(part.isdigit() for part in key.split("."))
        and value.get("pada_dev_acc")
    )

    result = {
        "schema_version": 1,
        "mandala": args.mandala,
        "sukta": args.sukta,
        "generation_note": (
            "Adjacent Pada Patha pairs in Krama order. Pairwise Samhita sandhi "
            "is not yet resolved; source_samhita is retained for verification. "
            "Do not present this draft as fully sandhi-correct Krama Patha."
        ),
        "mantras": {},
    }

    for mantra_id, item in selected:
        words = pada_tokens(item["pada_dev_acc"])
        pairs = [
            {
                "sequence": index + 1,
                "from_pada": index + 1,
                "to_pada": index + 2,
                "first": words[index],
                "second": words[index + 1],
                "text": words[index] + " " + words[index + 1],
                "sandhi_status": "pending",
            }
            for index in range(len(words) - 1)
        ]
        result["mantras"][mantra_id] = {
            "source_pada_patha": item["pada_dev_acc"],
            "source_samhita": item.get("samh_dev_acc", ""),
            "pairs": pairs,
        }

    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(
        json.dumps(result, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    total = sum(len(item["pairs"]) for item in result["mantras"].values())
    print(f"Generated {total} adjacent pairs across {len(result['mantras'])} mantras.")
    print(f"Wrote {args.output}")


if __name__ == "__main__":
    main()
