#!/usr/bin/env python3
"""Generate an HTML, svara-free, Saṃhitā-derived Krama-Pāṭha draft.

Usage:
  python scripts/test_krama.py 01.001.01
  python scripts/test_krama.py 1.1.1 --input rigveda.json

The Saṃhitā text is never regenerated. Pada members are aligned sequentially
to the original Saṃhitā using boundary-Sandhi variants, and adjacent pairs are
extracted from that source. Inspect flagged/odd outputs.
"""
from __future__ import annotations

import argparse
import html
import json
import re
import sys
import unicodedata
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


DEPENDENT_VOWELS = {
    "ा": "आ", "ि": "इ", "ी": "ई", "ु": "उ", "ू": "ऊ",
    "ृ": "ऋ", "ॄ": "ॠ", "ॢ": "ऌ", "ॣ": "ॡ",
    "े": "ए", "ै": "ऐ", "ो": "ओ", "ौ": "औ",
}


def normalize_for_alignment(text: str, *, pada: bool = False) -> tuple[str, list[int]]:
    """Remove svaras/separators without changing Devanagari vowel spelling."""
    chars: list[str] = []
    positions: list[int] = []
    for original_pos, char in enumerate(text):
        if char in VEDIC_MARKS or char in "ऽ ।॥\\t\\n\\r":
            continue
        chars.append(char)
        positions.append(original_pos)
    # Keep a Pada-final virāma: boundary variants need to distinguish
    # म्/न् from their Saṃhitā outcomes म/ं/ँ.
    return "".join(chars), positions


def levenshtein_distance(left: str, right: str) -> int:
    """Exact edit distance for comparing a Pada with a source segment."""
    previous = list(range(len(right) + 1))
    for i, left_char in enumerate(left, start=1):
        current = [i]
        for j, right_char in enumerate(right, start=1):
            current.append(min(
                previous[j - 1] + (left_char != right_char),
                previous[j] + 1,
                current[j - 1] + 1,
            ))
        previous = current
    return previous[-1]


INDEPENDENT_TO_DEPENDENT = {
    "इ": "ि", "ई": "ी", "उ": "ु", "ऊ": "ू", "ऋ": "ृ",
    "ॠ": "ॄ", "ऌ": "ॢ", "ॡ": "ॣ", "ए": "े", "ऐ": "ै",
    "ओ": "ो", "औ": "ौ",
}


def pada_variants(
    word: str, previous_word: str = "", next_word: str = ""
) -> set[str]:
    """Return composable, general boundary-Sandhi spellings for alignment."""
    base, _ = normalize_for_alignment(word, pada=True)
    forms = {base}

    # Independent vowels may be represented by mātrās after vowel Sandhi.
    if base and base[0] in INDEPENDENT_TO_DEPENDENT:
        forms.add(INDEPENDENT_TO_DEPENDENT[base[0]] + base[1:])

    # Visarga before ह: पुरःऽहितम् -> पुरोहितम्. Apply this before final
    # consonant variants so both transformations can occur in one member.
    forms.update(value.replace("ःह", "ोह") for value in tuple(forms))

    # Pada-final visarga outcomes in Saṃhitā.
    for form in tuple(forms):
        if form.endswith("ः"):
            stem = form[:-1]
            forms.update(stem + ending for ending in ("र्", "र", "ो", "ओ", ""))

    # Pada-final म्/न् outcomes, including nasalization before a vowel.
    for form in tuple(forms):
        if form.endswith("म्"):
            stem = form[:-2]
            forms.update(stem + ending for ending in ("म", "ं"))
        if form.endswith("न्"):
            stem = form[:-2]
            forms.update(stem + ending for ending in ("न", "ं", "ँ"))

    # General आ + इ/ई Sandhi; the first Pada may have no source span.
    previous, _ = normalize_for_alignment(previous_word, pada=True)
    following, _ = normalize_for_alignment(next_word, pada=True)
    if base == "आ" and following.startswith(("इ", "ई")):
        forms.add("")
    if previous == "आ" and base.startswith("इ"):
        forms.add("ए" + base[1:])
    if previous == "आ" and base.startswith("ई"):
        forms.add("ऐ" + base[1:])
    return forms

