"""Conservative, evidence-carrying comparison of Sanskrit forms.

This module deliberately recognizes only equivalences represented by the
current orthographic and phonological layers. Sandhi and grammatical rules
must be added as explicit, tested rule objects; they are never guessed here.
"""
from __future__ import annotations

from dataclasses import dataclass
from enum import Enum

from .phonology import PhonologicalUnit, analyze_devanagari


class EquivalenceStatus(str, Enum):
    EXACT = "exact"
    PHONOLOGICALLY_EQUIVALENT = "phonologically_equivalent"
    GRAMMATICALLY_SUPPORTED = "grammatically_supported"
    NO_MATCH = "no_match"
    UNCERTAIN = "uncertain"


@dataclass(frozen=True)
class EquivalenceResult:
    status: EquivalenceStatus
    left: str
    right: str
    explanation: str
    rule_ids: tuple[str, ...] = ()

    @property
    def equivalent(self) -> bool | None:
        if self.status in {
            EquivalenceStatus.EXACT,
            EquivalenceStatus.PHONOLOGICALLY_EQUIVALENT,
            EquivalenceStatus.GRAMMATICALLY_SUPPORTED,
        }:
            return True
        if self.status == EquivalenceStatus.NO_MATCH:
            return False
        return None


def _phonological_signature(text: str) -> tuple[tuple[object, ...], ...]:
    """Return a sound-oriented signature while excluding svara notation.

    Svara marks are retained in source text but are not segmental sounds.
    All other markers, including anusvara, visarga and virama, remain
    significant. No anusvara/म् or other context-sensitive collapse occurs.
    """
    signature = []
    for unit in analyze_devanagari(text):
        signature.append((
            unit.kind,
            unit.consonants,
            unit.vowel,
            unit.markers,
        ))
    return tuple(signature)


def compare_forms(left: str, right: str) -> EquivalenceResult:
    """Compare two forms without applying unregistered Sanskrit rules."""
    if left == right:
        return EquivalenceResult(
            EquivalenceStatus.EXACT,
            left,
            right,
            "The source spellings are identical.",
        )

    if _phonological_signature(left) == _phonological_signature(right):
        return EquivalenceResult(
            EquivalenceStatus.PHONOLOGICALLY_EQUIVALENT,
            left,
            right,
            "The parsed sound segments and non-svara markers match; "
            "the difference is limited to orthographic notation such as svara.",
        )

    return EquivalenceResult(
        EquivalenceStatus.NO_MATCH,
        left,
        right,
        "No equivalence is established by the currently implemented "
        "orthographic and phonological comparison.",
    )
