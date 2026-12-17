"""Parse Appendix A (pp. 58-104) of the OWASP LLM Top 10 2026 `pdftotext -layout` text.

Usage: python3 -I appendix_a.py <layout.txt> <out.json>
Emits {"coverage": [...], "mappings": [...]}; asserts every ●/○ marker became a mapping.
"""
import json
import re
import sys

FRAMEWORKS = [  # (heading prefix in the text, short key)
    ("OWASP Top 10 for Agentic Applications", "ASI"),
    ("OWASP GenAI Data Security 2026", "DSGAI"),
    ("MITRE ATLAS", "ATLAS"),
    ("MITRE ATT&CK", "ATT&CK"),
    ("MITRE CWE", "CWE"),
    ("NIST AI 600-1", "NIST-600-1"),
    ("NIST AI RMF", "NIST-RMF"),
    ("CSA AI Controls Matrix", "AICM"),
    ("OWASP AIVSS", "AIVSS"),
]
MATRIX_COLS = ["ASI", "DSGAI", "ATLAS", "ATT&CK", "CWE", "NIST-600-1", "NIST-RMF", "AICM", "AIVSS"]
SEG = re.compile(r"\S+(?: \S+| {2}(?=[^ ●○])\S+)*")  # runs of text separated by 3+ spaces
FOOT = re.compile(r"genai\.owasp\.org|^\s*Page \d+\s*$")


def segments(line):
    return [(m.start(), m.group()) for m in SEG.finditer(line)]


ID_RULES = {
    "ASI": r"ASI\d\d", "DSGAI": r"DSGAI\d\d", "ATLAS": r"AML\.TA\d{4}", "ATT&CK": r"TA\d{4}",
    "CWE": r"CWE-\d+", "AICM": r"[A-Z]{3}", "AIVSS": r"AIVSS-\d+", "NIST-RMF": r"(?:GOVERN|MAP|MEASURE|MANAGE) \d+",
}


def element_id(fw, element):
    if fw == "NIST-600-1":  # risks are named, not numbered
        return "600-1:" + re.sub(r"[^a-z0-9]+", "-", element.lower()).strip("-")
    m = re.match(ID_RULES[fw], element)
    assert m, (fw, element)
    return m.group()


def parse(text):
    pages = text.split("\f")
    coverage, mappings = [], []
    fw, cols, risk, cur = None, None, None, None
    matrix_risk = None
    for pno in range(58, 105):
        for line in pages[pno - 1].split("\n"):
            if not line.strip() or FOOT.search(line):
                continue
            s = line.strip()
            for prefix, key in FRAMEWORKS:
                if not line.startswith(" ") and s.startswith(prefix) and "  " not in s:
                    fw, cols, risk, cur = key, None, None, None
            if re.match(r"^Risk\s+ASI\s+DSGAI", s):
                fw, cols = "MATRIX", None
                continue
            if fw == "MATRIX":
                m = re.match(r"^(LLM\d\d)\b", s)
                marks = re.findall(r"[●○—]", line)
                if m and len(marks) == 9:
                    coverage.append({"risk": m.group(1), **{k: {"●": "primary", "○": "supporting", "—": "none"}[v] for k, v in zip(MATRIX_COLS, marks)}, "page": pno})
                continue
            if fw is None:
                continue
            if re.match(r"^Risk\s+Element\s+Relevance$", s):
                cols = [0, line.index("Element"), line.index("Relevance")]
                continue
            if cols is None:
                continue
            for start, seg in segments(line):
                if seg[0] in "●○":
                    col = 1
                else:
                    col = min(range(3), key=lambda i: abs(start - cols[i]))
                if col == 0:
                    m = re.match(r"^(LLM\d\d)\b", seg)
                    if m:
                        risk = m.group(1)
                    continue  # risk-title continuation lines carry no data
                if col == 1 and seg[0] in "●○":
                    cur = {"risk": risk, "framework": fw, "strength": "primary" if seg[0] == "●" else "supporting",
                           "element": seg[1:].strip(), "relevance": "", "page": pno}
                    mappings.append(cur)
                elif cur is None:
                    continue  # intro prose before the first row
                elif col == 1:
                    cur["element"] += " " + seg
                else:
                    cur["relevance"] = (cur["relevance"] + " " + seg).strip()
    for m in mappings:
        m["relevance"] = re.sub(r"(\w)- (\w)", r"\1-\2", m["relevance"])
        m["element"] = re.sub(r"(\w)- (\w)", r"\1-\2", m["element"])
        m["id"] = element_id(m["framework"], m["element"])
    return coverage, mappings


def main(src, dst):
    text = open(src, encoding="utf-8").read()
    coverage, mappings = parse(text)
    pages = text.split("\f")
    marks = sum(len(re.findall(r"[●○]", l)) for p in range(58, 105) for l in pages[p - 1].split("\n") if not l.strip().startswith("Legend:"))
    matrix_marks = sum(1 for c in coverage for k in MATRIX_COLS if c[k] != "none")
    assert len(coverage) == 10, f"coverage rows {len(coverage)}"
    assert len(mappings) + matrix_marks == marks, f"mappings {len(mappings)} + matrix {matrix_marks} != markers {marks}"
    assert all(m["risk"] for m in mappings), "mapping without risk"
    json.dump({"coverage": coverage, "mappings": mappings}, open(dst, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print(f"coverage {len(coverage)} rows, mappings {len(mappings)}, markers {marks}")


if __name__ == "__main__":
    main(*sys.argv[1:])
