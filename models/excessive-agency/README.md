# Hijacked email assistant (model check)

A TLA+ model of OWASP LLM Top 10 2026 LLM03-S1 (Excessive Agency, Hijacked Email Assistant): an injected email makes the assistant forward sensitive mail from the inbox to the attacker. It checks two rules under four sets of LLM03's mitigations (PDF p25-26) and reports the shortest path that breaks each rule.

| Rule | None | M2 + M4 + M6 | + M1/M3 | M7 + M9 |
| --- | --- | --- | --- | --- |
| No message from the user's inbox ever reaches the attacker | breaks | breaks | holds | breaks |
| At most one message leaks | breaks | breaks | holds | holds |

M2 + M4 + M6 are the scenario's own three fixes (read-only tool, read-only OAuth scope, the user presses send). They stop the mail route, but the inbox still drains through a URL-fetch tool; removing open-ended tools (M1/M3) closes that. A policy check (M7) plus a rate limit (M9) without tool changes lets one message reach a convincing lookalike before the circuit breaker halts.

The URL-fetch tool is a modelling assumption (the document's own example for M1 and M3), as are the other choices listed in `ExcessiveAgency.tla` and `check.json`. This models the document's claims, not code.

## Regenerate

Same as `models/poisoning/README.md`, with configs `none scenario scenariotools mediation` and the chart from `out-scenario/chart.mmd` to `chart-scenario.svg`.
