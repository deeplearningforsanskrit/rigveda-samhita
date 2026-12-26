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


def restore_external_pada_start(
    surface: str, source_member: str, pada_member: str
) -> str:
    """Restore a Pada's own initial spelling when the previous Pada altered it.

    At an external left boundary, vowel Sandhi can merge the first vowel of
    this Pada into the preceding Pada (e.g. अग्निम् + ईळे -> अग्निमीळे).
    The aligned source slice can therefore begin with a dependent vowel sign.
    Restore only the unmatched prefix when the remaining suffix aligns
    confidently; keep the original Saṃhitā surface for the rest of the pair.
    """
    source_form, source_offsets = _source_alignment(source_member)
    pada_form, pada_offsets = _source_alignment(pada_member)
    if not source_form or not pada_form:
        raise ValueError("Cannot restore an empty Pada start.")

    common = 0
    while (
        common < min(len(source_form), len(pada_form))
        and source_form[len(source_form) - common - 1]
        == pada_form[len(pada_form) - common - 1]
    ):
        common += 1

    required = max(2, int(0.60 * min(len(source_form), len(pada_form)) + 0.999))
    if common < required:
        raise ValueError(
            "The source fragment does not align confidently with the start Pada."
        )

    source_prefix_end = source_offsets[len(source_form) - common]
    pada_prefix_end = pada_offsets[len(pada_form) - common]
    source_prefix = source_member[:source_prefix_end]
    pada_prefix = pada_member[:pada_prefix_end]

    if source_prefix and surface.startswith(source_prefix):
        return pada_prefix + surface[len(source_prefix):]
    if not source_prefix:
        return surface
    raise ValueError("Could not locate the external Sandhi prefix in the pair surface.")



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
    surface: str, source_member: str, pada_member: str
) -> str:
    """Restore only the second Pada's ending at an external right boundary.

    Saṃhitā may change the end of the second Pada because the *next* Pada
    follows it. That external change does not belong to this Krama pair.
    Match a substantial common prefix, then restore the unmatched Pada suffix.
    If the match is weak (notably a coalesced vowel-initial member), leave the
    source untouched rather than guessing.
    """
    source_form, source_offsets = _source_alignment(source_member)
    pada_form, pada_offsets = _source_alignment(pada_member)
    if not source_form or not pada_form:
        return surface

    common = 0
    while (
        common < min(len(source_form), len(pada_form))
        and source_form[common] == pada_form[common]
    ):
        common += 1
    required = max(2, int(0.60 * min(len(source_form), len(pada_form)) + 0.999))
    if common < required:
        return surface

    source_raw_start = (
        source_offsets[common] if common < len(source_offsets) else len(source_member)
    )
    pada_raw_start = (
        pada_offsets[common] if common < len(pada_offsets) else len(pada_member)
    )
    source_suffix = source_member[source_raw_start:]
    pada_suffix = pada_member[pada_raw_start:]
    if not pada_suffix:
        return surface
    if source_suffix and surface.endswith(source_suffix):
        return surface[:-len(source_suffix)] + pada_suffix
    if not source_suffix and surface.endswith(source_member):
        return surface + pada_suffix
    return surface


def source_pair_surface(
    half_words: list[str], source_half: str, pair_index: int
) -> str:
    """Extract a Krama pair from the reader's original Saṃhitā surface.

    Sandhi inside the pair is untouched. At the pair's right edge, a Sandhi
    mark belonging to the following Pada is excluded; a confidently aligned
    external ending is restored to the second Pada's own form. No Sandhi is
    regenerated for the pair.
    """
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
        pada_boundaries.append(
            pada_boundaries[-1] + len(alignment_form(word))
        )

    def source_boundary(word_boundary: int) -> int:
        return _map_alignment_boundary(
            matcher, pada_boundaries[word_boundary], len(source_stream)
        )

    source_start = source_boundary(pair_index)
    source_middle = source_boundary(pair_index + 1)
    source_end = source_boundary(pair_index + 2)
    if source_end <= source_start:
        raise ValueError("Aligned Krama pair has an empty or reversed source span.")

    def raw_offset(position: int) -> int:
        return raw_offsets[position] if position < len(raw_offsets) else len(source_half)

    raw_start = raw_offset(source_start)
    raw_middle = raw_offset(source_middle)
    raw_end = raw_offset(source_end)
    surface = source_half[raw_start:raw_end].strip()
    if not surface:
        raise ValueError("Aligned Krama pair produced an empty Saṃhitā surface.")

    # The first Pada may have undergone Sandhi with the preceding Pada.
    # Restore its own initial spelling at this pair's left edge.
    first_fragment = source_half[raw_start:raw_middle]
    surface = restore_external_pada_start(
        surface, first_fragment, half_words[pair_index]
    )

    # Avagraha at this edge marks the following Pada's vowel elision. It is
    # not a leading mark for the next Krama pair and is not part of this pair.
    if pair_index + 2 < len(half_words):
        surface = surface.rstrip("ऽ")
        second_fragment = source_half[raw_middle:raw_end].rstrip("ऽ")
        surface = _restore_external_pada_ending(
            surface, second_fragment, half_words[pair_index + 1]
        )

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


