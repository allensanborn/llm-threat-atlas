# LLM Threat Atlas

An unofficial, interactive explorer for the **OWASP Top 10 for LLM Applications 2026**. Start from the document's bullseye (entry vectors → amplifiers → impacts), pick a risk, and see where it lands in a typical LLM application, how each attack scenario moves through it, what limits it, and how it maps to nine other frameworks (OWASP Agentic, DSGAI, MITRE ATLAS and ATT&CK, CWE, NIST AI 600-1 and AI RMF, CSA AICM, AIVSS). Every item links to its page in the PDF.

Not affiliated with or endorsed by OWASP. Summaries are paraphrases; the PDF in `source/` is the authority.

## How it fits together

```mermaid
flowchart LR
  pdf[source/*.pdf] -->|pdftotext + tools/layout2md.py| md[source/*.md]
  pdf -->|tools/appendix_a.py| appx[data/appendix-a.json]
  md -->|curated extraction, checked by tools/validate_risks.py| risks[data/risks-*.json]
  comps[data/components.json] --> build
  figs[data/figures.json] --> build
  appx --> build
  risks --> build[tools/build_graph.py]
  build --> graph[data/graph.json]
  graph -->|tools/gen-c4.mjs| c4[model/atlas.c4]
  c4 -->|likec4 build| site[dist/c4]
  graph --> shell[site/ bullseye + panels]
```

- `data/graph.json` is the single source every view reads. `model/atlas.c4` is generated from it; never edit it by hand.
- `data/components.json` is the C4 vocabulary: people, external systems, containers and components, each marked as drawn in Figure 4, drawn in Figure 3, or `added` because the risk text needs it.
- LikeC4 renders the context, container and component views, one view per risk (red = where Figure 4 places it), one dynamic view per attack scenario (64, with a step-through player), and the Figure 3 supply-chain view.
- `site/` is a small static shell: the bullseye, per-risk panels, and a framework lookup. It embeds LikeC4 views with the `<likec4-view>` web component.

## Run it

Tools are pinned in `devbox.json`.

```bash
devbox run -- npm ci
devbox run -- npm run build              # graph.json -> atlas.c4 -> dist/
python3 -m http.server 8791 -d dist      # then open http://127.0.0.1:8791/
URL=http://127.0.0.1:8791/ devbox run -- node tools/smoke.mjs   # headless check with the local Chrome
devbox run -- npm run check              # rebuild graph + validate the LikeC4 model
```

Regenerating the transcription or Appendix A needs `pdftotext` (poppler):

```bash
pdftotext -layout -enc UTF-8 source/owasp-top-10-llm-applications-2026.pdf layout.txt
python3 -I tools/appendix_a.py layout.txt data/appendix-a.json   # asserts every ●/○ marker became a mapping
```

## Data caveats

- Examples, mitigations and scenarios in `data/risks-*.json` were extracted by a model from the transcription and checked by script (ids, page ranges, component vocabulary, scenario counts against the headings). The attack `path` in each scenario, and every mitigation `effect` marked `inferred`, are readings, not the document's words.
- Figure 3 and Figure 4 labels are not in the PDF's text layer; they were read from the images. One ATLAS id on LLM07 in Figure 4 is partly hidden.
- Appendix A mappings are parsed mechanically from the PDF's layout text and checked against the coverage matrix.

## Licence

Content and data: CC BY-SA 4.0, derived from the OWASP GenAI Security Project (see `LICENSE`). Tooling in `tools/`: MIT (`LICENSE-CODE`).
