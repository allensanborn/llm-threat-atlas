"""Turn each model's statechart reports into data/model-checks.json for the site.

Usage (repo root): python3 -I tools/model_results.py
Each models/<name>/ holds a TLA+ spec, its configs, check.json (configs, rules, mitigations, assumptions) and
reports/<config>.md from the pstack statechart command (TLC). CI does not run TLC, so the reports are committed.
"""
import glob
import json
import os
import re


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
    data = {}
    for meta_path in sorted(glob.glob("models/*/check.json")):
        folder = os.path.dirname(meta_path)
        key = os.path.basename(folder)
        with open(meta_path, encoding="utf-8") as f:
            meta = json.load(f)
        results = {}
        for c in meta["configs"]:
            with open(f"{folder}/reports/{c['id']}.md", encoding="utf-8") as f:
                got = parse(f.read())
            missing = [r["id"] for r in meta["rules"] if r["id"] not in got]
            assert not missing, f"{key}/{c['id']}: report has no verdict for {missing}"
            results[c["id"]] = {r["id"]: got[r["id"]] for r in meta["rules"]}
        meta["results"] = results
        meta["chart"] = f"models/{key}/{meta['chart']}"
        meta["source"] = f"models/{key}/{meta['source']}"
        data[key] = meta
        print(f"{key}:", {c: sum(not v["holds"] for v in results[c].values()) for c in results}, "rules broken per config")
    with open("data/model-checks.json", "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=1)
        f.write("\n")


if __name__ == "__main__":
    main()