def align_padas_to_source(
    words: list[str], source_half: str
) -> tuple[list[int], float] | None:
    """Align members in order, permitting Sandhi only at Pada boundaries."""
    source_text, source_positions = normalize_for_alignment(source_half)
    variants_by_word = [
        pada_variants(
            word,
            words[index - 1] if index else "",
            words[index + 1] if index + 1 < len(words) else "",
        )
        for index, word in enumerate(words)
    ]
    source_length = len(source_text)
    infinity = float("inf")
    costs = [[infinity] * (source_length + 1) for _ in range(len(words) + 1)]
    previous_starts: list[list[int | None]] = [
        [None] * (source_length + 1) for _ in range(len(words) + 1)
    ]
    costs[0][0] = 0.0

    for word_index, variants in enumerate(variants_by_word, start=1):
        minimum_length = min(map(len, variants))
        maximum_length = max(map(len, variants))
        for source_start in range(source_length + 1):
            prior_cost = costs[word_index - 1][source_start]
            if prior_cost == infinity:
                continue
            first_end = max(0, source_start + minimum_length - 2)
            last_end = min(source_length, source_start + maximum_length + 2)
            for source_end in range(first_end, last_end + 1):
                segment = source_text[source_start:source_end]
                candidate_cost = min(
                    levenshtein_distance(variant, segment)
                    + 0.03 * abs(len(variant) - len(segment))
                    for variant in variants
                )
                candidate = prior_cost + candidate_cost
                if candidate < costs[word_index][source_end]:
                    costs[word_index][source_end] = candidate
                    previous_starts[word_index][source_end] = source_start

    total_cost = costs[len(words)][source_length]
    # Do not silently accept approximate token matches. If the known
    # boundary-Sandhi variants cannot account for every source character,
    # stop and ask for the missing general rule rather than guess boundaries.
    if total_cost == infinity or total_cost > 1e-9:
        return None
    normalized_boundaries = [source_length]
    source_end = source_length
    for word_index in range(len(words), 0, -1):
        source_start = previous_starts[word_index][source_end]
        if source_start is None:
            return None
        normalized_boundaries.append(source_start)
        source_end = source_start
    normalized_boundaries.reverse()

    original_boundaries: list[int] = []
    for offset in normalized_boundaries:
        if offset <= 0:
            original_boundaries.append(0)
        elif offset >= len(source_positions):
            original_boundaries.append(len(source_half))
        else:
            original_boundaries.append(source_positions[offset])

    confidence = max(0.0, 1.0 - total_cost / max(1, len(source_text)))
    return original_boundaries, confidence


def infer_ardharca_split(
    words: list[str], halves: list[str]
) -> tuple[int | None, float]:
    """Find the Pada split whose two token alignments best fit the halves."""
    if len(halves) != 2 or len(words) < 2:
        return None, 0.0

    left_source_length = len(normalize_for_alignment(halves[0])[0])
    right_source_length = len(normalize_for_alignment(halves[1])[0])
    best_split: int | None = None
    best_cost = float("inf")
    best_confidence = 0.0

    for split in range(1, len(words)):
        left = align_padas_to_source(words[:split], halves[0])
        right = align_padas_to_source(words[split:], halves[1])
        if left is None or right is None:
            continue

        left_pada_length = sum(
            len(normalize_for_alignment(word, pada=True)[0])
            for word in words[:split]
        )
        right_pada_length = sum(
            len(normalize_for_alignment(word, pada=True)[0])
            for word in words[split:]
        )
        left_denominator = max(1, left_source_length + left_pada_length)
        right_denominator = max(1, right_source_length + right_pada_length)
        total_cost = (
            (1.0 - left[1]) * left_denominator
            + (1.0 - right[1]) * right_denominator
        )
        total_denominator = left_denominator + right_denominator
        confidence = max(0.0, 1.0 - total_cost / total_denominator)

        if total_cost < best_cost:
            best_split = split
            best_cost = total_cost
            best_confidence = confidence

    return best_split, best_confidence

def map_pada_boundaries(
    words: list[str], source_half: str
) -> tuple[list[int], float] | None:
    return align_padas_to_source(words, source_half)


def attach_boundary_marks(source_half: str, boundaries: list[int]) -> list[int]:
    """Keep virāma and nasal marks with the preceding source member."""
    adjusted = list(boundaries)
    for index in range(1, len(adjusted) - 1):
        position = adjusted[index]
        while position < len(source_half) and (
            source_half[position] in "्ंँ"
            or source_half[position] in VEDIC_MARKS
        ):
            position += 1
        adjusted[index] = position
    return adjusted

def clean_surface(text: str) -> str:
    return "".join(
        char for char in strip_svara(text)
        if not char.isspace() and char not in "।॥"
    )


def is_dependent_vowel_start(text: str) -> bool:
    return bool(text) and text[0] in DEPENDENT_VOWELS


def is_vowel_initial(text: str) -> bool:
    return bool(text) and text[0] in "अआइईउऊऋॠऌॡएऐओऔ"


