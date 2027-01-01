"""Lossless, orthographic-first parsing helpers for Devanagari text.

This module deliberately does not perform Sanskrit phonology or Sandhi. It
segments common Devanagari akṣara structures while retaining every original
code point, so callers can inspect the structure and reconstruct the source
without information loss.
"""
from __future__ import annotations

from dataclasses import dataclass
import unicodedata


VIRAMA = "\u094d"
NUKTA = "\u093c"
ZWJ = "\u200d"
ZWNJ = "\u200c"

# Core Devanagari letters, including common Vedic/extended letters.
_CONSONANTS = set(chr(cp) for cp in range(0x0915, 0x093A))
_CONSONANTS.update(chr(cp) for cp in range(0x0958, 0x0960))
_CONSONANTS.update(chr(cp) for cp in range(0x0978, 0x0980))
_INDEPENDENT_VOWELS = set(chr(cp) for cp in range(0x0904, 0x0915))
_INDEPENDENT_VOWELS.update({"\u0960", "\u0961"})
_VOWEL_SIGNS = set(chr(cp) for cp in range(0x093E, 0x094D) if cp != VIRAMA)
_VOWEL_SIGNS.update({"\u094e", "\u094f", "\u0955", "\u0956", "\u0957",
                     "\u0962", "\u0963"})
_WORD_SEPARATORS = {" ", "\t", "\n", "\r", "\u00a0"}
_PUNCTUATION = {"।", "॥", "|"}


@dataclass(frozen=True)
class OrthographicUnit:
    """One akṣara-like unit or a preserved separator/other character.

    text is authoritative and is always copied verbatim from the input.
    base is the initial letter (or first consonant for a conjunct).
    consonants lists the consonants in a conjunct in source order.
    vowel_sign is a dependent vowel sign, if present.
    marks contains attached marks such as anusvāra, visarga and Vedic accents.
    """

    text: str
    kind: str
    base: str | None = None
    consonants: tuple[str, ...] = ()
    vowel_sign: str | None = None
    marks: tuple[str, ...] = ()


def _is_mark(ch: str) -> bool:
    return unicodedata.category(ch) in {"Mn", "Mc", "Me"}


def _consume_marks(text: str, i: int) -> tuple[list[str], int]:
    marks: list[str] = []
    while i < len(text) and _is_mark(text[i]):
        marks.append(text[i])
        i += 1
    return marks, i


def parse_devanagari(text: str) -> list[OrthographicUnit]:
    """Segment Devanagari into lossless akṣara-like units.

    This is an orthographic parser, not a phoneme parser. It recognizes
    consonant clusters, dependent vowel signs, independent vowels, attached
    combining marks and separators. Unknown characters are preserved as
    other units rather than discarded or guessed.
    """
    units: list[OrthographicUnit] = []
    i = 0

    while i < len(text):
        ch = text[i]

        if ch in _WORD_SEPARATORS:
            j = i + 1
            while j < len(text) and text[j] in _WORD_SEPARATORS:
                j += 1
            units.append(OrthographicUnit(text[i:j], "separator"))
            i = j
            continue

        if ch in _PUNCTUATION:
            units.append(OrthographicUnit(ch, "punctuation", base=ch))
            i += 1
            continue

        if ch in _CONSONANTS:
            start = i
            consonants: list[str] = []
            marks: list[str] = []

            while i < len(text) and text[i] in _CONSONANTS:
                consonants.append(text[i])
                i += 1
                if i < len(text) and text[i] == NUKTA:
                    marks.append(text[i])
                    i += 1

                if i >= len(text) or text[i] != VIRAMA:
                    break

                marks.append(text[i])
                i += 1
                if i < len(text) and text[i] in {ZWJ, ZWNJ}:
                    marks.append(text[i])
                    i += 1
                if i >= len(text) or text[i] not in _CONSONANTS:
                    break

            vowel_sign = None
            if i < len(text) and text[i] in _VOWEL_SIGNS:
                vowel_sign = text[i]
                i += 1

            trailing, i = _consume_marks(text, i)
            marks.extend(trailing)
            units.append(OrthographicUnit(
                text=text[start:i],
                kind="consonant_akshara",
                base=consonants[0],
                consonants=tuple(consonants),
                vowel_sign=vowel_sign,
                marks=tuple(marks),
            ))
            continue

        if ch in _INDEPENDENT_VOWELS:
            start = i
            i += 1
            marks, i = _consume_marks(text, i)
            units.append(OrthographicUnit(
                text=text[start:i],
                kind="independent_vowel",
                base=ch,
                marks=tuple(marks),
            ))
            continue

        if _is_mark(ch):
            units.append(OrthographicUnit(ch, "unattached_mark", marks=(ch,)))
            i += 1
            continue

        units.append(OrthographicUnit(ch, "other", base=ch))
        i += 1

    return units


def reconstruct(units: list[OrthographicUnit]) -> str:
    """Return the exact original spelling represented by parsed units."""
    return "".join(unit.text for unit in units)


def normalize_nfc(text: str) -> str:
    """Return Unicode NFC for comparison experiments; never use for rendering."""
    return unicodedata.normalize("NFC", text)
