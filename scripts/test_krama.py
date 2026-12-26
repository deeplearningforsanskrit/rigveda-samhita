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
import html
import json
import re
import sys
import unicodedata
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


def split_samhita_halves(text: str) -> list[list[str]]:
    """Return the original Saṃhitā surface words, keeping ardha-ṛcā separate."""
    halves = re.split(r"।", text or "")
    return [
        [strip_svara(token) for token in re.split(r"\\s+", half.strip()) if token.strip()]
        for half in halves if half.strip()
    ]


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("mantra_id", help="Mantra ID, e.g. 01.001.01")
    parser.add_argument("--input", type=Path, default=Path("rigveda.json"))
    parser.add_argument("--min-alignment", type=float, default=0.55)
    parser.add_argument("--output", type=Path, help="HTML output path (default: krama-patha/<mantra-id>.html)")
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
    samhita_halves = split_samhita_halves(samhita)
    if len(samhita_halves) != 2:
        print("Could not safely identify the two ardha-ṛcā halves; refusing to guess.", file=sys.stderr)
        return 3

    # In this source data, whitespace separates Saṃhitā pāda-words. These are
    # already the exact joined surface forms. Pair them directly; do not try
    # to align individual Devanagari characters across vowel/consonant sandhi.
    pada_halves = re.split(r"\\s*।\\s*", pada.strip())
    pada_halves = [
        [strip_svara(token) for token in re.split(r"\\s+", half.strip()) if token.strip() and token.strip() not in {"॥"}]
        for half in pada_halves if half.strip()
    ]
    if len(pada_halves) != 2:
        print("Could not safely identify the two Pada-Pāṭha ardha-ṛcā halves.", file=sys.stderr)
        return 3

    if [len(x) for x in pada_halves] != [len(x) for x in samhita_halves]:
        print(
            "Pada-Pāṭha and Saṃhitā word counts differ by ardha-ṛcā; "
            "refusing to produce potentially truncated pairs. "
            f"Pada counts={[len(x) for x in pada_halves]}, "
            f"Saṃhitā counts={[len(x) for x in samhita_halves]}",
            file=sys.stderr,
        )
        return 3

    output_path = args.output or Path("krama-patha") / f"{mantra_id}.html"
    output_path.parent.mkdir(parents=True, exist_ok=True)
    rendered_halves: list[tuple[int, list[tuple[str, list[tuple[str, str]]]]]] = []

    for half_index, (pada_words, samhita_words) in enumerate(zip(pada_halves, samhita_halves)):
        pairs = []
        for index in range(len(samhita_words) - 1):
            # The visible Krama form is taken verbatim from Saṃhitā pāda-words.
            surface = samhita_words[index] + samhita_words[index + 1]
            notes = []
            for member_index in (index, index + 1):
                member = pada_words[member_index]
                if "ऽ" in member:
                    notes.append((samhita_words[member_index], member))
            pairs.append((surface, notes))
        rendered_halves.append((half_index + 1, pairs))

    def esc(value: str) -> str:
        return html.escape(value, quote=True)

    sections = []
    for half_number, pairs in rendered_halves:
        rows = []
        for pair_number, (surface, notes) in enumerate(pairs, start=1):
            note_html = "".join(
                f'<div class="iti">{esc(member_surface)} इति {esc(member)}</div>'
                for member_surface, member in notes
            )
            rows.append(
                f'<article class="pair"><div class="number">{pair_number:02d}</div>'
                f'<div class="content"><div class="surface">{esc(surface)}</div>'
                f'{note_html}</div></article>'
            )
        sections.append(
            f'<section><h2>अर्धर्चा {half_number}</h2>'
            + ("".join(rows) if rows else '<p class="muted">No pairs in this half.</p>')
            + "</section>"
        )

    warning_html = ""
    if warnings:
        warning_html = (
            '<aside class="warnings"><strong>Review required</strong><ul>'
            + "".join(f"<li>{esc(warning)}</li>" for warning in warnings)
            + "</ul></aside>"
        )

    document = f"""<!doctype html>
<html lang="sa">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{esc(mantra_id)} — Krama Pāṭha</title>
<style>
* {{ box-sizing: border-box; }}
body {{ margin: 0; padding: 32px 18px; background: #f5f0df; color: #30291f;
       font-family: "Noto Serif Devanagari", "Noto Sans Devanagari", serif; }}
main {{ max-width: 760px; margin: 0 auto; }}
header {{ margin-bottom: 28px; border-bottom: 1px solid #c9bda4; padding-bottom: 18px; }}
h1 {{ font-size: 1.55rem; margin: 0 0 6px; }}
.subtitle {{ color: #756a58; font: 0.9rem system-ui, sans-serif; }}
section {{ margin: 26px 0; }}
h2 {{ font-size: 1.05rem; color: #76613d; border-bottom: 1px solid #d8cdb8; padding-bottom: 8px; }}
.pair {{ display: grid; grid-template-columns: 2.2rem 1fr; gap: 12px; padding: 13px 10px; border-bottom: 1px solid #e2d9c8; }}
.number {{ color: #9b8c72; font: 0.85rem system-ui, sans-serif; padding-top: 5px; }}
.surface {{ font-size: clamp(1.3rem, 4vw, 1.75rem); line-height: 1.8; overflow-wrap: anywhere; }}
.iti {{ color: #786b57; font-size: 1.02rem; line-height: 1.7; margin-top: 2px; }}
.warnings {{ background: #fff3d9; border: 1px solid #d9bd7a; border-radius: 8px; padding: 12px 16px; font: 0.9rem system-ui, sans-serif; }}
.warnings ul {{ margin-bottom: 0; }}
footer {{ margin-top: 34px; color: #827764; font: 0.82rem system-ui, sans-serif; }}
@media print {{ body {{ background: white; padding: 0; }} .pair {{ break-inside: avoid; }} }}
</style>
</head>
<body><main>
<header><h1>{esc(mantra_id)} — क्रमपाठ</h1>
<div class="subtitle">Krama Pāṭha · svara removed · original Saṃhitā sandhi preserved</div></header>
{warning_html}
{''.join(sections)}
<footer>Pair forms are extracted from the original Saṃhitā field. The source JSON is not modified.</footer>
</main></body></html>
"""
    output_path.write_text(document, encoding="utf-8")
    print(f"HTML report: {output_path.resolve()}")
    if warnings:
        print(f"Review warnings: {len(warnings)} (shown in the HTML report)", file=sys.stderr)

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
