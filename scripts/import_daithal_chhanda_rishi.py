#!/usr/bin/env python3
"""Extract Sukta-level Chhanda–Rishi metadata from Daithal's Devanagari Rigveda.

The script reads only the Devanagari, Format 1 HTML pages from the upstream
SamhitaPatha. It uses the Mandala.Sukta.Mantra reference embedded in each
Sukta's first mantra to map the Sukta heading to this project's Sukta ID.

By default it writes a review file and does not change the live metadata:
    python scripts/import_daithal_chhanda_rishi.py

After reviewing the generated file, merge it explicitly:
    python scripts/import_daithal_chhanda_rishi.py --merge

Existing metadata is never overwritten unless --overwrite is also supplied.
Only Python's standard library is required.
"""

from __future__ import annotations

import argparse
import json
import re
import sys
from html.parser import HTMLParser
from pathlib import Path
from urllib.error import URLError
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parent.parent
METADATA_FILE = ROOT / "chhanda-rishi-devata.json"
REVIEW_FILE = ROOT / "chhanda-rishi-daithal-review.json"

UPSTREAM_REPO = "daithal/saswara-rigveda"
UPSTREAM_BRANCH = "saswara-pages"
UPSTREAM_TREE_URL = (
    f"https://api.github.com/repos/{UPSTREAM_REPO}/git/trees/"
    f"{UPSTREAM_BRANCH}?recursive=1"
)
UPSTREAM_RAW_BASE = (
    f"https://raw.githubusercontent.com/{UPSTREAM_REPO}/{UPSTREAM_BRANCH}/"
)
UPSTREAM_SOURCE_URL = (
    f"https://github.com/{UPSTREAM_REPO}/tree/{UPSTREAM_BRANCH}/"
    "Rigveda/SamhitaPatha/Devanagari/Ashtaka/Format1"
)
PAGE_PREFIX = "Rigveda/SamhitaPatha/Devanagari/Ashtaka/Format1/"
MANTRA_REF_RE = re.compile(r"\{\s*(\d+)\s*\.\s*(\d+)\s*\.\s*(\d+)\s*\}")
SUKTA_INDEX_RE = re.compile(r"^\s*\[\s*\d+\s*\]\s*")


def fetch_text(url: str) -> str:
    request = Request(url, headers={"User-Agent": "rigveda-samhita-chhanda-import/1.0"})
    with urlopen(request, timeout=45) as response:
        return response.read().decode("utf-8")


class SuktaHeadingParser(HTMLParser):
    """Collect each SuktaLabel and its following first mantra reference."""

    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.rows: list[dict[str, str]] = []
        self.in_row = False
        self.row_class = ""
        self.row_text: list[str] = []
        self.current_heading: str | None = None
        self.in_numbering = False
        self.numbering_text: list[str] = []

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        attrs_dict = dict(attrs)
        if tag == "tr":
            self.in_row = True
            self.row_class = attrs_dict.get("class") or ""
            self.row_text = []
        if self.in_row and tag == "span" and attrs_dict.get("class") == "MantraNumbering":
            self.in_numbering = True
            self.numbering_text = []

    def handle_data(self, data: str) -> None:
        if self.in_row:
            self.row_text.append(data)
        if self.in_numbering:
            self.numbering_text.append(data)

    def handle_endtag(self, tag: str) -> None:
        if tag == "span" and self.in_numbering:
            self.in_numbering = False
            if self.current_heading:
                numbering = "".join(self.numbering_text)
                # The second tuple is the canonical {Mandala.Sukta.Mantra} ref.
                groups = re.findall(r"\\{([^{}]*)\\}", numbering)
                canonical = groups[1] if len(groups) >= 2 else ""
                match = re.fullmatch(
                    r"\\s*(\\d+)\\s*\\.\\s*(\\d+)\\s*\\.\\s*(\\d+)\\s*",
                    canonical,
                )
                if match:
                    mandala, sukta, _mantra = match.groups()
                    self.rows.append({
                        "id": f"{int(mandala)}.{int(sukta)}",
                        "heading": self.current_heading,
                    })
                self.current_heading = None

        if tag == "tr" and self.in_row:
            text = " ".join("".join(self.row_text).split())
            if "SuktaLabel" in self.row_class:
                self.current_heading = SUKTA_INDEX_RE.sub("", text).strip()
                # A new heading supersedes a malformed heading with no mantra.
            self.in_row = False
            self.row_class = ""
            self.row_text = []


