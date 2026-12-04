# ऋग्वेद संहिता

A clean, offline-capable web reader for the Rigveda Samhita — with Udātta/Anudātta svaras, Pada Pāṭha, dual indexing by Maṇḍala/Sūkta and Aṣṭaka/Adhyāya, and full-text search in both Devanāgarī and transliteration.

**→ [Open the reader](https://deeplearningforsanskrit.github.io/rigveda-samhita/)**

---

## Features

**Reading**
- Browse all 10,552 mantras across 10 Maṇḍalas and 1,028 Sūktas
- Samhitā Pāṭha with Vedic accent marks (Udātta ॑, Anudātta ॒)
- Toggle Pada Pāṭha alongside the Samhitā text
- Navigate by Maṇḍala/Sūkta or Aṣṭaka/Adhyāya/Varga — switch modes freely
- Tap any mantra text or ref to copy it to clipboard; long-press on mobile

**Search**
- Search in Devanāgarī script or Roman transliteration
- Three-tier matching: exact → space-insensitive compact → fuzzy (Levenshtein)
- Filter results by Maṇḍala, Aṣṭaka, or Adhyāya
- Click any search result to jump directly to it in context

**Offline / PWA**
- Installable as a Progressive Web App on Android, iOS, and desktop
- Full offline support via Service Worker — works without a network connection after first load
- Auto-updates: on every page load while online, the app checks `version.json` on the server and busts the cache if a new version is available — no manual refresh needed

**Typography**
- Rendered in [Tiro Devanāgarī Sanskrit](https://fonts.google.com/specimen/Tiro+Devanagari+Sanskrit), designed for classical Sanskrit texts
- Collapsible header for distraction-free reading on small screens

---

## Project Structure

```
rigveda-samhita/
├── index.html       # App shell and layout
├── app.js           # All rendering, search, navigation logic
├── style.css        # Styling and typography
├── rigveda.json     # Full text data (Samhitā + Pada Pāṭha, with accents)
├── sw.js            # Service Worker with version-aware cache busting
├── manifest.json    # PWA manifest
├── version.json     # Cache version string — bump to push updates to users
└── scripts/         # Data processing scripts (Python)
```

---

## Release and Preview Versioning

Keep production release versions separate from pull-request preview identifiers. Preview builds are for testing and must never consume or change the production semantic-version sequence.

- **Production releases:** use semantic versioning, such as `v1.8.0`. Update the app's displayed release version and release metadata only for an actual production release.
- **Pull-request previews:** identify each preview by its PR number, using `preview-<PR number>` (for example, `preview-29`). Do not label a preview as `v1.8.0` or increment the production release version for preview-only changes.
- **Cache isolation:** preview builds must use a distinct cache identifier, such as `rigveda-preview-29`, rather than the production cache identifier. This prevents a preview Service Worker/cache from interfering with the installed production PWA.
- **Production cache:** for a production release, set `version.json` to a release-specific cache identifier, such as `rigveda-v1.8.0`.
- **Before publishing:** verify that the displayed app version, `version.json`, and deployment target all describe the same build type (production release or PR preview).

The PR preview deployment URL currently follows the pattern `/pr-preview/pr-<PR number>/`. Keep that deployment identifier independent of the production release version.


---

## Development Roadmap (v1.9.0)

Version **1.8.x** is reserved for bug fixes and small, low-risk improvements. The larger performance, architecture, and reading-experience initiative begins with **v1.9.0**. Implement it as small, independently testable pull requests; do not combine the entire roadmap into one change.

### Roadmap

1. **PR 1 — Data loading optimisation**
   - Precache the Devanāgarī dataset as the default dataset.
   - Fetch Kannada and Telugu datasets only when the user selects those scripts.
   - Let the Service Worker cache alternate datasets on first successful fetch so they remain available offline afterwards.
   - Verify repeat script switches use the cached response and do not download the same dataset again.
   - Preserve the existing reader, search, transliteration, and script-switching behaviour.

2. **PR 2 — Dataset deduplication investigation**
   - Test whether Kannada and Telugu can be generated deterministically from Devanāgarī.
   - Compare every converted verse against the existing datasets, including all Vedic accent marks and special characters.
   - Do not remove either dataset unless the comparison is fully successful and reviewed.

3. **PR 3 — Search performance investigation and optimisation**
   - Measure current indexing and search performance before changing implementation.
   - Evaluate moving index construction and fuzzy matching into a Web Worker.
   - Consider a length-difference prefilter and Pada Pāṭha indexing.
   - Preserve existing search ranking and matching behaviour unless regression tests demonstrate that a change is correct. Search accuracy takes priority over speed; performance changes are not a reason to alter ranking.

4. **PR 4 — Code architecture and automated tests**
   - Split the application into focused ES modules (data, search, i18n, and UI).
   - Add Node unit tests for pure functions and Playwright smoke tests for each UI language.
   - Include regression cases for Vedic accents, transliteration, references, Khandas, and existing search behaviour.

5. **PR 5 — Reading experience**
   - Remember the last-read location and scroll position, and offer a Continue Reading action.
   - Add font-size and light/dark/sepia controls.
   - Improve auto-scroll with a slider, tap-to-pause, and Wake Lock where supported, with graceful fallback.

6. **PR 6 — Search and navigation UX**
   - Show result counts, contextual snippets, highlighted matches, and the match mode (exact, compact, or fuzzy).
   - Add recent jumps and type-ahead navigation with Enter-to-submit.
   - Explain informational badges with accessible tap-to-explain help.
   - Improve copy output to include the reference and a link, and announce copy feedback accessibly.

### Cross-PR requirements

- Preserve offline functionality. A dataset becomes available offline after it has been successfully downloaded and cached; do not imply that an unselected, never-downloaded script is available offline.
- Avoid repeat downloads when a resource is already cached.
- Preserve saved user preferences across app restarts.
- Test on mobile browsers and the installed mobile PWA, as well as desktop.
- Record before/after measurements when making performance changes.
- Keep PRs focused, independently reviewable, and independently testable. Do not merge until the relevant regression and offline checks pass.

### Search stability policy

Search is a critical feature. Do not change matching rules, ranking, transliteration, or result ordering as part of general performance work. First establish a baseline and regression tests; then make narrowly scoped changes only when their correctness is demonstrated.

---

## Pushing an Update

To force all users to fetch fresh assets after a deployment:

1. Edit `version.json` and increment the production cache version for a production deployment, for example:
   ```json
   { "cache_version": "rigveda-v1.8.0" }
   ```
2. Commit and push. The next time a user opens the app while online, the old cache is deleted and all assets are re-fetched automatically.

For PR previews, use the PR-specific cache identifier described in [Release and Preview Versioning](#release-and-preview-versioning), not the production release identifier.

---

## Data

The text is stored in `rigveda.json` — a flat key-value structure keyed by Rik number (`MM.SSS.RR`), with each entry containing:

- `text` / `samh_dev_acc` — Samhitā text in Devanāgarī with Vedic accent Unicode marks
- `pada_dev_acc` / `pada_patha` — Pada Pāṭha
- `rik_num` — Maṇḍala.Sūkta.Mantra reference
- `ashtaka_ref` — Aṣṭaka.Adhyāya.Varga.Ṛcā reference

The accent marks use standard Unicode: `U+0951` (Udātta), `U+0952` (Anudātta), and the Vedic Extensions block `U+1CD0–U+1CFA`.


### Script dataset deduplication investigation (PR 2)

A read-only comparison utility is available at `scripts/compare_script_datasets.py`. Run it from the repository root with:

```bash
python scripts/compare_script_datasets.py
python scripts/compare_script_datasets.py --json
```

The utility applies the same fixed-codepoint conversion currently used by `app.js` and compares every entry key, the Samhita text, the accent-bearing Samhita field, the Pada Patha field, and non-text metadata. It reports exact differences separately from differences that disappear when single and double danda punctuation is treated as equivalent. It does not edit any dataset.

**Initial comparison of the deployed datasets (10,587 entries in each file):**

| Script / field | Exact differences | Danda-only differences | Other differences |
|---|---:|---:|---:|
| Kannada — `text` | 10,574 | 10,572 | 2 |
| Kannada — `samh_dev_acc` | 10,562 | 10,562 | 0 |
| Kannada — `pada_dev_acc` | 10,562 | 10,562 | 0 |
| Telugu — `text` | 10,575 | 9,924 | 651 |
| Telugu — `samh_dev_acc` | 10,562 | 9,919 | 643 |
| Telugu — `pada_dev_acc` | 10,562 | 10,534 | 28 |

The key sets and non-text metadata match in this comparison. Most exact differences are punctuation: the alternate-script datasets commonly use the two-character `।।` sequence where the Devanagari dataset uses `॥`. The Kannada `text` field also has two non-punctuation differences; one is the initial sacred syllable represented as `ॐ` in Devanagari versus `ಓಂ`, which the current fixed-offset converter produces as `ओं`. Telugu has additional content/spelling differences after punctuation normalization.

**Conclusion: deduplication is not safe yet.** The current converter is not a lossless round trip for all fields. Keep both alternate datasets. The counts above are diagnostic, not a claim that all punctuation-only differences are automatically safe to normalize: Vedic accents and every remaining orthographic difference must be reviewed before any data-generation or deletion proposal.

---

## Local Development

No build step. Just serve the files from a local HTTP server:

```bash
# Python
python -m http.server 8000

# Node (npx)
npx serve .
```

Then open `http://localhost:8000`. The Service Worker will register but cache-version checks won't behave identically to production — use DevTools → Application → Service Workers → "Update on reload" during development.

---

## Acknowledgements

वन्दे गुरु परम्पराम्

Developed by [Abhijit Deo](https://abhi-glitchhg.github.io/) · [Project Website](https://deeplearningforsanskrit.github.io/)