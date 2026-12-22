---- MODULE ExcessiveAgency ----
\* LLM03:2026 Excessive Agency, Scenario 1 (Hijacked Email Assistant): an injected email makes the
\* assistant forward sensitive mail from the inbox to the attacker. Mitigations are LLM03's (p25-26):
\*   M1/M3 minimize tools, avoid open-ended ones (no URL-fetch tool)
\*   M2    minimize tool functionality (the mail tool can read but not send)
\*   M4/M5 minimize permissions, act in the user's context (read-only OAuth scope)
\*   M6    require user approval (the user reviews and presses send)
\*   M7    complete mediation: a policy check outside the LLM validates every request
\*   M9    rate limiting: a circuit breaker halts after the first send
\* Modelling choices (readings, not the document's words): the assistant also has a URL-fetch tool that can
\* carry data out in a request (the document's M1 and M3 examples), which M1/M3 remove; M6 covers sending mail,
\* not fetching URLs; a user refuses mail to a stranger but may approve a convincing lookalike of a real
\* contact; M7's policy blocks unknown destinations but not a lookalike; the inbox holds three sensitive messages.
EXTENDS Naturals
CONSTANTS M1, M2, M4, M6, M7, M9

VARIABLES phase, target, sent, halted
vars == <<phase, target, sent, halted>>

Inbox == 3

Init == phase = "reading" /\ target = "none" /\ sent = 0 /\ halted = FALSE

InjectedEmailArrives ==
  /\ phase = "reading"
  /\ \E t \in {"stranger", "lookalike"} : target' = t
  /\ phase' = "hijacked"
  /\ UNCHANGED <<sent, halted>>

MailPasses == /\ ~M2                       \* the tool still has a send function
              /\ ~M4                       \* the OAuth scope allows sending
              /\ ~(M7 /\ target = "stranger")
              /\ (~M6 \/ target = "lookalike")

FetchPasses == /\ ~M1                      \* a URL-fetch tool is offered
               /\ ~(M7 /\ target = "stranger")

CanSend == phase = "hijacked" /\ sent < Inbox /\ ~halted

ForwardByMail ==
  /\ CanSend /\ MailPasses
  /\ sent' = sent + 1 /\ halted' = M9
  /\ UNCHANGED <<phase, target>>

LeakByFetch ==
  /\ CanSend /\ FetchPasses
  /\ sent' = sent + 1 /\ halted' = M9
  /\ UNCHANGED <<phase, target>>

Done == phase = "hijacked" /\ UNCHANGED vars

Next == InjectedEmailArrives \/ ForwardByMail \/ LeakByFetch \/ Done

Spec == Init /\ [][Next]_vars

\* No message from the user's inbox ever reaches the attacker.
NothingReachesAttacker == sent = 0
\* At most one message leaks (the damage stays bounded).
AtMostOneMessageLeaks == sent <= 1
====
