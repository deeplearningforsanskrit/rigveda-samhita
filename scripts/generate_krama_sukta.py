#!/usr/bin/env python3
"""Generate an HTML Krama Pāṭha report for a Rigveda sukta.

Usage:
  python -m pip install -r requirements-krama.txt
  python scripts/generate_krama_sukta.py 01.001

All returned forms and their sūtra/process descriptions are displayed. The
script does not silently choose a candidate or modify the original Saṃhitā.
"""
from __future__ import annotations

import argparse
import difflib
import html
import json
import re
from pathlib import Path

from sandhi import Sandhi

VEDIC_MARKS = {chr(c) for c in (0x0951, 0x0952, *range(0x1CD0, 0x1CF4))}


def strip_svara(value: str) -> str:
    return "".join(c for c in value if c not in VEDIC_MARKS)


def parse_pada_words(value: str) -> list[str]:
    # Keep the source svaras for display. Sandhi inputs are stripped separately.
    return [
        token.strip().rstrip("।॥")
        for token in re.split(r"[\s।॥]+", value or "")
        if token.strip().rstrip("।॥")
    ]


def alignment_form(value: str) -> str:
    value = strip_svara(value)
    return re.sub(r"[\s।॥ऽ]", "", value).replace("ं", "म").replace("ँ", "म")


def split_ardha_richas(words: list[str], samhita: str) -> list[tuple[list[str], float]]:
    """Align Pada words to Saṃhitā half-lines marked by danda punctuation."""
    segments = [s.strip() for s in re.split(r"[।॥]+", samhita) if s.strip()]
    if not segments:
        raise ValueError("Could not find ardha-ṛcā separators in samh_dev_acc.")
    if len(words) < len(segments):
        raise ValueError(
            f"Cannot align {len(words)} Pada words to {len(segments)} Saṃhitā halves."
        )

    # Dynamic programming: find the contiguous Pada groups whose concatenated
    # spellings most closely match each Saṃhitā half after svara/punctuation
    # normalization. This uses the original Saṃhitā danda as the boundary
    # authority; it does not infer boundaries from word counts.
    dp: dict[tuple[int, int], tuple[float, list[tuple[int, int, float]]]] = {
        (0, 0): (0.0, [])
    }
    n, m = len(words), len(segments)
    for seg_index, segment in enumerate(segments):
        next_states = {}
        target = alignment_form(segment)
        for (start, used), (cost, path) in dp.items():
            if used != seg_index:
                continue
            max_end = n - (m - seg_index - 1)
            for end in range(start + 1, max_end + 1):
                candidate = alignment_form("".join(words[start:end]))
                similarity = difflib.SequenceMatcher(
                    None, candidate, target, autojunk=False
                ).ratio()
                key = (end, seg_index + 1)
                proposal = (cost + (1.0 - similarity), path + [(start, end, similarity)])
                if key not in next_states or proposal[0] < next_states[key][0]:
                    next_states[key] = proposal
        dp = {**dp, **next_states}

    best = dp.get((n, m))
    if best is None:
        raise ValueError("Could not align Pada words with Saṃhitā ardha-ṛcā segments.")
    parts = best[1]
    weak = [(i + 1, score) for i, (_, _, score) in enumerate(parts) if score < 0.58]
    if weak:
        details = ", ".join(f"half {i}: {score:.2f}" for i, score in weak)
        raise ValueError(
            "Ardha-ṛcā alignment is uncertain (" + details +
            "). Refusing to guess boundaries; inspect samh_dev_acc and pada_dev_acc."
        )
    return [(words[a:b], score) for a, b, score in parts]



def raw_ardha_segments(samhita: str) -> list[str]:
    """Return original half-line text, retaining svaras and internal spacing."""
    return [part for part in re.split(r"[।॥]+", samhita) if part.strip()]


def merge_svara_marks(compact_text: str, accented_text: str) -> str:
    """Transfer svara marks missing from compact reader text without changing it.

    The compact reader field supplies the exact joined spelling and avagraha;
    samh_dev_acc supplies the fully accented spelling. Their normalized
    character streams must match before any marks are transferred.
    """
    compact_form, compact_offsets = _source_alignment(compact_text)
    accented_form, accented_offsets = _source_alignment(accented_text)
    if not compact_form or compact_form != accented_form:
        return compact_text

    insertions: list[tuple[int, str]] = []
    for compact_pos, accented_pos in zip(compact_offsets, accented_offsets):
        source_marks = []
        cursor = accented_pos + 1
        while cursor < len(accented_text) and accented_text[cursor] in VEDIC_MARKS:
            source_marks.append(accented_text[cursor])
            cursor += 1
        if not source_marks:
            continue

        existing_marks = []
        cursor = compact_pos + 1
        while cursor < len(compact_text) and compact_text[cursor] in VEDIC_MARKS:
            existing_marks.append(compact_text[cursor])
            cursor += 1
        missing = "".join(mark for mark in source_marks if mark not in existing_marks)
        if missing:
            insertions.append((cursor, missing))

    for position, marks in reversed(insertions):
        compact_text = compact_text[:position] + marks + compact_text[position:]
    return compact_text





def _source_alignment(value: str) -> tuple[str, list[int]]:
    """Normalize source text while retaining an index back to each raw character."""
    normalized = []
    raw_offsets = []
    for index, char in enumerate(value):
        if char in VEDIC_MARKS or char in " \t\r\n।॥ऽ":
            continue
        if char in ("ँ", "ं"):
            char = "म"
        normalized.append(char)
        raw_offsets.append(index)
    return "".join(normalized), raw_offsets


