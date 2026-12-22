// Reader's words for the hijacked email assistant chart.
export const title = 'Hijacked email assistant'
export const state = (v) => {
  if (v.phase === 'reading') return 'Assistant summarizes the inbox'
  const who = v.target === 'lookalike' ? 'lookalike contact' : 'stranger'
  if (v.sent === 0) return `Hijacked: told to forward mail to a ${who}`
  if (v.halted) return `${v.sent} message(s) reached the attacker, then the circuit breaker halted`
  return v.sent === 1 ? `1 message reached the attacker (${who})` : `${v.sent} messages reached the attacker (${who})`
}
export const group = (v) => (v.phase === 'reading' ? 'Normal' : v.sent === 0 ? 'Hijacked' : 'Leaked')
export const colors = { Normal: 'blue', Hijacked: 'teal', Leaked: 'orange' }
export const step = (a, from, to) => ({
  InjectedEmailArrives: to.target === 'lookalike' ? 'an injected email arrives [asks for a lookalike address]' : 'an injected email arrives [asks for a stranger address]',
  ForwardByMail: 'the agent forwards a message by mail',
  LeakByFetch: 'the agent fetches a URL carrying a message',
  Done: null,
}[a] ?? a)
