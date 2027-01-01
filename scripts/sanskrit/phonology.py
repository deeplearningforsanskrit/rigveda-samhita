"""A conservative phonological view derived from Devanagari orthography.

This layer describes what is explicitly represented by the spelling plus the
Devanagari inherent-vowel convention. It does not apply Sandhi, infer a
grammatical form, or claim that two different spellings are equivalent.
"""
from __future__ import annotations

from dataclasses import dataclass

from .devanagari import OrthographicUnit, parse_devanagari


# Devanagari vowel letters and signs mapped to a consistent internal label.
# Labels are transliteration-like identifiers, not IPA.
INDEPENDENT_VOWELS = {
    "अ": "a", "आ": "ā", "इ": "i", "ई": "ī", "उ": "u", "ऊ": "ū",
    "ऋ": "ṛ", "ॠ": "ṝ", "ऌ": "ḷ", "ॡ": "ḹ",
    "ए": "e", "ऐ": "ai", "ओ": "o", "औ": "au",
}
VOWEL_SIGNS = {
    "ा": "ā", "ि": "i", "ी": "ī", "ु": "u", "ू": "ū",
    "ृ": "ṛ", "ॄ": "ṝ", "ॅ": "candra-e", "ॆ": "short-e",
    "े": "e", "ै": "ai", "ॉ": "candra-o", "ॊ": "short-o",
    "ो": "o", "ौ": "au", "ॢ": "ḷ", "ॣ": "ḹ",
    "ऺ": "vedic-vowel-sign-1", "ऻ": "vedic-vowel-sign-2",
    "ॕ": "vedic-vowel-sign-3", "ॖ": "vedic-vowel-sign-4",
    "ॗ": "vedic-vowel-sign-5",
}

ANUSVARA = {"ं"}
CANDRABINDU = {"ँ"}
VISARGA = {"ः", "ઃ"}
AVAGRAHA = {"ऽ"}
SVARA_MARKS = {
    "॑", "॒", "᳐", "᳑", "᳒", "᳓", "᳔", "᳕", "᳖", "᳗", "᳘",
    "᳙", "᳚", "᳛", "᳜", "᳝", "᳞", "᳟", "᳠", "᳡", "᳢", "᳣",
    "᳤", "᳥", "᳦", "᳧", "᳨", "ᳩ", "ᳪ", "ᳫ", "ᳬ", "᳭", "ᳮ",
    "ᳯ", "ᳰ", "ᳱ", "ᳲ", "ᳳ", "᳴", "ᳵ", "ᳶ", "᳷", "᳸", "᳹",
}


@dataclass(frozen=True)
class PhonologicalUnit:
    """Conservative sound-oriented description of one orthographic unit."""

    source: str
    kind: str
    consonants: tuple[str, ...] = ()
    vowel: str | None = None
    markers: tuple[str, ...] = ()
    svaras: tuple[str, ...] = ()


def _classify_marks(unit: OrthographicUnit) -> tuple[tuple[str, ...], tuple[str, ...]]:
    markers: list[str] = []
    svaras: list[str] = []
    for mark in unit.marks:
        if mark in SVARA_MARKS:
            svaras.append(mark)
        elif mark in ANUSVARA:
            markers.append("anusvara")
        elif mark in CANDRABINDU:
            markers.append("candrabindu")
        elif mark in VISARGA:
            markers.append("visarga")
        elif mark == "\u094d":
            markers.append("virama")
        elif mark == "\u093c":
            markers.append("nukta")
        else:
            markers.append("other:" + mark)
    return tuple(markers), tuple(svaras)


def describe_unit(unit: OrthographicUnit) -> PhonologicalUnit:
    """Describe one parsed unit without applying external Sandhi rules."""
    markers, svaras = _classify_marks(unit)

    if unit.kind == "independent_vowel":
        return PhonologicalUnit(
            source=unit.text,
            kind="vowel",
            vowel=INDEPENDENT_VOWELS.get(unit.base or ""),
            markers=markers,
            svaras=svaras,
        )

    if unit.kind == "consonant_akshara":
        if unit.terminal_virama:
            vowel = None
        elif unit.vowel_sign:
            vowel = VOWEL_SIGNS.get(unit.vowel_sign)
        else:
            vowel = "a"
        return PhonologicalUnit(
            source=unit.text,
            kind="consonant",
            consonants=unit.consonants,
            vowel=vowel,
            markers=markers,
            svaras=svaras,
        )

    if unit.kind == "punctuation":
        kind = "avagraha" if unit.text in AVAGRAHA else "punctuation"
        return PhonologicalUnit(
            source=unit.text, kind=kind, markers=markers, svaras=svaras
        )

    return PhonologicalUnit(
        source=unit.text,
        kind=unit.kind,
        markers=markers,
        svaras=svaras,
    )


def analyze_devanagari(text: str) -> list[PhonologicalUnit]:
    """Parse and describe text while retaining each source spelling."""
    return [describe_unit(unit) for unit in parse_devanagari(text)]
