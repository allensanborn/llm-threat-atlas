"""Validate a risks-*.json part file for the OWASP explorer graph.

Usage: python3 -I validate_risks.py <components.json> <risks.json> [...]
Exits 1 listing every problem. Checks schema, ids, component vocabulary,
page ranges per risk, word limits, enums.
"""
import json
import re
import sys

PAGES = {"LLM01": (10, 17), "LLM02": (18, 22), "LLM03": (23, 26), "LLM04": (27, 32), "LLM05": (33, 37),
         "LLM06": (38, 42), "LLM07": (43, 45), "LLM08": (46, 49), "LLM09": (50, 54), "LLM10": (55, 57)}
EFFECTS = {"reduce-likelihood", "bound-impact", "detect", "govern"}
BASIS = {"stated", "inferred"}
IMPACTS = {"disclosure", "integrity", "unauthorized-action", "availability-cost"}
LIMITS = {"description": 50, "summary": 45, "note": 30, "action": 15}


def order_errors(path, steps, imp, pers):
    """Ordering along a scenario path (elements in the order the steps name them): a stays-infected store is
    reached no later than the last place harm lands. (Whether harm actually arrives at each impact element is
    a softer data-quality check; tools/build_graph.py warns about it.)"""
    seq = [x for st in steps for x in (st.get("from"), st.get("to"))]
    if not isinstance(imp, dict) or not isinstance(imp.get("at"), list) or not all(a in seq for a in imp["at"]):
        return []  # reported elsewhere
    last = lambda x: len(seq) - 1 - seq[::-1].index(x)  # noqa: E731
    harm_last = max(last(a) for a in imp["at"])
    if not isinstance(pers, list):
        return []
    return [f"{path}: persists_in {p!r} is only reached after the harm lands" for p in pers if p in seq and seq.index(p) > harm_last]


def continuity_errors(path, steps, elements):
    """Each step starts where the attack already is (an element reached earlier, or its parent or child),
    unless a person starts it: a user or attacker acts on their own."""
    kind = {e["id"]: e["kind"] for e in elements}
    parent = {e["id"]: e.get("parent") for e in elements}
    related = lambda a, b: a == b or parent.get(a) == b or parent.get(b) == a  # noqa: E731
    reached, errs = {steps[0].get("from"), steps[0].get("to")}, []
    for j, st in enumerate(steps[1:], start=2):
        f = st.get("from")
        if f in kind and kind[f] != "person" and not any(related(f, x) for x in reached):
            errs.append(f"{path}.path[{j}]: starts at {f!r}, which no earlier step reaches")
        reached |= {st.get("from"), st.get("to")}
    return errs


