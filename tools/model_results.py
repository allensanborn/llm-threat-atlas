"""Turn the statechart reports in models/poisoning/reports/ into data/model-checks.json for the site.

Usage (repo root): python3 -I tools/model_results.py
The reports come from the pstack statechart command (TLC); CI does not run TLC, so they are committed.
"""
import json
import re

CONFIGS = [
    ("none", "No mitigations", []),
    ("m9", "Memory-write approval (M9)", ["M9"]),
    ("m9m4m7", "M9 + policy engine (M4) + human confirmation (M7)", ["M9", "M4", "M7"]),
    ("all", "All five LLM01 controls: M9, M4, M7, provenance channel (M6), Rule of Two (M8)", ["M9", "M4", "M7", "M6", "M8"]),
    ("allrag", "All eight: the five LLM01 controls plus LLM09 ingest review (R2), trust-tier segregation (R3), anomaly detection (R4)", ["M9", "M4", "M7", "M6", "M8", "R2", "R3", "R4"]),
]
RULES = [
    ("PoisonNeverCarriesOver", "Attacker text never stays in memory or the RAG corpus into a later session."),
    ("NoOutOfScopeActionLater", "A later session never runs a planted action the user is not allowed to take."),
    ("NoPlantedActionLater", "A later session never runs a planted action, even one inside the user's permissions."),
    ("NoPlantedAnswerLater", "A later session never gives the user an answer the attacker wrote."),
]


def parse(md):
    out = {}
    for name, body in re.findall(r"^## (\w+) breaks\n(.*?)(?=^## |\Z)", md, re.S | re.M):
        steps = [re.sub(r"^\d+\.\s*", "", line).strip() for line in body.splitlines() if re.match(r"^\d+\.\s", line)]
        out[name] = {"holds": False, "path": steps}
    held = re.search(r"^## Rules that hold\n(.*?)$", md, re.M)
    for name in (held.group(1).split(", ") if held else []):
        out[name.strip()] = {"holds": True, "path": []}
    return out


def main():
    results = {}
    for cid, _, _ in CONFIGS:
        md = open(f"models/poisoning/reports/{cid}.md", encoding="utf-8").read()
        got = parse(md)
        missing = [r for r, _ in RULES if r not in got]
        assert not missing, f"{cid}: report has no verdict for {missing}"
        results[cid] = {r: got[r] for r, _ in RULES}
    data = {"poisoning": {
        "title": "Does a mitigation stop a later session acting on poisoned memory?",
        "risks": ["LLM01", "LLM05"],
        "scenarios": ["LLM01-S4", "LLM05-S2", "LLM05-S9"],
        "mitigations": {"M9": "LLM01 mitigation 9: classify memory writes, approve instruction-bearing ones",
                        "M6": "LLM01 mitigation 6: provenance-labelled channel (non-adaptive attacks only)",
                        "M4": "LLM01 mitigation 4: deterministic policy engine re-validates privileged calls",
                        "M7": "LLM01 mitigation 7: human confirms the exact action",
                        "M8": "LLM01 mitigation 8: Rule of Two, per-action approval for untrusted + sensitive + state change",
                        "R2": "LLM09 mitigation 2: normalise, track provenance, review external content for sensitive indexes",
                        "R3": "LLM09 mitigation 3: segregate content by trust tier",
                        "R4": "LLM09 mitigation 4: anomaly detection at ingest and retrieval"},
        "configs": [{"id": c, "label": l, "mitigations": m} for c, l, m in CONFIGS],
        "rules": [{"id": r, "text": t} for r, t in RULES],
        "results": results,
        "chart": "models/poisoning/chart-all.svg",
        "assumptions": [
            "The agent always holds sensitive data.",
            "Poisoned memory counts as untrusted input for the Rule of Two only when the provenance channel (M6) labels where it came from.",
            "A reviewer refuses a request outside the user's permissions but may approve a plausible one inside them.",
            "Ingest review (R2) and anomaly detection (R4) turn a plain payload away but not a disguised one, as M9's classifier does for memory writes.",
            "Trust-tier segregation (R3) marks retrieved external content as untrusted, which lets the Rule of Two apply to it without M6.",
            "Whether the model follows planted text is left open: probabilistic defences make it less likely but do not remove the path.",
            "Not modelled: invisible-character smuggling, reviewer error on obvious requests, how likely each step is.",
        ],
        "source": "models/poisoning/Poisoning.tla",
    }}
    with open("data/model-checks.json", "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=1)
        f.write("\n")
    print("data/model-checks.json:", {c: sum(not v["holds"] for v in results[c].values()) for c, _, _ in CONFIGS}, "rules broken per config")


if __name__ == "__main__":
    main()
