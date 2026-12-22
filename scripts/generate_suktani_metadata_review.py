#!/usr/bin/env python3
"""Build a reviewable, AI-ready Richa-metadata brief for every Suktani.

This tool does not invent Sanskrit grammar or alter app data. It resolves each
Suktani section against richa-metadata.json, groups adjacent selected mantras
with identical Daithal metadata, and writes structured inputs for composing
Anukramani-style introductions in a separately reviewed step.

Usage:
  python scripts/generate_suktani_metadata_review.py
  python scripts/generate_suktani_metadata_review.py --output /tmp/review.json
  ollama pull gemma4:26b
  python scripts/generate_suktani_metadata_review.py --ollama --model gemma4:26b
"""
from __future__ import annotations

import argparse
import json
import re
from pathlib import Path
from urllib.error import URLError
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parent.parent
SUKTAS_FILE = ROOT / "suktas.json"
METADATA_FILE = ROOT / "richa-metadata.json"
DEFAULT_OUTPUT = ROOT / "suktani-metadata-review.json"


def load_json(path: Path):
    with path.open(encoding="utf-8") as stream:
        return json.load(stream)


def canonical_key(mandala: int, sukta: int, mantra: int) -> str:
    return f"{mandala}.{sukta}.{mantra}"


def mantra_number(value):
    """Return (whole mantra number, optional ardha suffix) from 5 or '5.1'."""
    if isinstance(value, int):
        return value, None
    match = re.fullmatch(r"\s*(\d+)(?:\.(\d+))?\s*", str(value))
    if not match:
        raise ValueError(f"Unsupported mantra reference: {value!r}")
    return int(match.group(1)), match.group(2)


def metadata_for(metadata, key):
    record = metadata.get(key)
    if not record:
        return None
    return {
        "rishi": record.get("rishi", ""),
        "devata": record.get("devata", ""),
        "chhanda": record.get("chhanda", ""),
    }


def metadata_signature(record):
    return tuple(record.get(field, "") for field in ("rishi", "devata", "chhanda"))


def group_adjacent(records):
    groups = []
    for item in records:
        signature = metadata_signature(item["metadata"]) if item["metadata"] else None
        if groups:
            previous = groups[-1]
            previous_signature = (
                metadata_signature(previous["metadata"])
                if previous["metadata"] else None
            )
            if (
                signature is not None
                and signature == previous_signature
                and item["mantra_number"] == previous["_last_number"] + 1
                and item["ardha"] is None
                and previous["_last_ardha"] is None
            ):
                previous["mantras"].append(item["ref"])
                previous["to"] = item["ref"]
                previous["_last_number"] = item["mantra_number"]
                previous["_last_ardha"] = item["ardha"]
                continue

        groups.append({
            "from": item["ref"],
            "to": item["ref"],
            "mantras": [item["ref"]],
            "metadata": item["metadata"],
            "_last_number": item["mantra_number"],
            "_last_ardha": item["ardha"],
        })
    for group in groups:
        group.pop("_last_number", None)
        group.pop("_last_ardha", None)
    return groups


def resolve_section(section, metadata):
    if "mandala" not in section or "sukta" not in section:
        return {
            "source": dict(section),
            "status": "unsupported-non-rigveda-section",
            "selected_count": 0,
            "groups": [],
            "missing": [],
        }

    mandala, sukta = int(section["mandala"]), int(section["sukta"])
    if "mantras" in section:
        refs = [mantra_number(value) for value in section["mantras"]]
    else:
        prefix = f"{mandala}.{sukta}."
        discovered = sorted(
            (int(key[len(prefix):]), None)
            for key in metadata
            if key.startswith(prefix) and key[len(prefix):].isdigit()
        )
        refs = discovered

    resolved, missing = [], []
    for number, ardha in refs:
        key = canonical_key(mandala, sukta, number)
        ref = key + (f".{ardha}" if ardha is not None else "")
        record = metadata_for(metadata, key)
        item = {
            "ref": ref,
            "mantra_number": number,
            "ardha": ardha,
            "metadata": record,
        }
        resolved.append(item)
        if record is None or not all(record.values()):
            missing.append(ref)

    return {
        "source": dict(section),
        "status": "resolved" if not missing else "incomplete-metadata",
        "selected_count": len(resolved),
        "mantra_metadata": [
            {
                "ref": item["ref"],
                "rishi": (item["metadata"] or {}).get("rishi", ""),
                "devata": (item["metadata"] or {}).get("devata", ""),
                "chhanda": (item["metadata"] or {}).get("chhanda", ""),
                "metadata_complete": bool(
                    item["metadata"] and all(item["metadata"].values())
                ),
            }
            for item in resolved
        ],
        "groups": group_adjacent(resolved),
        "missing": missing,
    }