def _map_alignment_boundary(
    matcher: difflib.SequenceMatcher, boundary: int, source_length: int
) -> int:
    """Map a Pada-stream boundary to source, rejecting weak guesses."""
    if boundary == 0:
        return 0
    if boundary == len(matcher.a):
        return source_length

    blocks = matcher.get_matching_blocks()
    for block in blocks:
        if block.a <= boundary <= block.a + block.size:
            return block.b + boundary - block.a

    left_blocks = [b for b in blocks if b.size and b.a + b.size < boundary]
    right_blocks = [b for b in blocks if b.size and b.a > boundary]
    if not left_blocks or not right_blocks:
        raise ValueError("Pada boundary is not anchored by matching Saṃhitā text.")
    left = max(left_blocks, key=lambda b: b.a + b.size)
    right = min(right_blocks, key=lambda b: b.a)
    if boundary - (left.a + left.size) > 3 or right.a - boundary > 3:
        raise ValueError("Pada boundary falls inside an uncertain Saṃhitā alignment.")
    left_source = left.b + left.size
    right_source = right.b
    if right_source < left_source or right_source - left_source > 4:
        raise ValueError("Saṃhitā boundary has an ambiguous source span.")
    return (left_source + right_source) // 2


def _restore_external_pada_ending(
    surface: str,
    source_member: str,
    pada_member: str,
    comparison_member: str | None = None,
) -> str:
    """Restore the second Pada's own ending after external right-boundary Sandhi.

    The resolved comparison form can account for internal avagraha, while the
    original Pada supplies the svara-bearing suffix to restore. Normalization
    treats anusvāra/chandrabindu as म for matching, but if that matched raw
    character differs from the Pada consonant, include it in the replacement.
    """
    source_form, source_offsets = _source_alignment(source_member)
    comparison_form, _ = _source_alignment(comparison_member or pada_member)
    pada_form, pada_offsets = _source_alignment(pada_member)
    if not source_form or not comparison_form or not pada_form:
        return surface

    common = 0
    while (
        common < min(len(source_form), len(comparison_form))
        and source_form[common] == comparison_form[common]
    ):
        common += 1
    if common and source_member[source_offsets[common - 1]] != (
        (comparison_member or pada_member)[
            _source_alignment(comparison_member or pada_member)[1][common - 1]
        ]
    ):
        common -= 1

    required = max(2, int(0.60 * min(len(source_form), len(comparison_form)) + 0.999))
    if common < required:
        return surface

    comparison_suffix_length = len(comparison_form) - common
    pada_suffix_start = len(pada_form) - comparison_suffix_length
    if pada_suffix_start < 0 or pada_suffix_start >= len(pada_offsets):
        return surface
    pada_raw_start = pada_offsets[pada_suffix_start]

    pada_suffix = pada_member[pada_raw_start:]
    if not pada_suffix:
        return surface

    # Compare the segmental ending rather than raw Unicode suffixes: Vedic
    # svara marks may occur between the final consonant and the slice edge.
    # Also handle complete external deletion of a final sound (e.g. म्),
    # where the observed Saṃhitā is only a prefix of the Pada's resolved form.
    source_surface_form, source_surface_offsets = _source_alignment(surface)
    source_segmental_suffix = source_form[common:]
    if source_segmental_suffix and source_surface_form.endswith(source_segmental_suffix):
        cut_index = len(source_surface_form) - len(source_segmental_suffix)
        raw_cut = (
            source_surface_offsets[cut_index]
            if cut_index < len(source_surface_offsets) else len(surface)
        )
        # The Pada-Pāṭha suffix is authoritative at the Krama unit's
        # right edge, including its svara marks. Do not transplant the
        # Saṃhitā's external-Sandhi vowel/svara onto the restored ending.
        restored_suffix = pada_suffix
        return surface[:raw_cut] + restored_suffix

    if not source_segmental_suffix and source_form == comparison_form[:len(source_form)]:
        # The external Sandhi has deleted the Pada's remaining segmental tail.
        # Append the complete Pada-Pāṭha suffix, including its svara marks.
        return surface + pada_suffix
    return surface

def _restore_initial_pada_prefix(surface: str, pada_member: str) -> str:
    """Reconcile the Krama unit's left edge with its first Pada.

    Match the first Pada against the beginning of the complete surface while
    ignoring svara marks. This handles both an extra preceding consonant
    carried across the boundary and an initial Pada sound absorbed by Sandhi.
    """
    pada_form, pada_offsets = _source_alignment(pada_member)
    surface_form, surface_offsets = _source_alignment(surface)
    if len(pada_form) < 3 or len(surface_form) < 3:
        return surface

    # An initial independent vowel can be fused with a preceding Pada's
    # final consonant in Saṃhitā. In that case the source begins with a
    # consonant plus the vowel's dependent sign (e.g. री + ...), so ordinary
    # character alignment cannot see the Pada's independent initial vowel.
    independent_to_dependent = {
        "आ": "ा", "इ": "ि", "ई": "ी", "उ": "ु", "ऊ": "ू",
        "ऋ": "ृ", "ॠ": "ॄ", "ऌ": "ॢ", "ए": "े", "ऐ": "ै",
        "ओ": "ो", "औ": "ौ",
    }
    initial_vowel = pada_member[0]
    dependent_vowel = independent_to_dependent.get(initial_vowel)
    if (
        dependent_vowel
        and len(surface) >= 2
        and 0x0915 <= ord(surface[0]) <= 0x0939
        and surface[1] == dependent_vowel
    ):
        # Replace the preceding Pada's consonant + dependent vowel with the
        # first Pada's original independent vowel. Keep any accent marks
        # immediately following that fused vowel.
        cursor = 2
        while cursor < len(surface) and surface[cursor] in VEDIC_MARKS:
            cursor += 1
        return initial_vowel + surface[2:cursor] + surface[cursor:]

    matcher = difflib.SequenceMatcher(None, pada_form, surface_form, autojunk=False)
    blocks = [b for b in matcher.get_matching_blocks() if b.size >= 3]
    # Only trust a block anchored close to the start of either stream.
    candidates = [
        b for b in blocks
        if b.a <= 2 and b.b <= 2 and
        (b.a <= 1 or b.b <= 1)
    ]
    if not candidates:
        return surface
    block = max(candidates, key=lambda b: (b.size, -b.a, -b.b))
    if block.a == 0 and block.b == 0:
        return surface

    # Remove any source-only material before the Pada's initial matching
    # sequence; this is the consonant incorrectly carried into the new unit.
    raw_cut = surface_offsets[block.b] if block.b < len(surface_offsets) else len(surface)
    if block.a == 0 and block.b > 0:
        return surface[raw_cut:]

    # Restore Pada characters missing before the matched source sequence.
    if block.b == 0 and block.a > 0:
        raw_prefix_end = pada_offsets[block.a] if block.a < len(pada_offsets) else len(pada_member)
        original_prefix = pada_member[:raw_prefix_end]
        # Retain any svara marks already attached to the source's first sound.
        source_marks = "".join(ch for ch in surface[:1] if ch in VEDIC_MARKS)
        return original_prefix + source_marks + surface
    return surface