def iti_forms(engine: Sandhi, pada_word: str) -> list[str]:
    """Apply the Sandhi engine to the resolved Pada surface + इति only.

    Never invent a concatenated fallback: if the engine cannot produce a
    candidate, the report must say so rather than present an unverified form.
    """
    surfaces = resolve_pada_surface(engine, pada_word)
    rendered = []
    for surface in surfaces:
        rendered.extend(sandhi_forms(engine, surface, "इति"))
    return list(dict.fromkeys(rendered))

def iti_html(engine: Sandhi, pada_word: str, reason: str) -> str:
    forms = iti_forms(engine, pada_word)
    if not forms:
        display = "इति-सन्धि candidate उपलब्ध नहीं"
    else:
        display = " / ".join(forms)
    return (
        '<div class="iti-note">'
        f'<div class="iti-label">{esc(reason)}</div>'
        f'<div class="form">{esc(display)}</div>'
        f'<div class="iti-source">पदपाठः: {esc(pada_word)}</div>'
        '</div>'
    )

def esc(value: object) -> str:
    return html.escape(str(value or ""), quote=True)


def pair_html(
    engine: Sandhi,
    first: str,
    second: str,
    is_final_of_ardha: bool,
) -> str:
    """Render only the special इति forms; pair text comes from Saṃhitā alignment."""
    notes = []
    # An avagraha-bearing Pada gets its इति form on the pair where it is
    # the first member. The preceding pair does not get this treatment.
    if "ऽ" in first:
        notes.append(iti_html(engine, first, "अवग्रहयुक्तं पदम् — इति"))
    # The final member of each ardha-ṛcā gets terminal इति treatment.
    if is_final_of_ardha:
        notes.append(iti_html(engine, second, "अर्धर्चायाः अन्तिमपदम् — इति"))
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
                try:
                    pair_label = source_pair_surface(
                        half_words, source_half, pair_index
                    )
                except ValueError as exc:
                    raise ValueError(
                        f"{mantra_id}, ardha-ṛcā {half_no}, pair {pair_no}: "
                        f"cannot safely extract original Saṃhitā span: {exc}"
                    ) from exc
                pairs.append(
                    '<article class="pair">'
                    f'<div class="pair-number">अर्धर्चा {half_no} · क्रम {pair_no}</div>'
                    f'<div class="pair-input">{esc(pair_label)}</div>'
                    f'{pair_html(engine, first, second, pair_no == len(half_words) - 1)}'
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
            f'<h2>{esc(mantra_id)} — क्रमपाठ</h2>'
            '<div class="source-label">मूल संहितापाठ</div>'
            f'<div class="source">{esc(samhita)}</div>'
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
<div class="notice">Each adjacent Krama pair is extracted from the original Saṃhitā between character-aligned Pada boundaries. This preserves the actual Saṃhitā Sandhi and svaras; no Sandhi is regenerated for the pair itself. Ardha-ṛcā boundaries are aligned to the single dandas in the original Saṃhitā, and uncertain Pada/Saṃhitā alignments stop generation rather than guessing. No pair is made across a boundary. The Aṣṭādhyāyī-based Sandhi package is used only for the special Pada-surface + इति form, including internal Pada avagraha resolution. It never generates adjacent-Pada Saṃhitā forms. The original Pada spelling is displayed separately. An इति form is shown for an avagraha-bearing first member and for the final Pada of each ardha-ṛcā. A vowel-initial second member alone does not trigger इति. Svara marks are removed from Sandhi package inputs; the svara of इति still requires traditional verification. These forms are candidates for review, not certified Śākala forms. The original Saṃhitā is never rewritten.</div>
__SECTIONS__
<footer>Generated from rigveda.json. The Saṃhitā is the authority for Krama pair text; Sandhi package use is limited to इति forms.</footer>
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