def reconstruct_initial_vowel(surface: str, pada: str) -> str:
    """Restore an independent vowel absorbed as a source mātrā."""
    if not is_dependent_vowel_start(surface):
        return surface
    pada_form = clean_surface(pada)
    vowel = DEPENDENT_VOWELS.get(surface[0])
    if vowel and pada_form.startswith(vowel):
        return vowel + surface[1:]
    return surface


def enforce_first_member_initial(
    surface: str, first_pada: str
) -> str:
    """Keep a multi-character first Pada member anchored to its Pada initial.

    A single-character Pada member is exempt because its only character may
    undergo Sandhi with the following member (e.g. आ + इह -> ऽएह).
    """
    pada_form = clean_surface(first_pada)
    if len(pada_form) <= 1 or not surface:
        return surface
    if surface[0] == pada_form[0]:
        return surface

    # The currently modelled cross-boundary coalescence is आ + इ/ई ->
    # ए/ऐ. Restore the Pada initial only for those known transformations.
    known_vowel_coalescence = (
        (pada_form.startswith("इ") and surface.startswith("ए"))
        or (pada_form.startswith("ई") and surface.startswith("ऐ"))
    )
    if known_vowel_coalescence:
        return pada_form[0] + surface[1:]
    return surface


def restore_pada_ending(
    surface: str, member_fragment: str, pada: str
) -> str:
    """Make a Krama pair end in the exact Pada-Pāṭha form.

    The pair's interior remains the original Saṃhitā spelling. Only the
    final orthographic outcome of its second member is restored.
    """
    fragment = clean_surface(member_fragment)
    pada_form = clean_surface(pada)
    if not fragment or not pada_form:
        return surface

    # Pada-final visarga changed by Saṃhitā visarga Sandhi.
    if pada_form.endswith("ः"):
        for source_ending in ("र्", "र", "ो", "ौ"):
            if fragment.endswith(source_ending) and surface.endswith(source_ending):
                return surface[:-len(source_ending)] + "ः"

    # Pada-final म् before a following consonant/vowel may be written as म
    # or ं in the Saṃhitā text. The Krama member must retain the Pada ending.
    if pada_form.endswith("म्"):
        for source_ending in ("म", "ं"):
            if fragment.endswith(source_ending) and surface.endswith(source_ending):
                return surface[:-len(source_ending)] + "म्"

    # Pada-final न् may be nasalized in Saṃhitā as chandrabindu on the
    # preceding vowel, e.g. देवान् -> देवाँ. Restore न् at the pair end.
    if pada_form.endswith("न्") and fragment.endswith("ँ") and surface.endswith("ँ"):
        return surface[:-1] + "न्"

    return surface


def iti_form(surface: str) -> str:
    if surface.endswith("ं"):
        return surface[:-1] + "मिति"
    if surface.endswith("म्"):
        return surface[:-2] + "मिति"
    return surface + " इति"