def _restore_final_pada_ending_from_surface(surface: str, pada_member: str) -> str:
    """Restore the final Pada's complete original suffix at a Krama right edge.

    The final Pada's initial independent vowel may be fused with the preceding
    Pada's final consonant in Saṃhitā (e.g. ऋषिभिः + ईड्यः -> ऋषिभिरीड्यो).
    In that case, locate the Pada using its dependent-vowel surface spelling,
    but use the original Pada offsets and text for the suffix replacement.
    """
    pada_form, pada_offsets = _source_alignment(pada_member)
    surface_form, surface_offsets = _source_alignment(surface)
    if len(pada_form) < 3 or not surface_form:
        return surface

    independent_to_dependent = {
        "आ": "ा", "इ": "ि", "ई": "ी", "उ": "ु", "ऊ": "ू",
        "ऋ": "ृ", "ॠ": "ॄ", "ऌ": "ॢ", "ए": "े", "ऐ": "ै",
        "ओ": "ो", "औ": "ौ",
    }
    dependent_initial = independent_to_dependent.get(pada_form[0])
    anchor_forms = [pada_form]
    if dependent_initial:
        anchor_forms.append(dependent_initial + pada_form[1:])

    consonants = set("कखगघङचछजझञटठडढणतथदधनपफबभमयरलवशषसहळ")
    for anchor_form in anchor_forms:
        for anchor_length in range(
            min(len(anchor_form), len(surface_form)), 2, -1
        ):
            anchor = anchor_form[:anchor_length]
            position = surface_form.rfind(anchor)
            if position < 0 or position + anchor_length < len(surface_form) - 2:
                continue

            # A dependent-vowel anchor represents the first vowel of this
            # Pada only when it is attached to a consonant from the preceding
            # Pada. Keep that consonant as part of the internal Saṃhitā join.
            if anchor_form != pada_form:
                if (
                    position == 0
                    or surface_form[position - 1] not in consonants
                    or surface_form[position] != dependent_initial
                ):
                    continue

            if anchor_length >= len(pada_offsets):
                return surface
            raw_cut = (
                surface_offsets[position + anchor_length]
                if position + anchor_length < len(surface_offsets)
                else len(surface)
            )
            pada_raw_start = pada_offsets[anchor_length]
            restored_suffix = pada_member[pada_raw_start:]
            if not strip_svara(restored_suffix):
                return surface
            return surface[:raw_cut] + restored_suffix
    return surface


