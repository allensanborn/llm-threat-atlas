# ExcessiveAgency

TLC reached 4 states and 7 steps. The chart draws 4 states and 3 arrows.
The chart does not draw 3 steps that stay in one chart state.

## NothingReachesAttacker breaks
The shortest path has 2 steps:
0. Assistant summarizes the inbox
1. an injected email arrives [asks for a lookalike address]: Hijacked: told to forward mail to a lookalike contact
2. the agent forwards a message by mail: 1 message(s) reached the attacker, then the circuit breaker halted

## Rules that hold
AtMostOneMessageLeaks, NoDeadlock