def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("mantra_id", help="Mantra ID, e.g. 01.001.01")
    parser.add_argument("--input", type=Path, default=Path("rigveda.json"))
    parser.add_argument("--min-alignment", type=float, default=0.55)
    parser.add_argument(
        "--review-threshold", type=float, default=0.90,
        help="Flag pairs below this Sandhi-confidence threshold (default: 0.90).",
    )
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

    if not 0.0 <= args.review_threshold <= 1.0:
        parser.error("--review-threshold must be between 0 and 1")

    groups = ((words[:split], halves[0]), (words[split:], halves[1]))
    output_path = args.output or Path("krama-patha") / f"{mantra_id}.html"
    output_path.parent.mkdir(parents=True, exist_ok=True)
    warnings: list[str] = []
    if split_score < args.min_alignment:
        warnings.append(
            f"Ardha-ṛcā split confidence is low ({split_score:.2f}); "
            "please verify the division."
        )
    rendered_halves: list[tuple[int, float, list[tuple[str, list[tuple[str, str]], float, str | None]]]] = []

    for half_index, (half_words, source_half) in enumerate(groups):
        alignment_result = map_pada_boundaries(half_words, source_half)
        if alignment_result is None:
            warnings.append(
                f"Ardha-ṛcā {half_index + 1}: could not align every Pada member; "
                "this section was not generated."
            )
            continue
        boundaries, alignment = alignment_result
        boundaries = attach_boundary_marks(source_half, boundaries)
        if alignment < args.min_alignment:
            warnings.append(
                f"Ardha-ṛcā {half_index + 1}: weak token alignment ({alignment:.2f}); "
                "please verify this section."
            )

        pairs: list[tuple[str, list[tuple[str, str]], float, str | None]] = []
        for index in range(len(half_words) - 1):
            source_slice = source_half[boundaries[index]:boundaries[index + 2]]
            surface = clean_surface(source_slice)
            surface = reconstruct_initial_vowel(surface, half_words[index])
            surface = enforce_first_member_initial(
                surface, half_words[index]
            )

            second_fragment = source_half[
                boundaries[index + 1]:boundaries[index + 2]
            ]
            second_pada = clean_surface(half_words[index + 1])
            surface = restore_pada_ending(
                surface, second_fragment, half_words[index + 1]
            )

            # A Pada member with no independent Saṃhitā span is aligned, but
            # its Krama boundary form cannot be inferred safely from alignment
            # alone. Keep the source-derived surface visible and flag it.
            sandhi_confidence = 1.0
            review_reason: str | None = None
            first_pada_form = clean_surface(half_words[index])
            if (
                len(first_pada_form) > 1
                and surface
                and surface[0] != first_pada_form[0]
            ):
                sandhi_confidence = 0.0
                review_reason = (
                    "The Krama pair initial does not match the first Pada "
                    "member; the mismatch is not a recognised single-character "
                    "Pada Sandhi exception."
                )
            if not clean_surface(second_fragment) and is_vowel_initial(second_pada):

                sandhi_confidence = 0.0
                review_reason = (
                    "This vowel-initial Pada member has no independent "
                    "Saṃhitā span; its Krama form needs traditional verification."
                )

            # General आ + इ/ई vowel-Sandhi representation, not a mantra exception.
            first_pada = clean_surface(half_words[index])
            if (
                first_pada == "आ"
                and second_pada.startswith(("इ", "ई"))
                and surface.startswith(("ए", "ऐ"))
            ):
                surface = "ऽ" + surface

            notes: list[str] = []
            first_member = half_words[index]
            second_member_raw = half_words[index + 1]
            second_member = clean_surface(second_member_raw)

            first_member_surface = reconstruct_initial_vowel(
                clean_surface(source_half[boundaries[index]:boundaries[index + 1]]),
                first_member,
            )
            second_member_surface = reconstruct_initial_vowel(
                clean_surface(second_fragment), second_member_raw
            )

            if "ऽ" in first_member:
                notes.append(f"{iti_form(first_member_surface)} {first_member}")

            is_final_member = index + 1 == len(half_words) - 1
            if is_final_member and "ऽ" in second_member_raw:
                notes.append(
                    f"{iti_form(second_member_surface)} {second_member_raw}"
                )

            if second_member.startswith("ऋ"):
                base = second_member
                if base.endswith("म्"):
                    base = base[:-2] + "म"
                notes.append(base + "ित्यृ" + second_member[1:])

            pairs.append((surface, notes, sandhi_confidence, review_reason))
        rendered_halves.append((half_index + 1, alignment, pairs))

    def esc(value: str) -> str:
        return html.escape(value, quote=True)

    sections = []
    for half_number, half_alignment, pairs in rendered_halves:
        rows = []
        for pair_number, (surface, notes, sandhi_confidence, review_reason) in enumerate(pairs, start=1):
            note_html = "".join(
                f'<div class="iti">{esc(note)}</div>' for note in notes
            )
            review_html = (
                f'<div class="review">Needs review · Alignment confidence '
                f'{half_alignment:.0%} · Sandhi confidence '
                f'{sandhi_confidence:.0%}: {esc(review_reason)}</div>'
                if review_reason else
                f'<div class="confidence">Alignment: {half_alignment:.0%} · '
                f'Sandhi: {sandhi_confidence:.0%}</div>'
            )
            status = "needs-review" if sandhi_confidence < args.review_threshold else "generated"
            rows.append(
                f'<article class="pair {status}" '
                f'data-alignment-confidence="{half_alignment:.2f}" '
                f'data-sandhi-confidence="{sandhi_confidence:.2f}" '
                f'data-status="{status}">'
                f'<div class="number">{pair_number:02d}</div>'
                f'<div class="content"><div class="surface">{esc(surface)}</div>'
                f'{note_html}{review_html}</div></article>'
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
.confidence {{ color: #8a806e; font: 0.72rem system-ui, sans-serif; margin-top: 5px; }}
.review {{ color: #8a4b16; background: #fff3d9; border-left: 3px solid #d9a441; padding: 6px 9px; margin-top: 7px; font: 0.78rem/1.5 system-ui, sans-serif; }}
.needs-review {{ background: #fffaf0; }}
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
