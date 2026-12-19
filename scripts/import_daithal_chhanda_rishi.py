
#!/usr/bin/env python3
"""Import Daithal Rigveda Sukta headings.

Downloads and caches HTML pages, extracts Sukta headings,
and maps them using the canonical Mandala.Sukta.Mantra reference.

Default:
    python scripts/import_daithal_chhanda_rishi.py

Force fresh HTML downloads:
    python scripts/import_daithal_chhanda_rishi.py --refresh

Merge:
    python scripts/import_daithal_chhanda_rishi.py --merge

Overwrite:
    python scripts/import_daithal_chhanda_rishi.py --merge --overwrite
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

HTML_CACHE = ROOT / "scripts" / "daithal-html-cache"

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

PAGE_PREFIX = (
    "Rigveda/SamhitaPatha/Devanagari/Ashtaka/Format1/"
)

PAGE_PATTERN = re.compile(
    r"RVS-Devanagari-F1-A\d{2}-T[12]\.html"
)

SUKTA_INDEX_RE = re.compile(
    r"^\s*\[\s*\d+\s*\]\s*"
)

REF_RE = re.compile(
    r"\{\s*([^{}]*)\s*\}"
)

CANONICAL_REF_RE = re.compile(
    r"^\s*(\d+)\s*\.\s*(\d+)\s*\.\s*(\d+)\s*$"
)


def fetch_text(url: str) -> str:
    request = Request(
        url,
        headers={
            "User-Agent": "rigveda-samhita-chhanda-import/3.0"
        },
    )

    with urlopen(request, timeout=60) as response:
        return response.read().decode("utf-8")


def download_html(path: str, refresh: bool = False) -> Path:
    """Download HTML or reuse the cached copy."""

    local_path = HTML_CACHE / path
    local_path.parent.mkdir(parents=True, exist_ok=True)

    if local_path.exists() and not refresh:
        print(f"    Using cache: {local_path.name}")
        return local_path

    url = UPSTREAM_RAW_BASE + path
    print(f"    Downloading: {url}")

    html = fetch_text(url)

    if not html.strip():
        raise RuntimeError(f"Empty HTML downloaded: {path}")

    temp_path = local_path.with_suffix(".html.tmp")

    temp_path.write_text(
        html,
        encoding="utf-8",
    )

    temp_path.replace(local_path)

    print(
        f"    Saved: {local_path.stat().st_size:,} bytes"
    )

    return local_path


class SuktaHeadingParser(HTMLParser):

    def __init__(self):
        super().__init__(convert_charrefs=True)

        self.rows = []

        self.in_row = False
        self.row_classes = set()
        self.row_text = []

        self.in_numbering = False
        self.numbering_text = []

        self.current_heading = None
        self.results = []

    def handle_starttag(self, tag, attrs):

        attrs = dict(attrs)

        if tag == "tr":
            self.in_row = True
            self.row_classes = set()
            self.row_text = []

        # SuktaLabel is on TD, not TR.
        if tag == "td" and self.in_row:
            classes = (attrs.get("class") or "").split()
            self.row_classes.update(classes)

        if tag == "span" and self.in_row:
            classes = (attrs.get("class") or "").split()

            if "MantraNumbering" in classes:
                self.in_numbering = True
                self.numbering_text = []

    def handle_data(self, data):

        if self.in_row:
            self.row_text.append(data)

        if self.in_numbering:
            self.numbering_text.append(data)

    def handle_endtag(self, tag):

        if tag == "span" and self.in_numbering:
            self.in_numbering = False

            self.rows_numbering = (
                "".join(self.numbering_text)
            )

        if tag == "tr" and self.in_row:
            text = " ".join(
                "".join(self.row_text).split()
            )

            self.process_row(
                self.row_classes,
                text,
                getattr(self, "rows_numbering", ""),
            )

            self.in_row = False
            self.row_classes = set()
            self.row_text = []
            self.rows_numbering = ""

    def process_row(self, classes, text, numbering):

        # A Sukta heading row.
        if "SuktaLabel" in classes:

            self.current_heading = SUKTA_INDEX_RE.sub(
                "",
                text,
            ).strip()

            return

        # Ignore rows until a heading has been found.
        if not self.current_heading:
            return

        if not numbering:
            return

        groups = REF_RE.findall(numbering)

        # Numbering convention:
        # groups[0] = Ashtaka reference
        # groups[1] = Mandala.Sukta.Mantra (NOT canonical here)
        # Actually the source has a leading {1/11} counter,
        # followed by four structured references:
        #
        # {1/11}
        # {5.1.1.1}
        # {6.62.1}
        # {6.6.1.1}
        # {1, 503, 5016}
        #
        # Therefore groups[2] is Mandala.Sukta.Mantra.

        if len(groups) < 3:
            return

        match = CANONICAL_REF_RE.fullmatch(groups[2])

        if not match:
            return

        mandala, sukta, mantra = match.groups()

        self.results.append({
            "id": f"{int(mandala)}.{int(sukta)}",
            "heading": self.current_heading,
            "first_mantra": int(mantra),
        })

        self.current_heading = None

    def extract(self):
        return self.results


def extract_from_page(path: str, refresh: bool = False):

    local_path = download_html(path, refresh)

    html = local_path.read_text(encoding="utf-8")

    parser = SuktaHeadingParser()
    parser.feed(html)
    parser.close()

    return parser.extract()


def collect_candidates(refresh: bool = False):

    print("\nFetching upstream repository tree...")

    tree = json.loads(
        fetch_text(UPSTREAM_TREE_URL)
    )

    if tree.get("truncated"):
        raise RuntimeError(
            "GitHub returned a truncated tree."
        )

    paths = sorted(
        item["path"]
        for item in tree.get("tree", [])
        if item.get("type") == "blob"
        and item["path"].startswith(PAGE_PREFIX)
        and PAGE_PATTERN.fullmatch(
            Path(item["path"]).name
        )
    )

    if not paths:
        raise RuntimeError(
            "No matching HTML files found."
        )

    print(f"\nFound {len(paths)} HTML files.")
    print(f"Cache: {HTML_CACHE}\n")

    candidates = {}

    for index, path in enumerate(paths, 1):

        print(
            f"\n[{index}/{len(paths)}] {path}"
        )

        rows = extract_from_page(path, refresh)

        print(
            f"    Extracted: {len(rows)} headings"
        )

        for row in rows:

            sukta_id = row["id"]
            heading = f"॥ {row['heading']} ॥"

            if sukta_id in candidates:

                if candidates[sukta_id]["text"] != heading:
                    raise RuntimeError(
                        f"Conflicting heading for {sukta_id}"
                    )

                continue

            candidates[sukta_id] = {
                "text": heading,
                "source": UPSTREAM_SOURCE_URL,
            }

    return dict(
        sorted(
            candidates.items(),
            key=lambda item: tuple(
                map(int, item[0].split("."))
            ),
        )
    )


def load_metadata():

    if not METADATA_FILE.exists():
        return {}

    with METADATA_FILE.open(encoding="utf-8") as handle:
        data = json.load(handle)

    if not isinstance(data, dict):
        raise RuntimeError(
            "Metadata file must contain a JSON object."
        )

    return data


def write_json(path: Path, data: dict):

    path.parent.mkdir(parents=True, exist_ok=True)

    temp_path = path.with_suffix(
        path.suffix + ".tmp"
    )

    with temp_path.open(
        "w",
        encoding="utf-8",
        newline="\n",
    ) as handle:

        json.dump(
            data,
            handle,
            ensure_ascii=False,
            indent=2,
        )

        handle.write("\n")

    temp_path.replace(path)


def main():

    parser = argparse.ArgumentParser(
        description=__doc__
    )

    parser.add_argument(
        "--merge",
        action="store_true",
        help="Merge into live metadata.",
    )

    parser.add_argument(
        "--overwrite",
        action="store_true",
        help="Overwrite existing entries.",
    )

    parser.add_argument(
        "--refresh",
        action="store_true",
        help="Download all HTML files again.",
    )

    parser.add_argument(
        "--output",
        type=Path,
        default=REVIEW_FILE,
    )

    args = parser.parse_args()

    if args.overwrite and not args.merge:
        parser.error(
            "--overwrite requires --merge"
        )

    try:

        candidates = collect_candidates(
            refresh=args.refresh
        )

        if not candidates:
            print(
                "\nNo headings extracted. No files changed.",
                file=sys.stderr,
            )
            return 1

        existing = load_metadata()

    except (
        OSError,
        URLError,
        json.JSONDecodeError,
        RuntimeError,
    ) as exc:

        print(f"\nError: {exc}", file=sys.stderr)
        return 1

    new_ids = [
        key for key in candidates
        if key not in existing
    ]

    conflicts = [
        key for key in candidates
        if key in existing
        and existing[key] != candidates[key]
    ]

    print("\n========== SUMMARY ==========")
    print(f"Extracted: {len(candidates)}")
    print(f"New IDs: {len(new_ids)}")
    print(f"Already present: {len(candidates) - len(new_ids) - len(conflicts)}")
    print(f"Different from existing: {len(conflicts)}")

    if args.merge:

        merged = dict(existing)

        for key, value in candidates.items():

            if key not in merged or args.overwrite:
                merged[key] = {
                    "text": value["text"]
                }

        write_json(
            METADATA_FILE,
            merged,
        )

        print(
            f"\nMerged into {METADATA_FILE.name}"
        )

        if conflicts and not args.overwrite:
            print(
                "Existing differing entries were preserved."
            )

    else:

        write_json(
            args.output.resolve(),
            candidates,
        )

        print(
            f"\nReview file: {args.output.resolve()}"
        )

    print(f"HTML cache: {HTML_CACHE}")

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
