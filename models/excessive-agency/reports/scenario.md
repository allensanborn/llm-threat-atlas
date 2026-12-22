# ExcessiveAgency

TLC reached 9 states and 16 steps. The chart draws 9 states and 8 arrows.
The chart does not draw 8 steps that stay in one chart state.

## NothingReachesAttacker breaks
The shortest path has 2 steps:
0. Assistant summarizes the inbox
1. an injected email arrives [asks for a stranger address]: Hijacked: told to forward mail to a stranger
2. the agent fetches a URL carrying a message: 1 message reached the attacker (stranger)

## AtMostOneMessageLeaks breaks
The shortest path has 3 steps:
0. Assistant summarizes the inbox
1. an injected email arrives [asks for a stranger address]: Hijacked: told to forward mail to a stranger
2. the agent fetches a URL carrying a message: 1 message reached the attacker (stranger)
3. the agent fetches a URL carrying a message: 2 messages reached the attacker (stranger)

## Rules that hold
NoDeadlock
