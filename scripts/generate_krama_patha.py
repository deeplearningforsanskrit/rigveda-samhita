#!/usr/bin/env python3
"""Generate adjacent Pada Patha pairs in Krama order.

Usage:
  python scripts/generate_krama_patha.py rigveda.json --mandala 1 --sukta 1 --output krama-patha/mandala-01-sukta-001.json

This creates a pair-sequence draft. It deliberately marks pairwise sandhi as
pending instead of inventing sandhi forms from the full Samhita line.
"""
import argparse, json, re
from pathlib import Path

def pada_tokens(value):
    return [x for x in re.split(r"\\s+", re.sub(r"[।॥]", " ", value or "").strip()) if x]

def main():
    p = argparse.ArgumentParser()
    p.add_argument("input", type=Path)
    p.add_argument("--mandala", type=int, required=True)
    p.add_argument("--sukta", type=int, required=True)
    p.add_argument("--output", type=Path, required=True)
    args = p.parse_args()
    source = json.loads(args.input.read_text(encoding="utf-8"))
    prefix = f"{args.mandala:02d}.{args.sukta:03d}."
    selected = sorted((k,v) for k,v in source.items()
                      if k.startswith(prefix) and re.fullmatch(r"\\d{2}\\.\\d{3}\\.\\d{2}", k)
                      and v.get("pada_dev_acc"))
    result = {
      "schema_version": 1, "mandala": args.mandala, "sukta": args.sukta,
      "generation_note": "Adjacent Pada Patha pairs in Krama order. Pairwise Samhita sandhi is not yet resolved; source_samhita is retained for verification. Do not present this draft as fully sandhi-correct Krama Patha.",
      "mantras": {}
    }
    for mantra_id, item in selected:
      words = pada_tokens(item["pada_dev_acc"])
      pairs = [{"sequence": i+1, "from_pada": i+1, "to_pada": i+2,
                "first": words[i], "second": words[i+1],
                "text": words[i] + " " + words[i+1],
                "sandhi_status": "pending"}
               for i in range(len(words)-1)]
      result["mantras"][mantra_id] = {
        "source_pada_patha": item["pada_dev_acc"],
        "source_samhita": item.get("samh_dev_acc", ""),
        "pairs": pairs
      }
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\\n", encoding="utf-8")
    print(f"Generated {sum(len(x['pairs']) for x in result['mantras'].values())} adjacent pairs across {len(result['mantras'])} mantras.")
    print(f"Wrote {args.output}")

if __name__ == "__main__":
    main()