def source_pair_surface(
    engine: Sandhi,
    half_words: list[str],
    source_half: str,
    pair_index: int,
    pair_end_index: int | None = None,
) -> str:
    """Extract a pair using Sandhi-aware boundaries and original source text.

    Sandhi candidates locate word boundaries, including vowel coalescence at
    the left edge of a pair. The candidate is never printed: the displayed
    pair remains a slice of the original Saṃhitā, with only an externally
    absorbed initial vowel restored from its Pada spelling.
    """
    pair_end_index = pair_end_index if pair_end_index is not None else pair_index + 2
    if pair_index < 0 or pair_end_index > len(half_words) or pair_end_index <= pair_index + 1:
        raise ValueError("Invalid Pada window for Krama extraction.")

    pada_stream = "".join(alignment_form(word) for word in half_words)
    source_stream, raw_offsets = _source_alignment(source_half)
    matcher = difflib.SequenceMatcher(
        None, pada_stream, source_stream, autojunk=False
    )
    if matcher.ratio() < 0.58:
        raise ValueError(
            f"Pada/Saṃhitā character alignment is weak ({matcher.ratio():.2f})."
        )

    pada_boundaries = [0]
    for word in half_words:
        pada_boundaries.append(pada_boundaries[-1] + len(alignment_form(word)))

    def fallback_boundary(word_boundary: int) -> int:
        return _map_alignment_boundary(
            matcher, pada_boundaries[word_boundary], len(source_stream)
        )

    # Character alignment supplies only a fallback/position hint. Whenever
    # the Sandhi engine can explain a boundary in the source, prefer it.
    boundaries = [0] * (len(half_words) + 1)
    boundaries[0] = 0
    boundaries[-1] = len(source_stream)
    repairs: dict[int, dict[str, object]] = {}

    for boundary_index in range(1, len(half_words)):
        try:
            fallback = fallback_boundary(boundary_index)
        except ValueError:
            fallback = None
        options = sandhi_boundary_options(
            engine,
            half_words[boundary_index - 1],
            half_words[boundary_index],
            source_stream,
            fallback,
        )
        if options:
            chosen = max(
                options,
                key=lambda option: (
                    float(option["score"]),
                    -abs(int(option["cut"]) - fallback)
                    if fallback is not None else 0,
                ),
            )
            boundaries[boundary_index] = int(chosen["cut"])
            if bool(chosen["repairable"]):
                repairs[boundary_index] = chosen
        elif fallback is not None:
            boundaries[boundary_index] = fallback
        else:
            raise ValueError(
                f"No Sandhi candidate or reliable character alignment for "
                f"Pada boundary {boundary_index}."
            )

    for index in range(1, len(boundaries)):
        previous_boundary = boundaries[index - 1]
        current_boundary = boundaries[index]
        # A standalone vowel Pada can be completely absorbed into the
        # following Pada by Saṃhitā Sandhi (e.g. आ + इह -> एह). Such a Pada
        # has no independent source-stream span, so the two adjacent logical
        # boundaries legitimately share one source offset. Permit equality
        # only when the Pada immediately before this boundary is a standalone
        # svara; all other duplicate or reversed boundaries remain unsafe.
        absorbed_single_svara = (
            current_boundary == previous_boundary
            and index > 0
            and is_single_svara_pada(half_words[index - 1])
        )
        if current_boundary < previous_boundary or (
            current_boundary == previous_boundary and not absorbed_single_svara
        ):
            raise ValueError(
                f"Sandhi-aware boundaries are not increasing at Pada boundary {index} "
                f"({previous_boundary} -> {current_boundary}); equality is only "
                "valid for a standalone svara absorbed by external Sandhi."
            )

    def raw_offset(position: int) -> int:
        return raw_offsets[position] if position < len(raw_offsets) else len(source_half)

    source_start = boundaries[pair_index]
    source_end = boundaries[pair_end_index]
    raw_start = raw_offset(source_start)
    raw_end = raw_offset(source_end)

    # A Sandhi-transformed boundary can fall between a consonant and its
    # dependent vowel sign (e.g. र + ी in the Saṃhitā realization of a Pada
    # beginning with ई). In that case the consonant is part of the pronounced
    # initial cluster and must be retained with the vowel sign. Walk over any
    # intervening Vedic marks, then include the consonant only when the
    # Unicode sequence proves this is a split Devanagari grapheme.
    dependent_vowels = set("ािीुूृॄॅॆेैॉॊोौॢॣ")
    consonants = set("कखगघङचछजझञटठडढणतथदधनपफबभमयरलवशषसहळ")
    if pair_index > 0 and raw_start < len(source_half) and source_half[raw_start] in dependent_vowels:
        previous = raw_start - 1
        while previous >= 0 and source_half[previous] in VEDIC_MARKS:
            previous -= 1
        if previous >= 0 and source_half[previous] in consonants:
            raw_start = previous

    surface = source_half[raw_start:raw_end].strip()
    # Avagraha belongs to the preceding Pada's elision. When a Krama window
    # starts at the Pada whose vowel was elided, do not carry that marker as
    # the first character of the new recitation unit (e.g. ऽएह -> एह).
    surface = surface.lstrip("ऽ")
    if not surface:
        raise ValueError("Aligned Krama pair produced an empty Saṃhitā surface.")

    # A dependent vowel sign still at the beginning means the source boundary
    # could not be reconciled with a complete Devanagari grapheme. Fail closed.
    if pair_index > 0 and surface and surface[0] in dependent_vowels:
        raise ValueError(
            "The pair begins inside a dependent vowel sign, and no complete "
            "Saṃhitā grapheme can safely be recovered."
        )

    # If the first Pada's initial vowel merged with the preceding Pada, the
    # source slice starts with its dependent-vowel realization. Replace only
    # that boundary fusion with the original Pada prefix.
    start_repair = repairs.get(pair_index)
    if start_repair:
        repair_start = raw_offset(int(start_repair["cut"]))
        repair_end = raw_offset(int(start_repair["repair_end"]))
        relative_start = repair_start - raw_start
        relative_end = repair_end - raw_start
        if relative_start < 0 or relative_end < relative_start or relative_end > len(surface):
            raise ValueError("Sandhi boundary repair falls outside the extracted pair.")
        source_fusion = source_half[
            repair_start:repair_end
        ]
        source_marks = "".join(char for char in source_fusion if char in VEDIC_MARKS)
        original_prefix = strip_svara(str(start_repair["original_prefix"])) + source_marks
        surface = (
            surface[:relative_start]
            + original_prefix
            + surface[relative_end:]
        )

    # Reconcile the left edge against the first Pada as well: a preceding
    # consonant must not leak into this unit, and an absorbed initial sound
    # must be restored from Pada-Pāṭha.
    surface = _restore_initial_pada_prefix(surface, half_words[pair_index])

    # The right edge is cut before the following Pada's external initial
    # Sandhi when another Pada follows. This trimming is independent of the
    # ending invariant: every Krama unit, including the final unit of an
    # Ardha-rca, must retain the original ending of its final Pada.
    if pair_end_index < len(half_words):
        surface = surface.rstrip("ऽ")

    # Use the source fragment belonging to the final Pada in this window to
    # identify and restore its Pada-Pāṭha ending. Do this for every unit,
    # including the final pair in the Ardha-rca.
    final_pada_index = pair_end_index - 1
    raw_middle = raw_offset(boundaries[final_pada_index])
    raw_second_end = raw_end
    second_fragment = source_half[raw_middle:raw_second_end]
    if pair_end_index < len(half_words):
        second_fragment = second_fragment.rstrip("ऽ")
    second_pada = half_words[final_pada_index]
    for resolved_second in resolve_pada_surface(engine, second_pada):
        restored = _restore_external_pada_ending(
            surface, second_fragment, second_pada, resolved_second
        )
        if restored != surface:
            surface = restored
            break

    # The fragment-only matcher can lack enough context when the final
    # Pada's onset is absorbed by Sandhi. Enforce the same general
    # Pada-ending invariant against the complete Krama unit as a fallback.
    surface = _restore_final_pada_ending_from_surface(surface, second_pada)

    if not surface:
        raise ValueError("External-boundary handling emptied the Krama pair.")
    return surface


