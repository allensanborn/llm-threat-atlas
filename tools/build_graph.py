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


IMPACT_KEY = {"disclosure": "leaks", "integrity": "poisons", "unauthorized-action": "actions", "availability-cost": "cost"}
IMPACT_LABEL = {"disclosure": "Data leaks", "integrity": "Wrong or poisoned", "unauthorized-action": "Unauthorized action", "availability-cost": "Outage or cost"}


def subsets(r, split):
    """Sub-views of a risk's scenarios: a curated split if given, else by impact type when types mix.
    Returns ([{key, label, by, scenarios: [S1..]}], errors). key is the LikeC4 view id."""
    rk = r["risk"].lower()
    ids = [s["id"].split("-")[1] for s in r["scenarios"]]
    if split:
        seen = [n for grp in split["groups"] for n in grp["scenarios"]]
        errs = [f"{r['risk']} split: {n} listed {seen.count(n)} times" for n in set(seen) if seen.count(n) > 1]
        errs += [f"{r['risk']} split: {n} missing" for n in ids if n not in seen]
        errs += [f"{r['risk']} split: unknown {n}" for n in seen if n not in ids]
        return [{"key": f"{rk}_{grp['key']}", "label": grp["label"], "by": split["by"], "scenarios": grp["scenarios"]} for grp in split["groups"]], errs
    types = list(dict.fromkeys(s["impact"]["type"] for s in r["scenarios"]))
    if len(types) < 2:
        return [], []
    return [{"key": f"{rk}_{IMPACT_KEY[t]}", "label": IMPACT_LABEL[t], "by": "Kind of harm",
             "scenarios": [s["id"].split("-")[1] for s in r["scenarios"] if s["impact"]["type"] == t]} for t in types], []


def main():
    comps = load("data/components.json")
    vocab = {e["id"] for e in comps["elements"]}
    figs = load("data/figures.json")
    risks = [r for p in sorted(glob.glob("data/risks-*.json")) for r in load(p)["risks"]]
    errs = validate_risks.check(vocab, risks, comps["elements"])
    appx = load("data/appendix-a.json")

    rids = [r["risk"] for r in risks]
    assert rids == [f"LLM{i:02d}" for i in range(1, 11)], rids
    meta = {m["risk"]: m for m in figs["risks"]}
    for r in risks:
        m = meta[r["risk"]]
        r.update(ring=m["ring"], rank2025=m["rank2025"], name2025=m.get("name2025"), placed_at=m["placed_at"], placed_added=m.get("placed_added", []),
                 pages=list(validate_risks.PAGES[r["risk"]]))
        errs += [f"{r['risk']} placed_at: unknown {c}" for c in m["placed_at"] if c not in vocab]
    systems = {s["id"] for s in comps["systems"]}
    for e in comps["elements"]:
        if e["kind"] == "container" and e.get("system") not in systems:
            errs.append(f"container {e['id']}: system {e.get('system')!r} not in {sorted(systems)}")
        if e["kind"] == "component" and e.get("parent") not in vocab:
            errs.append(f"component {e['id']}: unknown parent {e.get('parent')!r}")
    zones = {z["id"] for z in comps["zones"]}
    for e in comps["elements"]:
        if e["kind"] != "component" and e.get("zone") not in zones:
            errs.append(f"element {e['id']}: zone {e.get('zone')!r} not in {sorted(zones)}")
    for rel in comps["relations"]:
        errs += [f"relation {rel}: unknown {e}" for e in (rel["from"], rel["to"]) if e not in vocab]
    for t in figs["supply_chain_threats"]:
        errs += [f"{t['id']}: unknown {c}" for c in t["components"] if c not in vocab]
    errs += [f"mapping to unknown risk {m['risk']}" for m in appx["mappings"] if m["risk"] not in rids]
    # Figure 4 placement should sit on (or next to) one of the risk's attack paths. A miss is a disagreement
    # between the figure and the scenario reading, for a human to settle, so it warns instead of failing.
    parent = {e["id"]: e.get("parent") for e in comps["elements"]}
    kin = lambda a: {a, parent.get(a)} | {c for c, p in parent.items() if p == a}  # noqa: E731
    for r in risks:
        on_paths = {x for s in r["scenarios"] for st in s["path"] for x in (st["from"], st["to"])}
        if not any(kin(pl) & on_paths for pl in r["placed_at"] + r["placed_added"]):
            print(f"warning: {r['risk']}: Figure 4 places it at {r['placed_at']}, but none of its scenario paths touch that", file=sys.stderr)
    # Harm should arrive at each impact element: it is the target of some step, or the entry itself.
    for r in risks:
        for sc in r["scenarios"]:
            p0 = sc["path"][0]
            entry = p0["to"] if p0["from"] == "attacker" else p0["from"]
            tos = {st["to"] for st in sc["path"]}
            for at in sc["impact"]["at"]:
                if at not in tos and at != entry:
                    print(f"warning: {sc['id']}: harm is said to land at {at!r}, but no step reaches it", file=sys.stderr)
    splits = load("data/splits.json")
    for r in risks:
        r["subsets"], e = subsets(r, splits.get(r["risk"]))
        errs += e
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
        "zones": comps["zones"],
        "model_checks": load("data/model-checks.json"),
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
