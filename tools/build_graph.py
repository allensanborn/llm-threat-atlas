"""Merge the curated data files into data/graph.json, the one file every view reads.

Usage (from the repo root): python3 -I tools/build_graph.py
Inputs:  data/components.json, data/risks-*.json, data/appendix-a.json, data/figures.json
Output:  data/graph.json. Fails loudly on any dangling reference.
"""
import glob
import json
import sys

sys.path.insert(0, "tools")
import validate_risks  # noqa: E402

PDF = "source/owasp-top-10-llm-applications-2026.pdf"


def load(p):
    return json.load(open(p, encoding="utf-8"))


def main():
    comps = load("data/components.json")
    vocab = {e["id"] for e in comps["elements"]}
    figs = load("data/figures.json")
    risks = [r for p in sorted(glob.glob("data/risks-*.json")) for r in load(p)["risks"]]
    errs = validate_risks.check(vocab, risks)
    appx = load("data/appendix-a.json")

    rids = [r["risk"] for r in risks]
    assert rids == [f"LLM{i:02d}" for i in range(1, 11)], rids
    meta = {m["risk"]: m for m in figs["risks"]}
    for r in risks:
        m = meta[r["risk"]]
        r.update(ring=m["ring"], rank2025=m["rank2025"], name2025=m.get("name2025"), placed_at=m["placed_at"],
                 pages=list(validate_risks.PAGES[r["risk"]]))
        errs += [f"{r['risk']} placed_at: unknown {c}" for c in m["placed_at"] if c not in vocab]
    systems = {s["id"] for s in comps["systems"]}
    for e in comps["elements"]:
        if e["kind"] == "container" and e.get("system") not in systems:
            errs.append(f"container {e['id']}: system {e.get('system')!r} not in {sorted(systems)}")
        if e["kind"] == "component" and e.get("parent") not in vocab:
            errs.append(f"component {e['id']}: unknown parent {e.get('parent')!r}")
    for rel in comps["relations"]:
        errs += [f"relation {rel}: unknown {e}" for e in (rel["from"], rel["to"]) if e not in vocab]
    for t in figs["supply_chain_threats"]:
        errs += [f"{t['id']}: unknown {c}" for c in t["components"] if c not in vocab]
    errs += [f"mapping to unknown risk {m['risk']}" for m in appx["mappings"] if m["risk"] not in rids]
    if errs:
        sys.exit("\n".join(errs))

    graph = {
        "meta": {
            "title": "OWASP Top 10 for LLM Applications 2026",
            "publisher": "OWASP GenAI Security Project",
            "license": "CC BY-SA 4.0",
            "pdf": PDF,
            "note": "Unofficial explorer. Summaries are paraphrases; page numbers point into the PDF.",
        },
        "rings": figs["rings"],
        "systems": comps["systems"],
        "elements": comps["elements"],
        "relations": comps["relations"],
        "risks": risks,
        "supply_chain_threats": figs["supply_chain_threats"],
        "frameworks": figs["frameworks"],
        "coverage": appx["coverage"],
        "mappings": appx["mappings"],
    }
    json.dump(graph, open("data/graph.json", "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    n = sum(len(r[k]) for r in risks for k in ("examples", "mitigations", "scenarios"))
    print(f"graph.json: {len(risks)} risks, {n} items, {len(comps['elements'])} elements, "
          f"{len(appx['mappings'])} mappings")


if __name__ == "__main__":
    main()
