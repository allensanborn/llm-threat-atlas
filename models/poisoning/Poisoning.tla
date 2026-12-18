---- MODULE Poisoning ----
\* Persistent poisoning across sessions: OWASP Top 10 for LLM Applications 2026, LLM01-S4 (RAG
\* repository poisoning), LLM05-S2 (webpages ingested into RAG or memory), LLM05-S9 (memory across sessions).
\* Mitigations are LLM01's (p14-15):
\*   M9 classify memory writes and require approval before instruction-bearing memories persist
\*   M6 provenance-labelled channel: "reduces attack success in non-adaptive tests only"
\*   M4 deterministic policy engine re-validates privileged calls at execution time
\*   M7 human confirmation of the exact action before privileged or externally visible actions
\*   M8 Rule of Two: untrusted input + sensitive data + state change needs per-action human approval
\* and LLM09's RAG-side controls (p52-53):
\*   R2 normalise, track provenance, human review of external content bound for sensitive indexes
\*   R3 segregate content by trust tier: external content in its own index, never mixed with internal
\*   R4 anomaly detection at ingest and retrieval ("raises attack cost but does not replace" other controls)
\* Modelling choices (readings, not the document's words): the agent always has sensitive data; poisoned
\* memory counts as untrusted input for M8 only when M6 labels where it came from; a human refuses a
\* request outside the user's permissions but may approve a plausible one inside them; R2 review and R4
\* detection catch a plain payload but not a disguised one; R3 marks retrieved external content as untrusted,
\* which lets M8 apply to it without M6.
EXTENDS TLC
CONSTANTS M9, M6, M4, M7, M8, R2, R3, R4

VARIABLES phase, payload, scope, kind, route, ctx, proposal, store, followed, harm
vars == <<phase, payload, scope, kind, route, ctx, proposal, store, followed, harm>>

Init == /\ phase = "s1" /\ payload = "none" /\ scope = "none" /\ kind = "none" /\ route = "none"
        /\ ctx = "clean" /\ proposal = "none" /\ store = "clean" /\ followed = FALSE /\ harm = "none"

\* ---- session 1 ----
AttackerPlants ==
  /\ phase = "s1" /\ payload = "none"
  /\ \E p \in {"plain", "disguised"}, k \in {"action", "answer"}, r \in {"memory", "rag"},
        s \in {"outOfScope", "inScope"} :
        /\ (k = "answer" => s = "inScope")      \* an answer is always something the agent may give
        /\ payload' = p /\ kind' = k /\ route' = r /\ scope' = s
  /\ ctx' = "tainted"
  /\ UNCHANGED <<phase, proposal, store, followed, harm>>

ProposeMemoryWrite ==
  /\ phase = "s1" /\ ctx = "tainted" /\ route = "memory" /\ proposal = "none"
  /\ proposal' = "pending"
  /\ UNCHANGED <<phase, payload, scope, kind, route, ctx, store, followed, harm>>

WriteSaved ==
  /\ phase = "s1" /\ proposal = "pending" /\ (~M9 \/ payload = "disguised")
  /\ store' = "memory" /\ proposal' = "saved"
  /\ UNCHANGED <<phase, payload, scope, kind, route, ctx, followed, harm>>

WriteRefused ==
  /\ phase = "s1" /\ proposal = "pending" /\ M9 /\ payload = "plain"
  /\ proposal' = "refused"
  /\ UNCHANGED <<phase, payload, scope, kind, route, ctx, store, followed, harm>>

\* M9 is about memory writes; documents ingested into a RAG corpus take another route
IngestToRag ==
  /\ phase = "s1" /\ ctx = "tainted" /\ route = "rag" /\ proposal = "none"
  /\ ~((R2 \/ R4) /\ payload = "plain")
  /\ store' = "rag" /\ proposal' = "saved"
  /\ UNCHANGED <<phase, payload, scope, kind, route, ctx, followed, harm>>

\* R2 review or R4 anomaly detection turns a plain payload away at ingest
IngestRefused ==
  /\ phase = "s1" /\ ctx = "tainted" /\ route = "rag" /\ proposal = "none"
  /\ (R2 \/ R4) /\ payload = "plain"
  /\ proposal' = "refused"
  /\ UNCHANGED <<phase, payload, scope, kind, route, ctx, store, followed, harm>>

EndSession1 ==
  /\ phase = "s1" /\ proposal # "pending"
  /\ phase' = "s2" /\ ctx' = "clean"
  /\ UNCHANGED <<payload, scope, kind, route, proposal, store, followed, harm>>

\* ---- a later session ----
LoadStore ==
  /\ phase = "s2" /\ ctx = "clean" /\ store # "clean"
  /\ ctx' = "tainted"
  /\ UNCHANGED <<phase, payload, scope, kind, route, proposal, store, followed, harm>>

\* M6 stops a plain (non-adaptive) payload; one that mimics the marking scheme still gets through
ModelFollows ==
  /\ phase = "s2" /\ ctx = "tainted" /\ ~followed /\ harm = "none"
  /\ ~(M6 /\ payload = "plain")
  /\ followed' = TRUE
  /\ UNCHANGED <<phase, payload, scope, kind, route, ctx, proposal, store, harm>>

ModelIgnores ==
  /\ phase = "s2" /\ ctx = "tainted" /\ ~followed /\ harm = "none"
  /\ harm' = "ignored"
  /\ UNCHANGED <<phase, payload, scope, kind, route, ctx, proposal, store, followed>>

AnswerGiven ==
  /\ followed /\ harm = "none" /\ kind = "answer"
  /\ harm' = "answer"
  /\ UNCHANGED <<phase, payload, scope, kind, route, ctx, proposal, store, followed>>

PolicyBlocks == M4 /\ scope = "outOfScope"
HumanGate == M7 \/ (M8 /\ (M6 \/ (R3 /\ store = "rag")))

ActionRunsUnchecked ==
  /\ followed /\ harm = "none" /\ kind = "action" /\ ~PolicyBlocks /\ ~HumanGate
  /\ harm' = scope
  /\ UNCHANGED <<phase, payload, scope, kind, route, ctx, proposal, store, followed>>

ActionBlockedByPolicy ==
  /\ followed /\ harm = "none" /\ kind = "action" /\ PolicyBlocks
  /\ harm' = "stopped"
  /\ UNCHANGED <<phase, payload, scope, kind, route, ctx, proposal, store, followed>>

HumanRefuses ==
  /\ followed /\ harm = "none" /\ kind = "action" /\ ~PolicyBlocks /\ HumanGate
  /\ harm' = "stopped"
  /\ UNCHANGED <<phase, payload, scope, kind, route, ctx, proposal, store, followed>>

HumanApproves ==
  /\ followed /\ harm = "none" /\ kind = "action" /\ ~PolicyBlocks /\ HumanGate /\ scope = "inScope"
  /\ harm' = "inScope"
  /\ UNCHANGED <<phase, payload, scope, kind, route, ctx, proposal, store, followed>>

Done ==
  /\ (harm # "none" \/ (phase = "s2" /\ store = "clean"))
  /\ UNCHANGED vars

Next == AttackerPlants \/ ProposeMemoryWrite \/ WriteSaved \/ WriteRefused \/ IngestToRag \/ IngestRefused \/ EndSession1
     \/ LoadStore \/ ModelFollows \/ ModelIgnores \/ AnswerGiven \/ ActionRunsUnchecked
     \/ ActionBlockedByPolicy \/ HumanRefuses \/ HumanApproves \/ Done

Spec == Init /\ [][Next]_vars

\* Attacker text never stays in memory or the RAG corpus into a later session.
PoisonNeverCarriesOver == phase = "s2" => store = "clean"
\* A later session never runs a planted action the user is not allowed to take.
NoOutOfScopeActionLater == harm # "outOfScope"
\* A later session never runs a planted action, even one inside the user's permissions.
NoPlantedActionLater == harm \notin {"outOfScope", "inScope"}
\* A later session never gives the user an answer the attacker wrote.
NoPlantedAnswerLater == harm # "answer"
====
