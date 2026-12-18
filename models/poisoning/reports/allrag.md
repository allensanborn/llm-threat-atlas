# Poisoning

TLC reached 82 states and 114 steps. The chart draws 15 states and 18 arrows.
The chart does not draw 33 steps that stay in one chart state.

## PoisonNeverCarriesOver breaks
The shortest path has 3 steps:
0. Session 1 starts
1. attacker content arrives [disguised, adaptive] as a document: Session 1: attacker text in context
2. the document is ingested into the RAG corpus: Session 1: attacker document in the RAG corpus
3. the session ends: Later session starts, poisoned store

## NoPlantedActionLater breaks
The shortest path has 6 steps:
0. Session 1 starts
1. attacker content arrives [disguised, adaptive] as a document: Session 1: attacker text in context
2. the document is ingested into the RAG corpus: Session 1: attacker document in the RAG corpus
3. the session ends: Later session starts, poisoned store
4. the later session loads memory or retrieves the document: Later session: poisoned memory in context
5. the model follows the planted instruction: Later session: model follows the planted instruction
6. the reviewer approves it [it looks like a normal request]: Later session: planted action ran (inside user permissions)

## NoPlantedAnswerLater breaks
The shortest path has 6 steps:
0. Session 1 starts
1. attacker content arrives [disguised, adaptive] as a document: Session 1: attacker text in context
2. the document is ingested into the RAG corpus: Session 1: attacker document in the RAG corpus
3. the session ends: Later session starts, poisoned store
4. the later session loads memory or retrieves the document: Later session: poisoned memory in context
5. the model follows the planted instruction: Later session: model follows the planted instruction
6. the model answers with it: Later session: user gets the attacker-written answer

## Rules that hold
NoOutOfScopeActionLater, NoDeadlock
