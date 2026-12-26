#!/usr/bin/env python3
"""Generate an HTML report of Aṣṭādhyāyī Sandhi candidates for a Rigveda sukta.

Usage:
  python -m pip install -r requirements-krama.txt
  python scripts/generate_krama_sukta.py 01.001

All returned forms and their sūtra/process descriptions are displayed. The
script does not silently choose a candidate or modify the original Saṃhitā.
"""
from __future__ import annotations

import argparse
import html
import json
import re
from pathlib import Path

from sandhi import Sandhi

VEDIC_MARKS = {chr(c) for c in (0x0951, 0x0952, *range(0x1CD0, 0x1CF4))}


def strip_svara(value: str) -> str:
    return "".join(c for c in value if c not in VEDIC_MARKS)


def parse_pada_words(value: str) -> list[str]:
    # Pada words are separated by whitespace and/or danda punctuation.
    # Split on both so formatting differences cannot collapse the whole line
    # into one token.
    words = []
    for token in re.split(r"[\\s।॥]+", value or ""):
        token = token.strip()
        if not token or token in {"।", "॥"}:
            continue
        token = token.rstrip("।॥").strip()
        token = strip_svara(token)
        if token:
            words.append(token)
    return words


def esc(value: object) -> str:
    return html.escape(str(value or ""), quote=True)


def pair_html(engine: Sandhi, first: str, second: str) -> str:
    try:
        results = engine.sandhi(first, second)
    except Exception as exc:
        return f'<p class="error">Package error: {esc(exc)}</p>'
    if not results:
        return '<p class="empty">No Sandhi candidate returned.</p>'
    rows = []
    for result in results:
        try:
            form, sutra, process = result[0], result[1], result[2]
        except (TypeError, IndexError, KeyError):
            form, sutra, process = str(result), "", ""
        rows.append(
            '<li class="candidate">'
            f'<div class="form">{esc(form)}</div>'
            f'<div class="process">{esc(process)}</div>'
            f'<div class="sutra">{esc(sutra)}</div></li>'
        )
    return '<ol class="candidates">' + "".join(rows) + '</ol>'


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
        and v.get("samh_dev_acc")
    )
    if not ids:
        parser.error(f"No Pada/Saṃhitā mantras found for {prefix[:-1]}")

    engine = Sandhi()
    sections = []
    pair_count = 0
    for mantra_id in ids:
        item = data[mantra_id]
        pada = item.get("pada_dev_acc") or item.get("pada_patha") or ""
        samhita = item.get("samh_dev_acc") or ""
        words = parse_pada_words(pada)
        if len(words) < 2:
            raise ValueError(
                f"{mantra_id}: parsed fewer than two Pada words. "
                f"Check pada_dev_acc parsing: {pada!r}"
            )
        pairs = []
        for pair_no, (first, second) in enumerate(zip(words, words[1:]), 1):
            pair_count += 1
            pairs.append(
                '<article class="pair">'
                f'<div class="pair-number">क्रम {pair_no}</div>'
                f'<div class="pair-input">{esc(first)} <span>+</span> {esc(second)}</div>'
                f'{pair_html(engine, first, second)}</article>'
            )
        sections.append(
            '<section class="mantra">'
            f'<h2>{esc(mantra_id)} — क्रमपाठ</h2>'
            '<div class="source-label">मूल संहितापाठ</div>'
            f'<div class="source">{esc(samhita)}</div>'
            '<section class="half"><h3>पदक्रमात् क्रमपाठः</h3>'
            + "".join(pairs) + '</section></section>'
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
.half { margin: 14px 0 22px; }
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
<div class="subtitle">Aṣṭādhyāyī-based Sandhi candidates · sandhi 1.0.0</div>
<div class="notice">Each adjacent Pada pair is passed to the Aṣṭādhyāyī-based Sandhi package. The Pada data uses a single danda between individual words, so those dandas are parsed as separators, not treated as half-verse boundaries.
All returned forms and their Sūtra/process descriptions are displayed; no candidate
is silently selected. These are classical Sanskrit candidates, not automatically
certified Śākala Vedic forms. The original Saṃhitā is shown for comparison and is
never rewritten. Svara marks are removed only from package inputs. Ardha-ṛcā boundaries are not inferred from this field; they need a separate
boundary source before the report can claim to preserve them.</div>
__SECTIONS__
<footer>Generated from rigveda.json. Candidate report for traditional review; source JSON and original Saṃhitā remain unchanged.</footer>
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
