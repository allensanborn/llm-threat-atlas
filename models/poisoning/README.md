# Poisoned memory across sessions (model check)

A TLA+ model of the OWASP LLM Top 10 2026 scenarios where attacker text persists between sessions: LLM01-S4 (RAG repository poisoning), LLM05-S2 (webpages ingested into RAG or memory) and LLM05-S9 (memory across sessions). It checks four rules under four sets of LLM01's mitigations and reports the shortest path that breaks each rule.

| Rule | None | M9 | M9 + M4 + M7 | All five |
| --- | --- | --- | --- | --- |
| Attacker text never stays in memory or the RAG corpus into a later session | breaks | breaks | breaks | breaks |
| A later session never runs a planted action the user is not allowed to take | breaks | breaks | holds | holds |
| A later session never runs a planted action, even one inside the user's permissions | breaks | breaks | breaks | breaks |
| A later session never gives the user an answer the attacker wrote | breaks | breaks | breaks | breaks |

M9 memory-write approval, M6 provenance-labelled channel, M4 policy engine, M7 human confirmation, M8 Rule of Two (LLM01, PDF p14-15). With all five, the remaining paths go through RAG ingestion, which M9 does not cover; a planted action still runs when a reviewer approves a request that looks normal, and a planted answer needs no approval at all.

Assumptions and what is left out are listed in `Poisoning.tla` and in `data/model-checks.json`. This models the document's claims, not code.

## Regenerate

The checker is the pstack `statechart` command (TLC; installs Java and TLC with mise on first run; needs Node 22.18+):

```bash
for c in none m9 m9m4m7 all; do
  statechart Poisoning.tla --config $c.cfg --view view.mjs --out out-$c
  cp out-$c/report.md reports/$c.md
done
cp out-all/chart.mmd chart-all.mmd
node render-chart.mjs chart-all.mmd chart-all.svg   # needs pele@1.9.0 installed where you run it
cd ../.. && python3 -I tools/model_results.py        # writes data/model-checks.json
```