def extract_from_page(path: str) -> list[dict[str, str]]:
    html = fetch_text(UPSTREAM_RAW_BASE + path)
    parser = SuktaHeadingParser()
    parser.feed(html)
    return parser.rows


def collect_candidates() -> dict[str, dict[str, str]]:
    tree = json.loads(fetch_text(UPSTREAM_TREE_URL))
    if tree.get("truncated"):
        raise RuntimeError("GitHub returned a truncated source tree; refusing partial extraction.")

    paths = sorted(
        item["path"]
        for item in tree.get("tree", [])
        if item.get("type") == "blob"
        and item["path"].startswith(PAGE_PREFIX)
        and re.fullmatch(r"RVS-Devanagari-F1-A\d{2}-T[12]\.html", Path(item["path"]).name)
    )
    if not paths:
        raise RuntimeError(f"No Devanagari Format 1 pages found under {PAGE_PREFIX}")

    candidates: dict[str, dict[str, str]] = {}
    for index, path in enumerate(paths, start=1):
        print(f"[{index}/{len(paths)}] Reading {path}", file=sys.stderr)
        for row in extract_from_page(path):
            sukta_id = row["id"]
            text = f"॥ {row['heading']} ॥"
            if sukta_id in candidates and candidates[sukta_id]["text"] != text:
                raise RuntimeError(
                    f"Conflicting headings found for Sukta {sukta_id}; "
                    "review the upstream pages before importing."
                )
            candidates[sukta_id] = {
                "text": text,
                "source": UPSTREAM_SOURCE_URL,
            }

    return dict(sorted(candidates.items(), key=lambda item: tuple(map(int, item[0].split(".")))))


def load_metadata() -> dict:
    if not METADATA_FILE.exists():
        return {}
    with METADATA_FILE.open(encoding="utf-8") as handle:
        data = json.load(handle)
    if not isinstance(data, dict):
        raise RuntimeError(f"{METADATA_FILE.name} must contain a JSON object.")
    return data


def write_json(path: Path, data: dict) -> None:
    with path.open("w", encoding="utf-8", newline="\n") as handle:
        json.dump(data, handle, ensure_ascii=False, indent=2)
        handle.write("\n")


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--merge", action="store_true",
        help="Merge extracted entries into chhanda-rishi-devata.json.",
    )
    parser.add_argument(
        "--overwrite", action="store_true",
        help="With --merge, replace existing Sukta entries (default: keep them).",
    )
    parser.add_argument(
        "--output", type=Path, default=REVIEW_FILE,
        help=f"Review JSON output path (default: {REVIEW_FILE.name}).",
    )
    args = parser.parse_args()

    if args.overwrite and not args.merge:
        parser.error("--overwrite can only be used together with --merge")

    try:
        candidates = collect_candidates()
        existing = load_metadata()
    except (OSError, URLError, json.JSONDecodeError, RuntimeError) as exc:
        print(f"Error: {exc}", file=sys.stderr)
        return 1

    if not candidates:
        print("No Sukta headings were extracted; no files changed.", file=sys.stderr)
        return 1

    new_ids = [key for key in candidates if key not in existing]
    conflicts = [key for key in candidates if key in existing and existing[key] != candidates[key]]

    print(f"\nExtracted {len(candidates)} Sukta headings.")
    print(f"Already present: {len(candidates) - len(new_ids) - len(conflicts)}")
    print(f"New IDs: {len(new_ids)}")
    print(f"Different from existing entries: {len(conflicts)}")

    if args.merge:
        merged = dict(existing)
        for key, value in candidates.items():
            if key not in merged or args.overwrite:
                merged[key] = {"text": value["text"]}
        write_json(METADATA_FILE, merged)
        print(f"Merged into {METADATA_FILE.relative_to(ROOT)}")
        if conflicts and not args.overwrite:
            print("Existing differing entries were preserved; use --overwrite only after review.")
    else:
        write_json(args.output.resolve(), candidates)
        print(f"Review data written to {args.output}")

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
