#!/usr/bin/env python3
"""Create an HTML comparison of Aṣṭādhyāyī Sandhi candidates.

Usage:
  python -m pip install -r requirements-krama.txt
  python scripts/test_ashtadhyayi_sandhi.py
  python scripts/test_ashtadhyayi_sandhi.py --output /tmp/ashtadhyayi.html

This is an isolated experiment. It does not modify rigveda.json or the
Krama generator. Svara-free Pada forms are sent to the package.
"""
from __future__ import annotations

import argparse
import html
from pathlib import Path

from sandhi import Sandhi


CASES = [
    ("RV 1.1.1", "अग्निम्", "ईळे", "अग्निमीळे"),
    ("RV 1.1.1", "ईळे", "पुरोहितम्", "ईळेपुरोहितम्"),
    ("RV 1.1.1", "यज्ञस्य", "देवम्", "यज्ञस्यदेवम्"),
    ("RV 1.1.1", "देवम्", "ऋत्विजम्", "देवमृत्विजम्"),
    ("RV 1.1.2", "पूर्वेभिः", "ऋषिभिः", "पूर्वेभिर्ऋषिभिः"),
    ("RV 1.1.2", "ऋषिभिः", "ईड्यः", "ऋषिभिरीड्यः"),
    ("RV 1.1.2", "नूतनैः", "उत", "नूतनैरुत"),
    ("RV 1.1.2", "सः", "देवान्", "सदेवान्"),
    ("RV 1.1.2", "देवान्", "आ", None),
    ("RV 1.1.2", "आ", "इह", "एह"),
    ("RV 1.1.2", "इह", "वक्षति", "इहवक्षति"),
]


def esc(value: object) -> str:
    return html.escape(str(value or ""), quote=True)


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path)
    args = parser.parse_args()

    engine = Sandhi()
    rows = []
    for reference, first, second, expected in CASES:
        try:
            results = engine.sandhi(first, second)
            error = ""
        except Exception as exc:
            results = []
            error = str(exc)

        candidates = []
        for result in results:
            form = result[0] if len(result) > 0 else ""
            sutra = result[1] if len(result) > 1 else ""
            process = result[2] if len(result) > 2 else ""
            match = expected is not None and "".join(form.split()) == "".join(expected.split())
            candidates.append(
                '<li class="candidate">'
                f'<div class="form">{esc(form)}</div>'
                f'<div class="meta">{esc(process)}</div>'
                f'<div class="sutra">{esc(sutra)}</div>'
                f'<div class="match">{"Expected form matched" if match else ""}</div>'
                '</li>'
            )

        if error:
            result_html = f'<p class="error">Package error: {esc(error)}</p>'
        elif candidates:
            result_html = '<ol class="candidates">' + "".join(candidates) + "</ol>"
        else:
            result_html = '<p class="empty">No candidate returned.</p>'

        expected_text = (
            "Not specified — intentionally unresolved"
            if expected is None else expected
        )
        rows.append(
            '<article class="pair">'
            f'<div class="reference">{esc(reference)}</div>'
            f'<div class="input">{esc(first)} <span>+</span> {esc(second)}</div>'
            f'<div class="expected">Expected / reference: {esc(expected_text)}</div>'
            f'{result_html}</article>'
        )

    document = """<!doctype html>
<html lang="sa"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Aṣṭādhyāyī Sandhi — Rigveda test cases</title>
<style>
* { box-sizing: border-box; }
body { margin: 0; padding: 28px 16px; background: #f5f0df; color: #30291f;
       font-family: "Noto Serif Devanagari", "Noto Sans Devanagari", serif; }
main { max-width: 850px; margin: 0 auto; }
h1 { font-size: 1.5rem; margin: 0 0 8px; }
.subtitle, .reference, .expected, .meta, .sutra, .match, .notice, footer
{ font-family: system-ui, sans-serif; }
.subtitle { color: #756a58; font-size: .85rem; }
.notice { margin: 18px 0; padding: 12px 14px; border-left: 3px solid #b08b4f;
          background: #eee5d1; font-size: .85rem; line-height: 1.55; }
.pair { padding: 15px 12px; border-bottom: 1px solid #ded4c2; }
.reference { color: #87765a; font-size: .75rem; }
.input { font-size: 1.35rem; line-height: 1.7; margin-top: 3px; }
.input span { color: #99886b; font: .9rem system-ui, sans-serif; }
.expected { color: #756a58; font-size: .78rem; margin-top: 3px; }
.candidates { margin: 10px 0 0; padding-left: 25px; }
.candidate { background: #fbf8ef; border-radius: 5px; padding: 8px 10px; margin: 6px 0; }
.form { font-size: 1.25rem; line-height: 1.7; }
.meta, .sutra, .match { font-size: .76rem; line-height: 1.5; }
.meta { color: #6c604c; } .sutra { color: #85765e; }
.match { color: #276342; font-weight: 600; }
.empty { color: #827764; font: .8rem system-ui, sans-serif; }
.error { color: #9a3c25; font: .8rem system-ui, sans-serif; }
footer { margin-top: 28px; color: #827764; font-size: .78rem; line-height: 1.5; }
@media print { body { background: white; padding: 0; } .pair { break-inside: avoid; } }
</style></head><body><main>
<h1>अष्टाध्यायी-सन्धि — ऋग्वेद परीक्षणम्</h1>
<div class="subtitle">Aṣṭādhyāyī-based Sandhi package · Rigveda 1.1 test cases</div>
<div class="notice">
The package proposes classical Aṣṭādhyāyī-based forms and reports its Sūtra references.
These outputs are candidates for evaluation, not automatically accepted Śākala Vedic forms.
The unresolved देवान् + आ case is deliberately left without an expected answer.
No Saṃhitā text or project JSON is modified.
</div>
__ROWS__
<footer>Package: abhi-glitchhg/sandhi (GitHub fork). Svara marks are omitted from the inputs. Verify every candidate against the traditional Śākala recitation before considering integration.</footer>
</main></body></html>"""
    document = document.replace("__ROWS__", "\n".join(rows))

    output = args.output or Path("krama-patha/ashtadhyayi-sandhi.html")
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(document, encoding="utf-8")
    print(f"HTML report: {output.resolve()}")
    print(f"Pairs tested: {len(CASES)}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