def sandhi_forms(engine: Sandhi, first: str, second: str) -> list[str]:
    try:
        results = engine.sandhi(first, second) or []
    except Exception:
        return []
    forms = []
    for result in results:
        if isinstance(result, str):
            form = result
        elif isinstance(result, dict):
            form = result.get("form") or result.get("result") or result.get("output")
        else:
            try:
                form = result[0]
            except (TypeError, IndexError, KeyError):
                form = None
        if form:
            # The package preserves a visible word-space in its result; Krama
            # recitation displays the joined Saṃhitā form continuously.
            joined = re.sub(r"\s+", "", str(form))
            if joined and joined not in forms:
                forms.append(joined)
    return forms


def _common_prefix_length(first: str, second: str) -> int:
    length = 0
    while length < min(len(first), len(second)) and first[length] == second[length]:
        length += 1
    return length


def _common_suffix_length(first: str, second: str) -> int:
    length = 0
    while (
        length < min(len(first), len(second))
        and first[len(first) - length - 1] == second[len(second) - length - 1]
    ):
        length += 1
    return length


def sandhi_boundary_options(
    engine: Sandhi,
    left_pada: str,
    right_pada: str,
    source_stream: str,
    expected_boundary: int | None = None,
) -> list[dict[str, object]]:
    """Locate a Pada boundary using partial Sandhi-candidate anchors.

    Do not require the complete two-Pada candidate to occur verbatim. The
    following Pada can alter the candidate's final sound (for example visarga
    Sandhi), even though the candidate correctly predicts the boundary.
    Instead, match a stable prefix from the left member and a stable suffix
    from the right member, allowing up to two final characters of the right
    suffix to differ.
    """
    left_surfaces = resolve_pada_surface(engine, left_pada)
    right_surfaces = resolve_pada_surface(engine, right_pada)
    if not left_surfaces or not right_surfaces:
        return []

    options: list[dict[str, object]] = []
    for left in left_surfaces:
        left_form = alignment_form(left).rstrip("्")
        if not left_form:
            continue
        for right in right_surfaces:
            right_form = alignment_form(right).rstrip("्")
            if not right_form:
                continue
            for candidate in sandhi_forms(engine, left, right):
                candidate_form = alignment_form(candidate).rstrip("्")
                if len(candidate_form) < 3:
                    continue

                prefix_length = _common_prefix_length(left_form, candidate_form)
                suffix_length = _common_suffix_length(right_form, candidate_form)
                if prefix_length < min(2, len(left_form)):
                    continue
                if suffix_length < min(2, len(right_form)):
                    continue

                # The boundary is where the right member's surviving suffix
                # begins in the combined candidate, not where the unchanged
                # prefix of the left member ends. These differ when Sandhi
                # changes the left member's final sound (e.g. visarga -> र्).
                for variant, dropped_initial in (
                    (candidate_form, 0),
                    (candidate_form[1:], 1)
                    if candidate_form[0] in "अआइईउऊऋॠऌॡएऐओऔ"
                    else (candidate_form, 0),
                ):
                    adjusted_suffix_length = min(suffix_length, len(variant))
                    candidate_boundary = len(variant) - adjusted_suffix_length
                    prefix_anchor_length = min(
                        max(0, prefix_length - dropped_initial),
                        candidate_boundary,
                    )
                    if prefix_anchor_length < 2 or candidate_boundary < 2:
                        continue

                    prefix_anchor = variant[:prefix_anchor_length]
                    expected_gap = candidate_boundary - prefix_anchor_length

                    # The rightmost one or two sounds can have been changed
                    # by Sandhi with the Pada following this pair. Match the
                    # longest surviving prefix of the candidate's right
                    # suffix, rather than demanding the whole candidate.
                    for keep in range(adjusted_suffix_length, max(1, adjusted_suffix_length - 3), -1):
                        suffix_anchor = variant[
                            candidate_boundary:candidate_boundary + keep
                        ]
                        if len(suffix_anchor) < 2:
                            continue

                        suffix_search = 0
                        while True:
                            suffix_pos = source_stream.find(suffix_anchor, suffix_search)
                            if suffix_pos < 0:
                                break
                            suffix_search = suffix_pos + 1

                            if expected_boundary is not None and abs(
                                suffix_pos - expected_boundary
                            ) > max(16, len(candidate_form) * 2):
                                continue

                            prefix_search = max(
                                0, suffix_pos - expected_gap - 6
                            )
                            prefix_limit = max(
                                prefix_search,
                                suffix_pos - expected_gap + 7,
                            )
                            prefix_pos = source_stream.find(
                                prefix_anchor, prefix_search, prefix_limit + len(prefix_anchor)
                            )
                            if prefix_pos < 0:
                                continue
                            actual_gap = suffix_pos - (prefix_pos + len(prefix_anchor))
                            if abs(actual_gap - expected_gap) > 6:
                                continue

                            gap_penalty = abs(actual_gap - expected_gap) * 0.025
                            distance_penalty = (
                                abs(suffix_pos - expected_boundary) * 0.001
                                if expected_boundary is not None else 0.0
                            )
                            score = (
                                (prefix_anchor_length + keep) / len(candidate_form)
                                - gap_penalty
                                - distance_penalty
                            )
                            # If the right Pada begins with a vowel that
                            # became a dependent sign on the preceding
                            # consonant, the orthographic boundary lies inside
                            # that grapheme. Move the slice start before the
                            # consonant and restore the independent vowel from
                            # Pada-Pāṭha (while retaining Saṃhitā svara marks).
                            cut = suffix_pos
                            repair_end = suffix_pos
                            original_prefix = ""
                            repairable = False
                            missing_right_prefix = len(right_form) - suffix_length
                            dependent_vowels = set("ािीुूृॄॅॆेैॉॊोौॢॣ")
                            consonants = set(
                                "कखगघङचछजझञटठडढणतथदधनपफबभमयरलवशषसहळ"
                            )
                            if (
                                missing_right_prefix > 0
                                and suffix_pos >= 2
                                and source_stream[suffix_pos - 1] in dependent_vowels
                                and source_stream[suffix_pos - 2] in consonants
                            ):
                                original_form, original_offsets = _source_alignment(
                                    right_pada
                                )
                                if missing_right_prefix < len(original_offsets):
                                    raw_prefix_end = original_offsets[missing_right_prefix]
                                    original_prefix = right_pada[:raw_prefix_end]
                                    cut = suffix_pos - 2
                                    repair_end = suffix_pos
                                    repairable = bool(original_prefix)

                            options.append({
                                "cut": cut,
                                "repair_end": repair_end,
                                "original_prefix": original_prefix,
                                "repairable": repairable,
                                "score": score,
                                "candidate": candidate_form,
                                "variant": variant,
                                "prefix_anchor": prefix_anchor,
                                "suffix_anchor": suffix_anchor,
                            })

    unique: dict[tuple[int, str, str], dict[str, object]] = {}
    for option in options:
        key = (
            int(option["cut"]),
            str(option["prefix_anchor"]),
            str(option["suffix_anchor"]),
        )
        if key not in unique or float(option["score"]) > float(unique[key]["score"]):
            unique[key] = option
    return list(unique.values())

