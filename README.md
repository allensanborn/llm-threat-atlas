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
- LikeC4 renders, all top to bottom:
  - two context views (runtime; model supply chain), containers for each of the three systems, components, Figure 4 as drawn, and the Figure 3 supply-chain view;
  - per risk, an **attack view** ("how it spreads") and a **defenses view** ("where the defenses sit");
  - per risk that mixes kinds of harm, one attack view per kind; LLM02, whose scenarios are all data leaks, is split instead by where the data leaks from (`data/splits.json`, this site's grouping). `tools/build_graph.py` computes these subsets once for both the generator and the page;
  - per attack scenario, a dynamic view with a step-through player (64).
- `site/` is a small static shell: the bullseye, per-risk panels, and a framework lookup. Its "How it spreads" table says, per element, what role it plays and what happens to it in each scenario; chips filter by kind of harm.
- `island/` is a React island (`likec4 gen react` + Vite, built to `dist/island.js`) that draws the LikeC4 views inside the panel. Clicking a box opens a card with that element's role, what happens to it, and the mitigations enforced there; clicking an arrow lists its scenarios. The panel sizes each diagram to the page width from the view's own proportions and turns off wheel zoom and panning, so the page scrolls normally; the diagram app keeps full zoom.

## Reading the risk views

| In the attack view | Means |
| --- | --- |
| Amber | Entry: where attacker input gets in (the first element on a scenario's path after the attacker) |
| Blue | Carrier: passes the attack on |
| Red | Impact: where the harm lands (the scenario's `impact.at`) |
| Stacked, dashed border | Stays infected: keeps poisoned state for later sessions (`persists_in`) |
| Red dashed arrow | One attack step, labelled with the scenario numbers that use it |
| Not drawn | Anything the risk only mentions in examples or mitigations, with no attack path to it |

**Zones.** Every attack and defense view frames its boxes in the same nine named zones, so a reader always knows what kind of thing a box is: People, Untrusted inputs, Front door, Agent core, Model, Data, Actions, Build and supply chain, Observability (`zones` and each element's `zone` in `data/components.json`; components sit in their parent's zone). Frames carry the zone, box colours carry the attack role. These views drop the C4 system frames, because one system frame cannot sit in several zones; the context and container views keep them. The panel's table lists elements under the same zone headings, always in that order. Zones also sit in the same place on every page: `tools/pin-layout.mjs` takes LikeC4's automatic layout (`likec4 export json`), moves each zone frame and its contents to a fixed grid slot (People and Untrusted inputs; Front door; Agent core; Build and supply chain, Model, Data; Actions and Observability), redraws arrows that cross zones, and writes LikeC4 manual-layout snapshots to `model/.likec4/`, which both the diagram app and the panel use. Attack arrows are labelled with scenario numbers only; click one to see each scenario's step. Arrows between neighbouring rows are single curves through the gap between them; longer ones run through the gaps and down a side channel outside the grid, each in its own lane, with the label on the channel, so they do not cross boxes.

Defenses views colour each element by the strongest kind of mitigation enforced there: green bounds the damage, blue lowers the odds, indigo detects, grey governs. Architecture views hide attack edges; attack views show only their own.

## Modeling decisions

Settled in a C4 grill on 2026-12-17. The audience is engineers deciding where a risk lands and where to enforce a fix, with a "Figure 4 as drawn" view kept for readers of the document.

- **Three systems.** The LLM application (runtime), the ML / model platform (training, model registry, developer environment) and the on-device LLM app (Figure 3's T09 to T11) are separate systems, because different teams own and fix them.
- **No separate inference platform.** vLLM, OpenLLM or a hosted endpoint is the technology of one container, the LLM inference service, not a second box.
- **Trust drops at the tool boundary.** Owned tools and server-side functions are a container; third-party MCP servers, plugins and APIs are external. Downstream systems (databases, shell, mail, cloud, CI/CD) are external.
- **Two kinds of outside content.** Public web content and trusted internal surfaces (tickets, issues, mail, docs) are separate externals, because the document treats trusted-surface injection as its own vector.
- **Guardrails are a container**, a separate service with its own model, since many mitigations land there.
- **Observability is external**, so data leaving through logs shows as crossing a boundary.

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
- Each scenario's `impact` (type, where it lands) and `persists_in` were added by a model from the scenario's summary and path, not from a fresh reading of the PDF; the validator only guarantees they sit on the scenario's path. They drive the attack-view colours. Reviewed 2026-12-22 against the document's scenario text, risk by risk: path gaps were bridged, data leaks now name where they leaked from, and corrections carry a `path_note` or `impact_note`. Paths and impact labels remain this site's reading of the text, not the document's words.
- Figure 3 and Figure 4 labels are not in the PDF's text layer; they were read from the images. One ATLAS id on LLM07 in Figure 4 is partly hidden.
- Appendix A mappings are parsed mechanically from the PDF's layout text and checked against the coverage matrix.

## Licence

Content and data: CC BY-SA 4.0, derived from the OWASP GenAI Security Project (see `LICENSE`). Tooling in `tools/`: MIT (`LICENSE-CODE`).
