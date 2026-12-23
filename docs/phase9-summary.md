# Phase 9 — Alliances: summary (step 7)

Phase 9 lets countries form alliances and share money, diplomacy and research, while each keeps its own economy:
- a leader invites neighbours, answers requests, expels and dissolves; voluntary members pay 25% of their national income, forced members 50%;
- the leader splits the budget between diplomacy, science and a reserve; the rest goes back at the end of the turn, real income is shared equally;
- an alliance is one side in diplomacy; members pool their research and catch up one level per sub-branch and turn;
- a forced member that is better than the leader in 5 of 8 values for 10 turns can become independent;
- the test page shows alliances as one colour, behind a switch.

Orders come only from tests and `src/dev/alliance-plan.ts` until players and the AI exist. Checked by `npm test`: 557 tests, all passing on
23 December 2026. `npm run typecheck` is clean.

## Acceptance test (Part XIII)

The Part XIII test is "Alliances work without merging or managing member economies; nothing counted twice". It is checked in
`tests/phase9.test.ts`: 20 turns with seed 12345, the development plan and the test alliances, in two games. **Plain**: no other orders.
**Mixed**: also seven forced members, leaders' orders for budget, diplomacy and science, requests, refusals, expulsions, dissolved alliances,
sanctions, and test payments of loan interest and repayments into alliances.

| Check, for every alliance, member and turn | Result |
| --- | --- |
| Mixed game played twice with one seed | identical |
| Members, invitations, waits, the chance to accept | equal to a second calculation in the test |
| Contributions, split, inflation, return, equal share of real income, payment when expelled or freed | equal, to the rounding |
| Pooled research, best-member rule, catching up, top-ups | equal |
| Diplomacy by side, relations, the 8 independence values and the counter | equal |
| What an alliance changes in a member | only membership, returned money, income shares and research |
| A leader's orders for money, diplomacy and science | change nothing in any country |
| What an alliance has | members, a budget and its own records; no people, goods or GDP |
| Trade between allies | a sale at the world price without transport, never a gift |
| An alliance's budget | start + paid in − paid out = end, to the unit |
| Returned contribution | in no tax, GDP, national income or second contribution |
| Income share | once in next turn's national income, not in GDP or taxes |
| Impossible orders | 988 refused for 51 reasons, each logged and without any change |

In the mixed game 3 forced members met the independence rule: 2 left, and 1 went free when its leader dissolved the alliance.
The checks can fail: 31 rules broken on purpose in temporary copies were all caught. No game code was changed.

## Values reached on turn 20 (billions)

| Game, with the plan | GDP | Reserve | Population | Happiness | Alliances (members) |
| --- | --- | --- | --- | --- | --- |
| Without alliances | 8,916 | 313 | 8,897 million | 8.6 to 17.5 | none |
| Plain | 9,282 | 452 | 8,934 million | 6.6 to 21.3 | 12 (29) |
| Mixed | 10,320 | 660 | 8,924 million | −3.1 to 19.6 | 10 (30) |

The mixed game is not comparable: it has other taxes and money from the test payments.

## Trials (4 seeds each; differences under about 3% mean little)

**Join, catch up, leave** (about 70 free countries join a neighbouring alliance on turn 16, compared with the same countries outside):

| Turns as a member | Levels gained | Outside | GDP |
| --- | --- | --- | --- |
| 1 | 7 | 3 | same |
| 3 | 24 | 7 | +6% |
| 5 | 26 | 10 | +9% |

The gain is large, but joining and leaving again and again does not pay: a leaver loses one contribution, about 5% of its GDP, while a member
that stays loses only about 0.3% a year, because nearly everything comes back. A single short stay does pay. A longer wait
would only limit repeats. **Recommended: keep the rule**; the AI's leaders can choose whom they accept (Phase 13).

**Members buying first:** world GDP 9,401 with the rule, 9,299 without (−1%, noise); India 1,772 and 1,812, so its loss with the two large test
alliances of Phase 8 does not come back. No separate games without India were played, because its GDP is the same in both. **Recommended: keep the rule.**

**Independence** (246 forced members, two countries per alliance, 40 turns, no special taxes):

| Rule | Became eligible |
| --- | --- |
| As it is | 3 |
| Happiness needs 5 points instead of 10 | 3 |
| Happiness without the points for membership (about 4) | 3 |
| Both | 7 |
| 4 of 8 wins | 33 (13%) |

Happiness was never won. The other values are won in 11% to 31% of the comparisons. It is possible but rare; a country that raises its taxes gets there
sooner (step 5: 12 of 160 at 35%). **Recommended: keep 5 of 8** and look again when the AI plays forced members (Phase 13); if they stay forever,
4 of 8 is the change that works, not an easier happiness.

**Diplomacy share of the budget:**

| Share | World GDP | Members | Relations from 20 |
| --- | --- | --- | --- |
| 6% | 9,387 | 23 | 477 |
| 12% | 9,401 | 24 | 522 |
| 24% | 9,447 | 26 | 543 |

**Recommended: keep 12%.** Twice as much gives only 4% more good relations.

## Open settings of Phase 9 (`src/game/settings.ts`, start values approved by the owner, to test)

| Setting | Now | Section |
| --- | --- | --- |
| `alliances` | from relation 20; without orders from 50 with the chance (R − 20) ÷ 80; wait 5 turns; offers stay open one more turn | 21, 37 |
| `allianceContribution` | 25% voluntary, 50% forced (agreed) | 25 |
| `allianceShares` | diplomacy 12%, science 0%, reserve 0% | 24 |
| `happiness.membership` | security +10 voluntary, −30 forced | 13 |
| `independence` | 5 of 8 for 10 turns; 10%, 10 happiness points, 1 growth point | 28 |

## Known problems

- One short stay in an alliance brings many science levels for one lost contribution (see the trial).
- Happiness is practically never won by a forced member, so the rule is 5 of 7.
- A small free country beside a large alliance spends most of its diplomacy money on it.
- The test plan overbuilds factories in India (Phase 8 summary); the AI's economy minister must check that it can pay for their materials.

## What Phase 10 (loans) must decide

- **What an alliance lends.** Its reserve is 0% until the leader changes it, and a reserve loses to inflation.
- **What counts as income.** Loans must stay out of national income (`budget.ts`, `lateMoney`), and a repaid loan is no real income: today it
  would go back to the members by national income; only the reasons "loan interest" and "tribute" are shared equally.
- **No leaving with a loan** (section 35.2). Today this holds only for forced members; voluntary members need it too, and dissolving, because it frees members.
- **Open loans when an alliance ends or expels a member**: who owes what to whom.
- **Withheld income shares** of a defaulter (section 33), and that they pay its debt.
- **Default into forced membership**: which alliance, when the lender is a country or the borrower leads an alliance itself.
- **Payment order**: loan payments (stage 5) come after the departments have split the money.

## What later phases must decide

- **Phase 11:** the spying part of the alliance's budget; the sum of the members' spying and counter-spying; a part of a member that leaves.
- **Phase 12:** the military part; a captured leader and merging alliances (a change of leader is not handled yet in the independence counter);
  tribute as real income; whether war and sanction penalties add up; uprisings.
- **Phase 13:** when to found, join, leave, expel, dissolve and declare independence; the budget split; whom to accept, given the science it gets;
  the culture, military and science checks before accepting; paying for the materials of new factories.
