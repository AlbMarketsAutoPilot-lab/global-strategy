# Phase 9 — Alliances: summary (step 3)

Two independent neighbours can agree on a Research or a Trade alliance. The rules are in the master concept, sections 20 to 24:
- both agree at a relation of 50 or more; it lasts 10 turns, can be renewed in the last 2, and ends below 40 or when either side cancels;
- one alliance per pair, one of each type per country; allies cannot sanction each other;
- Research: +10% research points. Trade: no transport cost between the two, first right to the other's surplus after agreed deals, and
  +10% output of the trade sector.

Orders come only from tests until players and the AI exist. Checked by `npm test`: 518 tests, all
passing on 23 December 2026. The known games are the same (seed 12345, turn 20: 8,916 / 313; with loans 8,888 / 306; with disasters 8,728 / 317).

## Acceptance check

`tests/phase9.test.ts` plays 25 turns with seed 12345 and the test plan: 32 alliances (13 Research, 19 Trade), 4 renewals, 8 cancellations,
sanctions against former allies and third countries, deals, trade agreements, and impossible orders every turn.

| Check, every turn | Result |
| --- | --- |
| The game played twice | identical, both logs too |
| Proposals, answers, renewals, endings | equal to a model written separately |
| Impossible orders (1,181, of 17 kinds) | refused with the reason the model expects, logged, without any change |
| Research points of all countries | +10% only for allies, never above the top speed |
| About 2,200 purchases between trade allies | no transport, the full world price, agreed deals first, then the ally, then equal shares for all |
| Trade sector and its demand limit | +10% only for trade allies; no other sector gains |
| A full Trade alliance | exactly 10 turns of free transport, and 10 of the bonus from the next turn on |
| Decisions, money and goods of each country | stay its own: only sales move anything between allies, and one ally's sanctions do not bind the other |
| The same turn with and without alliances | same taxes, budgets, department shares and sanctions in all 140 countries |

28 rules were broken on purpose. 27 are caught; the test was made sharper for four of them. The last one changes nothing, because a second
rule already prevents the case (a country without orders is never asked at a relation below 50). No game rule was changed.

## Trials (nothing changed)

Every country looks for the best neighbour as an ally and renews when it can; 40 turns, 6 runs per variant with start taxes from 18.75% to
21.25%. World GDP and the allies' own GDP, against the same runs without alliances (± = margin of error):

| Variant | World, turn 20 | World, turn 40 | Allies, turn 20 | Allies, turn 40 |
| --- | --- | --- | --- | --- |
| Research | +1.5% ± 0.7 | +1.4% ± 1.2 | +2.4% ± 1.0 | +2.4% ± 1.2 |
| Trade, bonus 0% | −0.1% ± 1.3 | −0.8% ± 0.7 | +0.6% ± 1.6 | −0.8% ± 0.5 |
| Trade, bonus 10% | 0.0% ± 0.7 | −1.4% ± 1.1 | +0.6% ± 0.8 | −1.1% ± 1.4 |
| Trade, bonus 20% | +0.6% ± 0.7 | −0.2% ± 1.0 | +1.8% ± 0.9 | +0.8% ± 1.5 |
| Both types, bonus 10% | +2.5% ± 1.1 | +1.5% ± 1.1 | +3.7% ± 1.4 | +2.8% ± 1.3 |

- **Research** is worth having. **Trade** does not raise GDP measurably with any of the three bonuses. The typical (median) ally gains −0.8%,
  +0.4% and +1.4% on turn 20 with 0, 10 and 20%, which is the right order but still within the noise.
- One game without alliances differs from the next by about 2 to 3%, only because of small differences in the start tax. An earlier set
  of runs with almost equal taxes showed −4% for the 10% bonus on turn 30; with more different runs it is −1.2% ± 1.5, so it was noise.
- **End limit** (both types, the earlier set of runs):

| Ends below | Ended by the relation | In force on turn 20 / 40 | World GDP, turn 20 |
| --- | --- | --- | --- |
| 40 | 5 | 30 / 24 | +3.5% |
| 50 | 23 | 28 / 18 | +3.5% |

**Recommendation: keep both values.** A limit of 40 keeps alliances stable, and 50 brings no gain. A bonus of 10% is enough until the AI
exists: a trade ally also gets scarce goods first, which the test plan hardly uses. Check 20% again in Phase 13.

## What later phases must decide

**Phase 11 (No spying)**
- What it forbids: recommended every spy action against the ally, theft of science too; counter-spying stays allowed.
- Missions already running when it is agreed: recommended that they stop at once.
- Whether an ally can spy in secret and be caught: recommended no, the order is refused, as with sanctions.
- What happens to an alliance when an earlier mission is discovered. The relation loses its penalty and may fall below 40, which ends it by the
  normal rule; decide whether that is enough.

**Phase 12 (Military, vassals, conquest)**
- How military science is exchanged: which sub-branches, how fast, and whether points or levels.
- The duty to defend: what a country without its own orders does, whether a duty can be refused, and how long the help lasts.
- An attack on an ally of an ally (proposal in section 23), and an alliance that ends while its war goes on.
- Conquest: all alliances of the country end (proposal in section 21); the winner gets new neighbours. Decide whether an alliance goes on when
  its two members stop being neighbours; today this is only checked when it is agreed or renewed.
- First right to surplus: a protector and a trade ally may both have it for the same vassal. Recommended: the protector first (section 26).
- `allianceTypes` in `src/game/alliance-terms.ts` is the only list of types; both new types are added there.

**Phase 13 (AI)**: when to propose, renew and cancel; countries without orders never renew today.
