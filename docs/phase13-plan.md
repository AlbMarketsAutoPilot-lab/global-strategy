# Phase 13, the AI: draft plan

Proposed on 31 December 2026, **not approved as a whole**. Update it after Phase 12b and culture (Phase 12c): the AI must then also use submarines, drones, several wars,
phosphate, gold and culture. All numbers are start values, to test. ★ = not in the concept.

## How it works

- The AI only gives orders, through the same stages and refusals as a player's orders. It never changes a value itself.
- It gets only its own country, public data, prices and what `src/game/knowledge.ts` allows. Test: change every hidden number of the others, and its orders stay the same.
- New folder `src/ai`; `src/game` never imports it. `src/dev/dev-plan.ts` stays as it is, so the known games stay comparable.
- The test plan cannot be copied as it is: it reads the stocks of other countries (hidden) in `purchases`, and keeps its memory (`filled`, `production`, `gdp`) outside the game state,
  so a saved game could not continue in the same way.

## Occupation decision in step 11

Use the Phase 12b step 6 trial in [the work plan](../CLAUDE.md#6n-phase-12b--changes-before-the-ai-and-the-order-of-work-approved-by-the-owner-1-january-2027). Compare the ten-year cost of holding the target with peace, trade and defence. Record the expected net gain and any credible threat, scarce resource or decisive domination opportunity. Test whether the draft GDP floor and gain requirement below would wrongly exclude these cases. Keep the same cost and information rules for human and AI players.

## When the AI attacks: all of these must be true

| Condition | Start value |
| --- | --- |
| It knows the enemy's army (spies, satellites or own troops) | ★ no knowledge, no attack |
| Strength, with the target's helper and protector | 1.5 × with exact data, ★ 2 × with rounded data |
| ★ The prize is worth it | target has at least 20% of its own GDP |
| ★ Its people stay calm afterwards | expected happiness at least +5 |
| ★ The target is no friend | relation below 20 |
| Oil, food and money for the attack | ★ 90% covered |
| ★ A reason | Military model: gain above cost; others: gain at least twice the cost, and a missing resource or a real threat |
| Rest | no second conquest within 10 turns, for every model (decided); ★ whether also after every war that it declared |

Measured on turn 20 of one game with the test plan: 122 countries have a neighbour with 1.5 times their GDP; with the rules for prize, happiness and relation 37 are left, 36 of them small. So
the reason, the rest and protection must do the remaining work. In trial 4, 42 of 81 conquests were by a country with at least five times the GDP; the rule for the prize forbids these.

Target: at most 14 countries conquered by turn 50, at most 10 of them small; ★ at least 5 wars per game.

## Steps, one session each

| Step | Task | Open values | Effort |
| --- | --- | --- | --- |
| 1 | Frame: model A to G and system from the seed, restricted view, orders into the turn | ±20% on the weights; each system equally likely | high |
| 2 | Budget shares, urgency, taxes, survival rules | urgency scales, tax target | high |
| 3 | Workers, mines, factories, purchases, phosphate and gold | plan numbers per model | high |
| 4 | Education, science, civil satellites | research weights per model | medium |
| 5 | Deals, trade agreements, loans, limits of contact | asking price, 7% return, 10% limit | medium |
| 6 | Diplomacy money, Research and Trade alliances, sanctions, borders, culture | value of an alliance | medium |
| 7 | Spying, counter-spying, weaker theft, No spying alliance, satellite requests | share for spying, limits on requests | medium |
| 8 | Army: threat, defence share, mix of forces, oil, military science | about 65% ground forces, estimate without a report | high |
| 9 | Protection: Military ally or vassal | 25% plus the half price | high |
| 10 | Defending: war plans, peace, uprisings, bombs | troops sent to a region | high |
| 11 | Attacking and the large trial | all values above | high |
| 12 | Strong and weak AI, acceptance check, test page, summary | mistakes of the weak AI | medium |

- **Tests in every step:** each rule by hand, rules broken on purpose, the hidden-data test, the same seed gives the same game, no order that the game refuses, the known games unchanged,
  the full suite once at the end.
- **Measuring in every step:** a new kind `ai` in `scripts/measure.ts` beside the test plan: boredom, excitement, fairness, before and after. First 1 long game, then 2; 6 only in steps 9 and 11.
  Step 9 also measures the pair India and China; step 11 uses 6 games of 50 turns and 2 of 100.

## Where the concept contradicts itself or has no value

| Problem | Recommendation |
| --- | --- |
| Diplomacy and spying are one column, but two departments | Split 3:1 as now; more to spying under threat |
| "Finance" has an urgency but no department | A risk of missing a payment stops new spending |
| The tax rule lowered GDP and caused revolts in an earlier trial | Keep ±2 points, aim for happiness of at least +10, raise taxes only if the money is really used |
| Attack at 2 × "without a report" | No attack without knowledge |
| Peace "below 30% of the forces", but the minister says after 2 lost waves | Use the minister's calculation |
| The AI "uses the ministers' math", but only Defence has any | Build it in the AI; the ministers can show it later |
| Spying only on threats, though theft also pays | Also allow theft, mostly for the Scientific model |
| Vassal limit of 25% ignores the half price | Count both |
| "My own system" has no ranges | The AI does not use it |
| Difficulty has no levels | Two for now, strong and weak; the weak one only makes more mistakes |

Later, only with the owner's approval: Land science for the fighters in uprisings.

## Speed

A turn with armies takes about 0.7 seconds in Node; the AI may add at most 0.35 (a slow phone: about 2 → 3 seconds). Reading what countries know about all neighbours takes 0.43 seconds
today, because the log is searched again for every pair (`knownAbout`); read it once per turn.