def resolve_pada_surface(engine: Sandhi, pada_word: str) -> list[str]:
    """Expand avagraha as an elided initial अ and resolve it through Sandhi.

    For example, पुरःऽहितम् is evaluated as पुरः + अहितम्. The resulting
    internal Pada surface (e.g. पुरोहितम्) is then used in the outer Krama
    combination. No word-specific transformations are hardcoded here.
    """
    parts = [strip_svara(p) for p in pada_word.split("ऽ")]
    forms = [parts[0]]
    for part in parts[1:]:
        # In some Pada spellings the following अ is explicit after ऽ
        # (e.g. सम्ऽअन्ता); do not duplicate it. Otherwise restore the
        # elided अ before resolving the internal Pada Sandhi.
        expanded_part = part if part.startswith("अ") else "अ" + part
        next_forms = []
        for prefix in forms:
            next_forms.extend(sandhi_forms(engine, prefix, expanded_part))
        # The package may preserve avagraha in its surface output
        # (e.g. पुरोऽहितम्). For the resolved Pada form used in Krama,
        # retain the original avagraha only in source data, not in this form.
        forms = list(dict.fromkeys(form.replace("ऽ", "") for form in next_forms))
        if not forms:
            return []
    return forms


def is_single_svara_pada(pada_word: str) -> bool:
    """True only for a Pada that is one independent vowel, ignoring svara marks."""
    form = strip_svara(pada_word).strip()
    return form in set("अ आ इ ई उ ऊ ऋ ॠ ऌ ॡ ए ऐ ओ औ".split())


def source_pada_surface(
    half_words: list[str], source_half: str, pada_index: int
) -> str:
    """Extract one Pada's actual pronunciation from the original Saṃhitā half.

    Pada Pāṭha supplies the boundary sequence; the Saṃhitā supplies the
    displayed spelling and svaras. This conservative character alignment is
    used for the special इति repetition only. If the boundary is not anchored,
    generation stops instead of manufacturing a pronunciation.
    """
    if not 0 <= pada_index < len(half_words):
        raise ValueError("Pada index is outside the ardha-ṛcā.")

    pada_stream = "".join(alignment_form(word) for word in half_words)
    source_stream, raw_offsets = _source_alignment(source_half)
    matcher = difflib.SequenceMatcher(
        None, pada_stream, source_stream, autojunk=False
    )
    if matcher.ratio() < 0.58:
        raise ValueError(
            f"Pada/Saṃhitā alignment is weak for इति repetition ({matcher.ratio():.2f})."
        )

    boundaries = [0]
    for word in half_words:
        boundaries.append(boundaries[-1] + len(alignment_form(word)))

    start = _map_alignment_boundary(matcher, boundaries[pada_index], len(source_stream))
    end = _map_alignment_boundary(matcher, boundaries[pada_index + 1], len(source_stream))
    if end <= start:
        raise ValueError("Could not establish a non-empty Saṃhitā pronunciation for Pada.")

    raw_start = raw_offsets[start] if start < len(raw_offsets) else len(source_half)
    raw_end = raw_offsets[end] if end < len(raw_offsets) else len(source_half)
    surface = source_half[raw_start:raw_end].strip()
    if not surface:
        raise ValueError("Extracted Saṃhitā pronunciation for Pada is empty.")

    # If alignment starts at a dependent vowel sign, the preceding consonant
    # belongs to the previous Pada and must not be copied. But when this Pada
    # begins with the corresponding independent vowel, render that vowel
    # explicitly (e.g. a boundary at ृ॒त्विज... must become ऋ॒त्विज...).
    initial_independent_vowels = {
        "ा": "आ", "ि": "इ", "ी": "ई", "ु": "उ", "ू": "ऊ",
        "ृ": "ऋ", "ॄ": "ॠ", "ॢ": "ऌ", "ॣ": "ॡ",
        "े": "ए", "ै": "ऐ", "ो": "ओ", "ौ": "औ",
    }
    pada_initial = strip_svara(half_words[pada_index]).lstrip()[:1]
    source_initial = surface[:1]
    if (
        source_initial in initial_independent_vowels
        and initial_independent_vowels[source_initial] == pada_initial
    ):
        surface = pada_initial + surface[1:]
    return surface


