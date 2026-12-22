#!/usr/bin/env python3
"""Extract per-Richa Rishi, Devata and Chhanda metadata from Daithal.

The Devanagari SamhitaPatha Format 1 pages contain a
RishiDevChandas span inside each mantra row, plus a MantraNumbering span.
This script reads those annotations directly; it does not infer metadata
from the Sukta-level Anukramani heading and does not call an AI service.

Default: write richa-metadata-daithal-review.json for inspection.
Use --merge only after reviewing the generated file.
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
REVIEW_FILE = ROOT / "richa-metadata-daithal-review.json"
METADATA_FILE = ROOT / "richa-metadata.json"
HTML_CACHE = ROOT / "scripts" / "daithal-html-cache"

UPSTREAM_REPO = "daithal/saswara-rigveda"
UPSTREAM_BRANCH = "saswara-pages"
TREE_URL = (
    f"https://api.github.com/repos/{UPSTREAM_REPO}/git/trees/"
    f"{UPSTREAM_BRANCH}?recursive=1"
)
RAW_BASE = (
    f"https://raw.githubusercontent.com/{UPSTREAM_REPO}/"
    f"{UPSTREAM_BRANCH}/"
)
SOURCE_PAGE = (
    f"https://github.com/{UPSTREAM_REPO}/tree/{UPSTREAM_BRANCH}/"
    "Rigveda/SamhitaPatha/Devanagari/Ashtaka/Format1"
)
PAGE_PREFIX = "Rigveda/SamhitaPatha/Devanagari/Ashtaka/Format1/"
PAGE_RE = re.compile(r"RVS-Devanagari-F1-A\\d{2}-T[12]\\.html$")
REF_RE = re.compile(r"\\{([^{}]*)\\}")
CANONICAL_REF_RE = re.compile(r"^\\s*(\\d+)\\s*\\.\\s*(\\d+)\\s*\\.\\s*(\\d+)\\s*$")


def fetch_text(url: str) -> str:
    request = Request(url, headers={"User-Agent": "rigveda-samhita-richa-metadata/1.0"})
    with urlopen(request, timeout=60) as response:
        return response.read().decode("utf-8")


def download_page(upstream_path: str, refresh: bool) -> Path:
    local = HTML_CACHE / upstream_path
    local.parent.mkdir(parents=True, exist_ok=True)
    if local.exists() and not refresh:
        return local

    html = fetch_text(RAW_BASE + upstream_path)
    if not html.strip():
        raise RuntimeError(f"Empty upstream page: {upstream_path}")

    temporary = local.with_suffix(local.suffix + ".tmp")
    temporary.write_text(html, encoding="utf-8")
    temporary.replace(local)
    return local


class MantraParser(HTMLParser):
    """Collect the RishiDevChandas and MantraNumbering spans per table row."""

    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.in_row = False
        self.row_class = ""
        self.active_span = None
        self.span_parts = {}
        self.records = []
        self.rows_without_metadata = 0

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == "tr":
            self.in_row = True
            self.row_class = ""
            self.span_parts = {}

        if tag == "td" and self.in_row:
            classes = (attrs.get("class") or "").split()
            self.row_class = next(
                (name for name in classes if name.startswith("VargaStyle")),
                self.row_class,
            )

        if tag == "span" and self.in_row:
            classes = (attrs.get("class") or "").split()
            if "RishiDevChandas" in classes:
                self.active_span = "metadata"
                self.span_parts["metadata"] = []
            elif "MantraNumbering" in classes:
                self.active_span = "numbering"
                self.span_parts["numbering"] = []

    def handle_data(self, data):
        if self.active_span:
            self.span_parts.setdefault(self.active_span, []).append(data)

    def handle_endtag(self, tag):
        if tag == "span":
            self.active_span = None

        if tag == "tr" and self.in_row:
            self.process_row()
            self.in_row = False
            self.row_class = ""
            self.span_parts = {}

    def process_row(self):
        raw_metadata = "".join(self.span_parts.get("metadata", [])).strip()
        raw_numbering = "".join(self.span_parts.get("numbering", [])).strip()
        if not raw_metadata and not raw_numbering:
            return
        if not raw_metadata or not raw_numbering:
            self.rows_without_metadata += 1
            return

        # Numbering groups are:
        # {Ashtaka mantra counter}{Ashtaka.Adhyaya.Varga.Mantra}
        # {Mandala.Sukta.Mantra}{Ashtaka.Adhyaya.Varga.Mantra}
        # {global counter, Sukta counter, global counter}
        groups = REF_RE.findall(raw_numbering)
        if len(groups) < 3:
            self.rows_without_metadata += 1
            return

        match = CANONICAL_REF_RE.fullmatch(groups[2])
        if not match:
            self.rows_without_metadata += 1
            return

        fields = [part.strip() for part in raw_metadata.strip("{} ").split("|")]
        if len(fields) != 3 or not all(fields):
            self.rows_without_metadata += 1
            return

        mandala, sukta, mantra = (int(value) for value in match.groups())
        mantra_id = f"{mandala}.{sukta}.{mantra}"
        self.records.append({
            "id": mantra_id,
            "rishi": fields[0],
            "devata": fields[1],
            "chhanda": fields[2],
            "source": SOURCE_PAGE,
        })


def extract_page(upstream_path: str, refresh: bool):
    local = download_page(upstream_path, refresh)
    parser = MantraParser()
    parser.feed(local.read_text(encoding="utf-8"))
    parser.close()
    return parser.records, parser.rows_without_metadata


def collect_metadata(refresh: bool):
    print("Fetching Daithal repository file list...")
    tree = json.loads(fetch_text(TREE_URL))
    if tree.get("truncated"):
        raise RuntimeError("GitHub returned a truncated repository tree.")

    pages = sorted(
        item["path"]
        for item in tree.get("tree", [])
        if item.get("type") == "blob"
        and item["path"].startswith(PAGE_PREFIX)
        and PAGE_RE.fullmatch(Path(item["path"]).name)
    )
    if not pages:
        raise RuntimeError("No Devanagari Format 1 pages found.")

    print(f"Found {len(pages)} source pages.")
    collected = {}
    skipped = 0

    for index, page in enumerate(pages, 1):
        print(f"[{index}/{len(pages)}] {page}")
        records, missing = extract_page(page, refresh)
        skipped += missing
        for record in records:
            key = record["id"]
            previous = collected.get(key)
            if previous and previous != record:
                raise RuntimeError(f"Conflicting Daithal metadata for {key}: {previous} vs {record}")
            collected[key] = record

    ordered = dict(sorted(
        collected.items(),
        key=lambda item: tuple(int(part) for part in item[0].split(".")),
    ))
    print(f"Extracted {len(ordered)} mantra records; skipped/incomplete rows: {skipped}.")
    return ordered


def load_json(path: Path):
    if not path.exists():
        return {}
    data = json.loads(path.read_text(encoding="utf-8"))
    if not isinstance(data, dict):
        raise RuntimeError(f"{path.name} must contain a JSON object.")
    return data


def write_json(path: Path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = path.with_suffix(path.suffix + ".tmp")
    temporary.write_text(
        json.dumps(data, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    temporary.replace(path)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--refresh", action="store_true", help="Redownload cached source HTML.")
    parser.add_argument("--merge", action="store_true", help="Merge reviewed records into richa-metadata.json.")
    parser.add_argument("--overwrite", action="store_true", help="Replace existing mantra records (requires --merge).")
    parser.add_argument("--output", type=Path, default=REVIEW_FILE, help="Review JSON output path.")
    args = parser.parse_args()

    if args.overwrite and not args.merge:
        parser.error("--overwrite requires --merge")

    try:
        extracted = collect_metadata(args.refresh)
        if not extracted:
            raise RuntimeError("No per-mantra metadata was extracted.")

        if args.merge:
            existing = load_json(METADATA_FILE)
            merged = dict(existing)
            added = replaced = preserved = 0
            for key, value in extracted.items():
                if key not in merged:
                    merged[key] = value
                    added += 1
                elif args.overwrite:
                    merged[key] = value
                    replaced += 1
                else:
                    preserved += 1
            write_json(METADATA_FILE, merged)
            print(f"Merged into {METADATA_FILE.name}: {added} added, {replaced} replaced, {preserved} preserved.")
        else:
            write_json(args.output.resolve(), extracted)
            print(f"Review file written: {args.output.resolve()}")

        print(f"Cached source HTML: {HTML_CACHE}")
        return 0
    except (OSError, URLError, json.JSONDecodeError, RuntimeError) as exc:
        print(f"Error: {exc}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
