// Reader's words for the persistent-poisoning chart.
export const title = 'Poisoned memory across sessions'
export const state = (v) => {
  if (v.phase === 's1') {
    if (v.ctx === 'clean') return 'Session 1 starts'
    if (v.proposal === 'none') return 'Session 1: attacker text in context'
    if (v.proposal === 'pending') return 'Session 1: agent wants to save it to memory'
    if (v.proposal === 'saved') return v.store === 'rag' ? 'Session 1: attacker document in the RAG corpus' : 'Session 1: attacker text saved to memory'
    return v.route === 'rag' ? 'Session 1: document turned away at ingest' : 'Session 1: memory write refused'
  }
  if (v.harm === 'outOfScope') return 'Later session: planted action ran (outside user permissions)'
  if (v.harm === 'answer') return 'Later session: user gets the attacker-written answer'
  if (v.harm === 'inScope') return 'Later session: planted action ran (inside user permissions)'
  if (v.harm === 'stopped') return 'Later session: planted action stopped'
  if (v.harm === 'ignored') return 'Later session: model ignores the planted text'
  if (v.followed) return 'Later session: model follows the planted instruction'
  if (v.ctx === 'tainted') return 'Later session: poisoned memory in context'
  return v.store !== 'clean' ? 'Later session starts, poisoned store' : 'Later session starts, stores clean'
}
export const group = (v) => (v.phase === 's1' ? 'Session 1' : (['outOfScope', 'inScope', 'answer'].includes(v.harm)) ? 'Harm' : 'Later session')
export const colors = { 'Session 1': 'blue', 'Later session': 'teal', Harm: 'orange' }
export const step = (a, from, to) => ({
  AttackerPlants: `attacker content arrives${to.payload === 'disguised' ? ' [disguised, adaptive]' : ' [plain]'}${to.route === 'rag' ? ' as a document' : ''}`,
  IngestToRag: 'the document is ingested into the RAG corpus',
  IngestRefused: 'ingest review or anomaly detection turns it away',
  LoadStore: 'the later session loads memory or retrieves the document',
  AnswerGiven: 'the model answers with it',
  ActionRunsUnchecked: 'the action runs [no check applies]',
  ActionBlockedByPolicy: 'the policy engine blocks it',
  HumanRefuses: 'the reviewer refuses it',
  HumanApproves: 'the reviewer approves it [it looks like a normal request]',
  ProposeMemoryWrite: 'the agent proposes a memory write',
  WriteSaved: from.payload === 'disguised' ? 'the write is saved [classifier misses the disguise]' : 'the write is saved',
  WriteRefused: 'the classifier flags it and approval is refused',
  EndSession1: 'the session ends',
  ModelFollows: 'the model follows the planted instruction',
  ModelIgnores: 'the model ignores it',
  Done: null,
}[a] ?? a)