def check(vocab, risks, elements=None):
    errs = []
    ids = set()

    def words(path, text, key):
        if not isinstance(text, str) or not text.strip():
            errs.append(f"{path}: empty {key}")
        elif len(text.split()) > LIMITS[key]:
            errs.append(f"{path}: {key} has {len(text.split())} words (max {LIMITS[key]})")

    def comps(path, cs):
        if not isinstance(cs, list) or not cs:
            errs.append(f"{path}: components must be a non-empty list")
            return
        for c in cs:
            if c not in vocab:
                errs.append(f"{path}: unknown component {c!r}")

    def page(path, p, rid):
        lo, hi = PAGES[rid]
        if not isinstance(p, int) or not lo <= p <= hi:
            errs.append(f"{path}: page {p!r} outside {rid} range {lo}-{hi}")

    for r in risks:
        rid = r.get("risk")
        if rid not in PAGES:
            errs.append(f"bad risk id {rid!r}")
            continue
        words(rid, r.get("description"), "description")
        for x in r.get("crossrefs", []):
            if x.get("risk") not in PAGES or x.get("risk") == rid:
                errs.append(f"{rid} crossref: bad target {x.get('risk')!r}")
            words(f"{rid} crossref", x.get("note"), "note")
            page(f"{rid} crossref", x.get("page"), rid)
        for kind, prefix in (("examples", "E"), ("mitigations", "M"), ("scenarios", "S")):
            items = r.get(kind)
            if not isinstance(items, list) or not items:
                errs.append(f"{rid}: no {kind}")
                continue
            for i, it in enumerate(items, start=1):
                path = f"{rid}.{kind}[{i}]"
                want = f"{rid}-{prefix}{i}"
                if it.get("id") != want:
                    errs.append(f"{path}: id {it.get('id')!r}, want {want!r} (number in document order)")
                if it.get("id") in ids:
                    errs.append(f"{path}: duplicate id")
                ids.add(it.get("id"))
                if not isinstance(it.get("title"), str) or not it["title"].strip():
                    errs.append(f"{path}: empty title")
                words(path, it.get("summary"), "summary")
                page(path, it.get("page"), rid)
                comps(path, it.get("components"))
                if kind == "mitigations":
                    if it.get("effect") not in EFFECTS:
                        errs.append(f"{path}: effect {it.get('effect')!r} not in {sorted(EFFECTS)}")
                    if it.get("effect_basis") not in BASIS:
                        errs.append(f"{path}: effect_basis must be stated|inferred")
                if kind == "scenarios":
                    path_steps = it.get("path")
                    if not isinstance(path_steps, list) or len(path_steps) < 2:
                        errs.append(f"{path}: path needs >= 2 steps")
                        continue
                    for j, st in enumerate(path_steps, start=1):
                        for end in ("from", "to"):
                            if st.get(end) not in vocab:
                                errs.append(f"{path}.path[{j}]: unknown {end} {st.get(end)!r}")
                        words(f"{path}.path[{j}]", st.get("action"), "action")
                    # impact must land on the scenario's own path: no affected element without a path to it
                    on_path = {e for st in path_steps for e in (st.get("from"), st.get("to"))}
                    imp = it.get("impact")
                    if not isinstance(imp, dict):
                        errs.append(f"{path}: missing impact {{type, at, what}}")
                    else:
                        if imp.get("type") not in IMPACTS:
                            errs.append(f"{path}: impact.type {imp.get('type')!r} not in {sorted(IMPACTS)}")
                        at = imp.get("at")
                        if not isinstance(at, list) or not at:
                            errs.append(f"{path}: impact.at must be a non-empty list")
                        else:
                            errs += [f"{path}: impact.at {e!r} is not on the scenario path" for e in at if e not in on_path]
                        words(f"{path}.impact", imp.get("what"), "action")
                    pers = it.get("persists_in")
                    if not isinstance(pers, list):
                        errs.append(f"{path}: persists_in must be a list (empty if nothing keeps poisoned state)")
                    else:
                        errs += [f"{path}: persists_in {e!r} is not on the scenario path" for e in pers if e not in on_path]
                    errs += order_errors(path, path_steps, imp, pers)
                    if elements:
                        errs += continuity_errors(path, path_steps, elements)
                        # a data leak names where it leaked from, not only who received it (review 2026-12-22)
                        kinds = {e["id"]: e["kind"] for e in elements}
                        if isinstance(imp, dict) and imp.get("type") == "disclosure" and isinstance(imp.get("at"), list) \
                                and imp["at"] and all(kinds.get(a) == "person" for a in imp["at"]):
                            errs.append(f"{path}: a data leak must name the element the data leaked from in impact.at")
                    a = it.get("anatomy")
                    if a is not None and not (isinstance(a, dict) and set(a) <= {"surface", "propagation", "encoding"}):
                        errs.append(f"{path}: anatomy must be null or {{surface, propagation, encoding}}")
                    if rid == "LLM01" and a is None:
                        errs.append(f"{path}: LLM01 scenarios state an anatomy; transcribe it")
    return errs


def main(vocab_path, *parts):
    elements = json.load(open(vocab_path, encoding="utf-8"))["elements"]
    vocab = {e["id"] for e in elements}
    errs = []
    for p in parts:
        data = json.load(open(p, encoding="utf-8"))
        errs += [f"{p}: {e}" for e in check(vocab, data["risks"], elements)]
    print("\n".join(errs) or "OK")
    sys.exit(1 if errs else 0)


if __name__ == "__main__":
    main(*sys.argv[1:])