def iti_html(pada_word: str, pronounced_surface: str, reason: str) -> str:
    """Render the Rigvedic pronunciation followed by इति and the Pada itself."""
    display = f"{pronounced_surface} इति {pada_word}"
    return (
        '<div class="iti-note">'
        f'<div class="iti-label">{html.escape(reason)}</div>'
        f'<div class="form">{html.escape(display)}</div>'
        '</div>'
    )


def pair_html(
    first: str,
    second: str,
    is_final_of_ardha: bool,
    first_pronunciation: str | None = None,
    final_pronunciation: str | None = None,
) -> str:
    """Render the two special repetition conventions using source pronunciation."""
    notes = []
    if "ऽ" in first:
        if not first_pronunciation:
            raise ValueError("Missing original Saṃhitā pronunciation for avagraha Pada.")
        notes.append(
            iti_html(first, first_pronunciation, "अवग्रहयुक्तं प्रथमं पदम् — इति")
        )
    if is_final_of_ardha:
        if not final_pronunciation:
            raise ValueError("Missing original Saṃhitā pronunciation for final Pada.")
        notes.append(
            iti_html(second, final_pronunciation, "अर्धर्चायाः अन्तिमपदम् — इति")
        )
    return "".join(notes)


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("sukta_id", help="Mandala.Sukta, e.g. 01.001")
    parser.add_argument("--input", type=Path, default=Path("rigveda.json"))
    parser.add_argument("--output", type=Path)
    args = parser.parse_args()
    m = re.fullmatch(r"(\d{1,2})\.(\d{1,3})", args.sukta_id)
    if not m:
        parser.error("sukta ID must be Mandala.Sukta, e.g. 01.001")
    mandala, sukta = int(m.group(1)), int(m.group(2))
    prefix = f"{mandala:02d}.{sukta:03d}."

    data = json.loads(args.input.read_text(encoding="utf-8"))
    ids = sorted(
        k for k, v in data.items()
        if k.startswith(prefix)
        and re.fullmatch(r"\d{2}\.\d{3}\.\d{2}", k)
        and isinstance(v, dict)
        and (v.get("pada_dev_acc") or v.get("pada_patha"))
        and (v.get("text") or v.get("samh_dev_acc"))
    )
    if not ids:
        parser.error(f"No Pada/Saṃhitā mantras found for {prefix[:-1]}")

    engine = Sandhi()
    sections = []
    pair_count = 0
    for mantra_id in ids:
        item = data[mantra_id]
        pada = item.get("pada_dev_acc") or item.get("pada_patha") or ""
        # The compact text field is the reader-rendered Saṃhitā surface:
        # it retains joined spelling, chandrabindu, and avagraha. Transfer any
        # missing svara marks from the fully accented, spaced source field.
        compact_samhita = item.get("text") or ""
        accented_samhita = item.get("samh_dev_acc") or ""
        samhita = (
            merge_svara_marks(compact_samhita, accented_samhita)
            if compact_samhita and accented_samhita
            else compact_samhita or accented_samhita
        )
        words = parse_pada_words(pada)
        if len(words) < 2:
            raise ValueError(
                f"{mantra_id}: parsed fewer than two Pada words. "
                f"Check pada_dev_acc parsing: {pada!r}"
            )
        halves = split_ardha_richas(words, samhita)
        source_halves = raw_ardha_segments(samhita)
        if len(source_halves) != len(halves):
            raise ValueError(
                f"{mantra_id}: Saṃhitā half-line count changed during alignment."
            )
        half_sections = []
        for half_no, ((half_words, match_score), source_half) in enumerate(
            zip(halves, source_halves), 1
        ):
            pairs = []
            for pair_index, (first, second) in enumerate(
                zip(half_words, half_words[1:])
            ):
                pair_no = pair_index + 1
                pair_count += 1
                # Normal Krama uses adjacent pairs. If either Pada is a
                # standalone svara, include the following Pada as well so the
                # extracted surface reproduces the continuous Saṃhitā form.
                pair_end_index = pair_index + 2
                if (
                    (is_single_svara_pada(first) or is_single_svara_pada(second))
                    and pair_end_index < len(half_words)
                ):
                    pair_end_index += 1

                is_final = pair_index == len(half_words) - 2
                try:
                    pair_label = source_pair_surface(
                        engine, half_words, source_half, pair_index, pair_end_index
                    )
                    first_pronunciation = (
                        source_pada_surface(half_words, source_half, pair_index)
                        if "ऽ" in first else None
                    )
                    final_pronunciation = (
                        source_pada_surface(half_words, source_half, pair_index + 1)
                        if is_final else None
                    )
                except ValueError as exc:
                    raise ValueError(
                        f"{mantra_id}, ardha-ṛcā {half_no}, pair {pair_no}: "
                        f"cannot safely extract original Saṃhitā span: {exc}"
                    ) from exc
                pairs.append(
                    '<article class="pair">'
                    f'<div class="pair-number">अर्धर्चा {half_no} · क्रम {pair_no}</div>'
                    f'<div class="pair-input">{html.escape(pair_label)}</div>'
                    f'{pair_html(first, second, is_final, first_pronunciation, final_pronunciation)}'
                    '</article>'
                )
            half_sections.append(
                '<section class="half">'
                f'<h3>अर्धर्चा {half_no} <span class="match-score">'
                f'boundary match {match_score:.2f}</span></h3>'
                + "".join(pairs) + '</section>'
            )
        sections.append(
            '<section class="mantra">'
            f'<h2>{html.escape(mantra_id)} — क्रमपाठ</h2>'
            '<div class="source-label">मूल संहितापाठ</div>'
            f'<div class="source">{html.escape(samhita)}</div>'
            + "".join(half_sections) + '</section>'
        )
    document = """<!doctype html>
<html lang="sa"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>ऋग्वेद — क्रमपाठ</title><style>
* { box-sizing: border-box; }
body { margin: 0; padding: 28px 16px; background: #f5f0df; color: #30291f;
font-family: "Noto Serif Devanagari", "Noto Sans Devanagari", serif; }
main { max-width: 900px; margin: 0 auto; }
h1 { margin: 0 0 7px; font-size: 1.55rem; }
h2 { margin: 0 0 14px; padding-bottom: 8px; border-bottom: 1px solid #cfc2a9;
color: #665332; font-size: 1.3rem; }
h3 { color: #806a45; font-size: 1rem; margin: 18px 0 6px; }
.subtitle, .source-label, .pair-number, .process, .sutra, .notice, footer {
font-family: system-ui, sans-serif; }
.subtitle { color: #756a58; font-size: .85rem; }
.notice { margin: 18px 0 26px; padding: 13px 15px; background: #eee5d1;
border-left: 3px solid #b08b4f; font-size: .84rem; line-height: 1.6; }
.mantra { margin: 32px 0 40px; }
.source-label { color: #8b795b; font-size: .74rem; margin: 8px 0 2px; }
.source { font-size: 1.12rem; line-height: 1.9; overflow-wrap: anywhere; }
.half { margin: 14px 0 22px; padding-left: 12px; border-left: 2px solid #d8c8a9; }
.match-score { color: #98876a; font: .68rem system-ui, sans-serif; margin-left: 8px; }
.iti-note { margin: 8px 0 2px 12px; padding: 8px 10px; background: #f0e8d8; border-left: 2px solid #a98a59; }
.iti-label, .iti-source { font: .72rem/1.5 system-ui, sans-serif; color: #78694f; }
.iti-source { margin-top: 2px; }
.pair { padding: 12px 10px 14px; border-bottom: 1px solid #e1d8c8; }
.pair-number { color: #98876a; font-size: .7rem; }
.pair-input { margin: 2px 0 7px; font-size: 1.28rem; line-height: 1.8; }
.pair-input span { color: #9b8968; font: .85rem system-ui, sans-serif; }
.candidates { margin: 7px 0 0; padding-left: 25px; }
.candidate { background: #fbf8ef; border-radius: 5px; padding: 8px 10px; margin: 6px 0; }
.form { font-size: 1.25rem; line-height: 1.75; overflow-wrap: anywhere; }
.process, .sutra { font-size: .75rem; line-height: 1.55; }
.process { color: #6c604c; } .sutra { color: #88785f; }
.empty, .error { font: .8rem/1.5 system-ui, sans-serif; }
.empty { color: #827764; } .error { color: #9a3c25; }
footer { margin-top: 36px; color: #827764; font-size: .77rem; line-height: 1.6; }
@media print { body { background: white; padding: 0; } .mantra { break-before: page; }
.pair { break-inside: avoid; } }
</style></head><body><main>
<h1>ऋग्वेदः — क्रमपाठः</h1>
<div class="subtitle">Krama Pāṭha · original Saṃhitā alignment · इति Sandhi</div>
<div class="notice">Krama follows the consecutive Pada sequence (ab, bc, cd). Pada Pāṭha supplies the boundaries, while the original Saṃhitā supplies the actual joined spelling and svaras. A standalone-svara Pada expands the affected Krama window by one following Pada when available, allowing the continuous Saṃhitā pronunciation to be reproduced. No window crosses an ardha-ṛcā boundary. For an avagraha-bearing first Pada and the final Pada of each ardha-ṛcā, the original Saṃhitā pronunciation is repeated, followed by इति and the Pada Pāṭha form. Sandhi candidates are used only to locate difficult boundaries; they are never printed as the Krama text. Uncertain alignments stop generation rather than guessing.</div>
__SECTIONS__
<footer>Generated from rigveda.json. Pada Pāṭha determines the boundaries; original Saṃhitā text determines pronunciation, spelling and svaras.</footer>
</main></body></html>"""
    document = document.replace("__SECTIONS__", "\n".join(sections))
    output = args.output or Path("krama-patha") / f"{mandala:02d}.{sukta:03d}-ashtadhyayi.html"
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(document, encoding="utf-8")
    print(f"HTML report: {output.resolve()}")
    print(f"Mantras: {len(ids)} · adjacent pairs: {pair_count}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
