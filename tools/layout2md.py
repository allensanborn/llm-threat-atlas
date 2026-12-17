"""Convert `pdftotext -layout` output of the OWASP LLM Top 10 2026 PDF to markdown.

Usage: python3 -I layout2md.py <layout.txt> > out.md
Heuristic, single-purpose: page markers, headings, bullets, numbered items,
paragraph joining, and table-like blocks kept verbatim in fenced blocks.
"""
import re
import sys

H2 = {
    "Letter from the Project Leads", "What's New in the 2026 Top 10", "Moving Forward",
    "LLM Top 10 at a Glance", "Appendix A: Related Framework Mappings",
    "References", "Acknowledgements", "OWASP GenAI Security Project Sponsors",
    "Project Supporters", "License and Usage", "Revision History", "Table of Content",
}
H3 = {
    "Description", "Common Examples of Risk", "Prevention and Mitigation Strategies",
    "Example Attack Scenarios", "Types of Prompt Injection", "Reference Links",
    "Coverage matrix", "Framework Sources & Versions",
}
H3_PREFIX = (
    "OWASP Top 10 for Agentic Applications (ASI) — 2026", "OWASP GenAI Data Security 2026",
    "MITRE ATLAS —", "MITRE ATT&CK —", "MITRE CWE (", "NIST AI 600-1", "NIST AI RMF",
    "CSA AI Controls Matrix", "OWASP AIVSS",
)
FOOTER = re.compile(r"^\s*genai\.owasp\.org(\s+Page \d+)?\s*$|^\s*Page \d+\s*$")
BULLET = re.compile(r"^\s*(?:[•▪◦]\s+|-\s{2,})")  # not ●/○: Appendix A uses them for primary/supporting
NUMBER = re.compile(r"^\s*(\d+)\.\s+")
GAP = re.compile(r"\S {3,}\S")


def heading(line):
    s = line.strip()
    if not s or line.startswith(" "):
        return None
    if re.match(r"^LLM\d\d:2026 \S.*$", s) and len(s) < 70:
        return "## " + s
    if s in H2 or s.startswith("Appendix "):
        return "## " + s
    if s in H3 or s.startswith(H3_PREFIX):
        return "### " + s
    if re.match(r"^Scenario #\d+\b", s) and len(s) < 90:
        return "#### " + s
    return None


def strip_prefix(line):
    return NUMBER.sub("", BULLET.sub("", line))


def is_table(block):
    return sum(1 for l in block if GAP.search(strip_prefix(l).strip())) >= 2


def join(parts):
    out = ""
    for p in parts:
        p = p.strip()
        if not out:
            out = p
        elif out.endswith("-") and not out.endswith(" -"):
            out += p
        else:
            out += " " + p
    return out


TITLES = [
    "Prompt Injection", "Sensitive Information Disclosure", "Excessive Agency", "Supply Chain",
    "Data and Model Poisoning", "Unbounded Consumption", "Misinformation",
    "Hidden Context Exposure", "Vector and Embedding Weaknesses", "Improper Output Handling",
]


def render_block(block, prev_table):
    out = []
    while block:
        m = re.match(r"^LLM(\d\d):2026 (.+)$", block[0])
        if m and not block[0].startswith(" ") and len(block[0]) < 70:
            full = TITLES[int(m.group(1)) - 1]
            got = m.group(2).strip()
            block = block[1:]
            while got != full and block and full.startswith(got + " " + block[0].strip()):
                got += " " + block[0].strip()
                block = block[1:]
            out.append(f"## LLM{m.group(1)}:2026 {got}")
            continue
        h = heading(block[0])
        if not h:
            break
        out.append(h)
        block = block[1:]
    if not block:
        return out, False
    if is_table(block) or (prev_table and any(GAP.search(strip_prefix(l).strip()) for l in block)):
        ind = min(len(l) - len(l.lstrip()) for l in block if l.strip())
        out.append("```text\n" + "\n".join(l[ind:].rstrip() for l in block) + "\n```")
        return out, True
    items, cur, kind = [], [], None
    for l in block:
        if BULLET.match(l) and l.strip() in "•":
            continue  # orphan bullet glyph (pdftotext split it from its text)
        if BULLET.match(l):
            if cur:
                items.append((kind, cur))
            cur, kind = [BULLET.sub("", l)], "-"
        elif NUMBER.match(l) and kind != "p":
            if cur:
                items.append((kind, cur))
            m = NUMBER.match(l)
            cur, kind = [l[m.end():]], m.group(1) + "."
        else:
            if kind is None:
                kind = "p"
            cur.append(l)
    if cur:
        items.append((kind, cur))
    for kind, parts in items:
        text = join(parts)
        out.append(text if kind == "p" else f"{kind} {text}")
    return out, False


def convert(text):
    out = []
    for n, page in enumerate(text.split("\f"), start=1):
        lines = [l for l in page.split("\n") if not FOOTER.match(l)]
        out.append(f"<!-- page {n} -->")  # kept even when empty: figure-only pages anchor images
        block, prev_table = [], False
        for l in lines + [""]:
            if l.strip():
                block.append(l.rstrip())
            elif block:
                rendered, table = render_block(block, prev_table)
                if table and prev_table and not rendered[0].startswith("#"):
                    out[-1] = out[-1][:-4] + "\n" + rendered[-1][len("```text\n"):]  # merge fences
                else:
                    out.extend(rendered)
                prev_table = table
                block = []
    return "\n\n".join(out) + "\n"


if __name__ == "__main__":
    sys.stdout.write(convert(open(sys.argv[1], encoding="utf-8").read()))