def ollama_chat(base_url, model, messages, timeout):
    """Call a locally running Ollama chat endpoint and require JSON output."""
    url = base_url.rstrip("/") + "/api/chat"
    payload = {
        "model": model,
        "messages": messages,
        "stream": False,
        "format": "json",
        "options": {"temperature": 0.2},
    }
    request = Request(
        url,
        data=json.dumps(payload, ensure_ascii=False).encode("utf-8"),
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    try:
        with urlopen(request, timeout=timeout) as response:
            result = json.loads(response.read().decode("utf-8"))
    except URLError as exc:
        raise RuntimeError(
            f"Could not reach Ollama at {url}. Start Ollama and pull the model first. "
            f"Details: {exc}"
        ) from exc
    content = result.get("message", {}).get("content", "")
    if not content:
        raise RuntimeError("Ollama returned an empty message.")
    try:
        return json.loads(content)
    except json.JSONDecodeError as exc:
        raise RuntimeError(
            "Ollama did not return valid JSON. Try again or use another model."
        ) from exc


def compose_and_review_with_ollama(sukta, base_url, model, timeout):
    """Draft Sanskrit, then run a separate local-model critique pass."""
    source = {
        "suktani_id": sukta.get("id"),
        "suktani_name": sukta.get("name"),
        "sections_in_original_order": sukta.get("sections", []),
        "selected_richa_count": sukta.get("selected_richa_count", 0),
        "missing_metadata": sukta.get("missing_metadata", []),
        "metadata_groups": [
            {
                "section_index": index + 1,
                "source_section": section.get("source"),
                "status": section.get("status"),
                "mantra_metadata": section.get("mantra_metadata", []),
                "groups": section.get("groups", []),
                "missing": section.get("missing", []),
            }
            for index, section in enumerate(sukta.get("sections", []))
        ],
    }
    system = (
        "You are assisting with a scholarly Sanskrit editorial task. "
        "Read and write Devanagari correctly; do not transliterate Sanskrit into "
        "Roman script. Work in classical Sanskrit and Devanagari. Treat the supplied Daithal "
        "Rishi, Devata and Chhanda strings as immutable source data. Never add, "
        "remove, reinterpret, transliterate, or silently correct them. Do not "
        "invent missing metadata. Compose only from the supplied groups and "
        "preserve their order and distinctions. If a grammatical form, genitive, "
        "compound, sandhi, or metre name is uncertain, say so explicitly rather "
        "than guessing. This is a draft for a human Sanskrit reviewer, not an "
        "authoritative Vedic statement. Return only JSON."
    )
    draft = ollama_chat(
        base_url, model,
        [
            {"role": "system", "content": system},
            {"role": "user", "content": (
                "First preserve and present the complete per-mantra metadata list "
                "(Richa reference, Chhanda, Rishi, Devata) exactly as supplied. "
                "Then attempt a concise Anukramani-style Sanskrit introduction in "
                "Devanagari, based only on this JSON source:\n"
                + json.dumps(source, ensure_ascii=False, indent=2)
                + "\nReturn JSON with keys: devanagari_script_check (string), "
                "per_mantra_metadata (array; repeat each supplied ref and its exact "
                "rishi/devata/chhanda values without edits), draft_devanagari (string "
                "or empty string if you cannot compose reliably), composition_status "
                "(one of 'drafted-needs-review', 'metadata-list-only'), literal_basis "
                "(string), grammatical_choices (array of strings), uncertainties "
                "(array of strings), source_data_warnings (array of strings). "
                "If metadata is missing or you cannot compose a defensible Sanskrit "
                "sentence, leave draft_devanagari empty and use metadata-list-only. "
                "Never replace the per-mantra metadata list with the prose draft."
            )},
        ],
        timeout,
    )
    critique = ollama_chat(
        base_url, model,
        [
            {"role": "system", "content": (
                "You are a cautious Sanskrit proofreader reviewing a machine-generated "
                "draft for a Vedic Anukramani. Do not rewrite source metadata. Check "
                "agreement, case endings, compounds, sandhi, metre terminology, "
                "whether all supplied groups are represented, and whether anything "
                "was invented. You are not an authority on Vedic recension-specific "
                "conventions. Be conservative and return only JSON."
            )},
            {"role": "user", "content": (
                "Review the draft against the immutable source and report concerns. "
                "Do not certify correctness merely because the draft sounds plausible.\n"
                + json.dumps({"source": source, "draft": draft}, ensure_ascii=False, indent=2)
                + "\nReturn JSON with keys: verdict (one of "
                "'needs-human-review', 'major-concerns', 'no-obvious-issues'), "
                "issues (array of strings), omitted_source_groups (array of strings), "
                "possible_inventions (array of strings), reviewer_note (string)."
            )},
        ],
        timeout,
    )
    return {
        "provider": "ollama-local",
        "model": model,
        "draft": draft,
        "model_self_review": critique,
        "human_approval_required": True,
        "source_metadata_modified": False,
        "fallback": "per-mantra Daithal metadata list remains available independently of the Sanskrit draft",
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--suktas", type=Path, default=SUKTAS_FILE)
    parser.add_argument("--metadata", type=Path, default=METADATA_FILE)
    parser.add_argument("--output", type=Path, default=DEFAULT_OUTPUT)
    parser.add_argument(
        "--ollama", action="store_true",
        help="Use a locally running Ollama model to draft and self-review Sanskrit."
    )
    parser.add_argument(
        "--model", default="gemma4:26b",
        help="Ollama model tag (default: gemma4:26b)."
    )
    parser.add_argument(
        "--ollama-url", default="http://localhost:11434",
        help="Local Ollama server URL."
    )
    parser.add_argument(
        "--ollama-timeout", type=int, default=900,
        help="Timeout in seconds for each local model request."
    )
    args = parser.parse_args()

    suktas = load_json(args.suktas)
    metadata = load_json(args.metadata)
    report = {
        "source": "Daithal per-Richa metadata (richa-metadata.json)",
        "purpose": "Review input for composing Suktani Anukramani-style introductions.",
        "generation_policy": (
            "Do not infer or silently normalize Sanskrit forms. Compose a draft "
            "from the groups, then have a Sanskrit-knowing reviewer approve it."
        ),
        "suktas": [],
    }

    for sukta in suktas:
        sections = [
            resolve_section(section, metadata)
            for section in sukta.get("sections", [])
        ]
        report["suktas"].append({
            "id": sukta.get("id"),
            "name": sukta.get("name"),
            "slug": sukta.get("slug"),
            "preserve_existing_sukta_metadata": bool(sukta.get("showSuktaMetadata")),
            "sections": sections,
            "selected_richa_count": sum(s["selected_count"] for s in sections),
            "missing_metadata": [
                ref for section in sections for ref in section["missing"]
            ],
            "composition_prompt": (
                "Compose a concise Sanskrit Anukramani-style introduction using "
                "only the supplied section order and Rishi/Devata/Chhanda groups. "
                "Keep distinct source-sukta groups distinct where required; do "
                "not fabricate genitives, sandhi, or metre names. Return a draft "
                "and flag any grammatical choice requiring human review."
            ),
        })

    if args.ollama:
        for sukta in report["suktas"]:
            print(f"Ollama drafting and reviewing: {sukta.get('name') or sukta.get('id')}")
            sukta["ollama_review"] = compose_and_review_with_ollama(
                sukta, args.ollama_url, args.model, args.ollama_timeout
            )

    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(
        json.dumps(report, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    section_count = sum(len(s["sections"]) for s in report["suktas"])
    missing_count = sum(len(s["missing_metadata"]) for s in report["suktas"])
    print(
        f"Wrote {args.output}: {len(report['suktas'])} Suktani, "
        f"{section_count} sections, {missing_count} unresolved Richa references."
    )


if __name__ == "__main__":
    main()
