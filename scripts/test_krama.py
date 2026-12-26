#!/usr/bin/env python3
"""Generate an HTML, svara-free, Saṃhitā-derived Krama-Pāṭha draft.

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


def split_samhita_halves(text: str) -> list[str]:
    """Keep the original, svara-bearing Saṃhitā halves intact."""
    return [part for part in re.split(r"।", text or "") if part.strip()]


def normalize_for_alignment(text: str) -> tuple[str, list[int]]:
    """Return comparison characters and their offsets in the original text."""
    chars: list[str] = []
    positions: list[int] = []
    for original_pos, char in enumerate(text):
        if char in VEDIC_MARKS or char in "ऽ ऽ।॥\t\n\r":
            continue
        for item in unicodedata.normalize("NFC", char):
            chars.append(item)
            positions.append(original_pos)
    return "".join(chars), positions


def infer_ardharca_split(words: list[str], halves: list[str]) -> tuple[int | None, float]:
    if len(halves) != 2 or len(words) < 2:
        return None, 0.0
    source_left, _ = normalize_for_alignment(halves[0])
    source_right, _ = normalize_for_alignment(halves[1])
    best_split, best_score = None, -1.0
    for split in range(1, len(words)):
        left, _ = normalize_for_alignment("".join(words[:split]))
        right, _ = normalize_for_alignment("".join(words[split:]))
        score = (
            SequenceMatcher(None, left, source_left, autojunk=False).ratio()
            + SequenceMatcher(None, right, source_right, autojunk=False).ratio()
        ) / 2
        if score > best_score:
            best_split, best_score = split, score
    return best_split, best_score


def map_pada_boundaries(words: list[str], source_half: str) -> tuple[list[int], float]:
    """Map Pada boundaries to offsets in the original Saṃhitā string."""
    pada_norm, _ = normalize_for_alignment("".join(words))
    source_norm, source_positions = normalize_for_alignment(source_half)
    matcher = SequenceMatcher(None, pada_norm, source_norm, autojunk=False)
    boundary_map: dict[int, int] = {0: 0, len(pada_norm): len(source_norm)}

    for tag, a0, a1, b0, b1 in matcher.get_opcodes():
        if tag == "equal":
            for offset in range(a1 - a0 + 1):
                boundary_map[a0 + offset] = b0 + offset
        elif tag == "replace":
            span = a1 - a0
            for offset in range(span + 1):
                boundary_map[a0 + offset] = (
                    b0 if span == 0 else round(b0 + (b1 - b0) * offset / span)
                )
        elif tag == "delete":
            for offset in range(a0, a1 + 1):
                boundary_map[offset] = b0
        elif tag == "insert":
            boundary_map[a0] = b1

    normalized_offsets = [0]
    pada_offset = 0
    for word in words:
        word_norm, _ = normalize_for_alignment(word)
        pada_offset += len(word_norm)
        normalized_offsets.append(boundary_map.get(pada_offset, len(source_norm)))

    original_offsets = []
    for offset in normalized_offsets:
        if offset <= 0:
            original_offsets.append(0)
        elif offset >= len(source_positions):
            original_offsets.append(len(source_half))
        else:
            original_offsets.append(source_positions[offset])
    return original_offsets, matcher.ratio()


def clean_surface(text: str) -> str:
    return "".join(
        char for char in strip_svara(text)
        if not char.isspace() and char not in "।॥"
    )


def is_dependent_vowel_start(text: str) -> bool:
    return bool(text) and text[0] in "ािीुूृॄॅॆेैॉॊोौॢॣ"


def restore_pada_visarga(surface: str, pada: str) -> str:
    """Restore a Pada-final visarga obscured by Saṃhitā visarga sandhi."""
    pada = clean_surface(pada)
    if not pada.endswith("ः"):
        return surface
    if surface.endswith("र्"):
        return surface[:-2] + "ः"
    if surface.endswith("र"):
        return surface[:-1] + "ः"
    return surface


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
    halves = split_samhita_halves(samhita)
    split, split_score = infer_ardharca_split(words, halves)
    if split is None:
        print("Could not safely identify the two ardha-ṛcā halves; refusing to guess.", file=sys.stderr)
        return 3

    groups = ((words[:split], halves[0]), (words[split:], halves[1]))
    output_path = args.output or Path("krama-patha") / f"{mantra_id}.html"
    output_path.parent.mkdir(parents=True, exist_ok=True)
    warnings: list[str] = []
    if split_score < args.min_alignment:
        warnings.append(
            f"Ardha-ṛcā split confidence is low ({split_score:.2f}); "
            "please verify the division."
        )
    rendered_halves: list[tuple[int, list[tuple[str, list[tuple[str, str]]]]]] = []

    for half_index, (half_words, source_half) in enumerate(groups):
        boundaries, alignment = map_pada_boundaries(half_words, source_half)
        if alignment < args.min_alignment:
            warnings.append(
                f"Ardha-ṛcā {half_index + 1}: weak text alignment ({alignment:.2f}); "
                "please verify this section."
            )

        surface_words: list[str] = []
        for index, pada_word in enumerate(half_words):
            fragment = clean_surface(source_half[boundaries[index]:boundaries[index + 1]])
            # Vowel sandhi can absorb an independent initial vowel into the
            # preceding member, leaving a mātrā at this member's source start.
            if is_dependent_vowel_start(fragment):
                pada_form = clean_surface(pada_word)
                if pada_form and pada_form[0] in "अआइईउऊऋॠऌॡएऐओऔ":
                    fragment = pada_form[0] + fragment[1:]
            if not fragment:
                warnings.append(
                    f"Could not recover Pada member {index + 1} in ardha-ṛcā {half_index + 1}; "
                    "using the Pada form for this member."
                )
                fragment = clean_surface(pada_word).replace("ऽ", "")
            fragment = restore_pada_visarga(fragment, pada_word)
            surface_words.append(fragment)

        pairs = []
        for index in range(len(half_words) - 1):
            source_slice = clean_surface(
                source_half[boundaries[index]:boundaries[index + 2]]
            )
            if index == 0 or not is_dependent_vowel_start(source_slice):
                surface = source_slice
            else:
                surface = surface_words[index] + surface_words[index + 1]

            # Visarga is restored at Pada boundaries in Krama output: the
            # Saṃhitā may show र् before a voiced sound, but the Krama member
            # must retain its Pada-final ः (e.g. अग्निःपूर्वेभिः).
            first_pada = half_words[index]
            second_pada = half_words[index + 1]
            first_surface = surface_words[index]
            if clean_surface(first_pada).endswith("ः") and first_surface.endswith("र्"):
                surface = first_surface[:-2] + "ः" + surface[len(first_surface):]
            elif clean_surface(first_pada).endswith("ः") and first_surface.endswith("र"):
                surface = first_surface[:-1] + "ः" + surface[len(first_surface):]
            surface = restore_pada_visarga(surface, second_pada)

            # The special आ + इह combination is represented as ऽएह.
            if clean_surface(first_pada) == "आ" and clean_surface(second_pada).startswith("इह"):
                surface = "ऽएह"

            # If this pair ends immediately before a vowel-initial Pada,
            # the source Saṃhitā has no visible virāma at the cut. Restore
            # the complete Pada-final म् for this pair only.
            second_pada = clean_surface(half_words[index + 1])
            next_pada = half_words[index + 2] if index + 2 < len(half_words) else ""
            if (
                second_pada.endswith("म्")
                and next_pada
                and clean_surface(next_pada)[0] in "अआइईउऊऋॠऌॡएऐओऔ"
                and surface.endswith("म")
            ):
                surface += "्"

            notes: list[str] = []
            first_member = half_words[index]
            second_member_raw = half_words[index + 1]
            second_member = clean_surface(second_member_raw)

            def iti_form(surface: str) -> str:
                # Saṃhitā anusvāra at the Pada end becomes म् before इति:
                # पुरोहितं -> पुरोहितमिति; रत्नधातमं -> रत्नधातममिति.
                if surface.endswith("ं"):
                    return surface[:-1] + "मिति"
                if surface.endswith("म्"):
                    return surface[:-2] + "मिति"
                return surface + " इति"

            # Explain an avagraha-bearing Pada when it is the first member
            # of the pair. This covers e.g. पुरोहितंयज्ञस्य, but deliberately
            # does not add a redundant note to ईळेपुरोहितं.
            if "ऽ" in first_member:
                notes.append(f"{iti_form(surface_words[index])} {first_member}")

            # The final Pada of an ardha-ṛcā also retains its avagraha note:
            # e.g. रत्नधातमं -> रत्नधातममिति रत्नऽधातमम्.
            # Do not generalize this to ordinary second members.
            is_final_member = index + 1 == len(half_words) - 1
            if is_final_member and "ऽ" in second_member_raw:
                notes.append(
                    f"{iti_form(surface_words[index + 1])} {second_member_raw}"
                )

            # Special vowel-sandhi explanation for ऋ at the start of the
            # second member: ऋत्विजम् इति ऋत्विजम् -> ऋत्विजमित्यृत्विजम्.
            # Other vowel-initial members do not get a generic/redundant note.
            if second_member.startswith("ऋ"):
                after_iti = "ित्यृ" + second_member[1:]
                prefix = second_member[:-1] if second_member.endswith("म्") else second_member
                notes.append(prefix + after_iti)

            pairs.append((surface, notes))
        rendered_halves.append((half_index + 1, pairs))

    def esc(value: str) -> str:
        return html.escape(value, quote=True)

    sections = []
    for half_number, pairs in rendered_halves:
        rows = []
        for pair_number, (surface, notes) in enumerate(pairs, start=1):
            note_html = "".join(
                f'<div class="iti">{esc(note)}</div>' for note in notes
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
