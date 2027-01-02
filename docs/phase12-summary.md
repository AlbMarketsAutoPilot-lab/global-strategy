# Phase 12 — Military, vassals, conquest: summary (step 13)

Every country can build an army of seven forces, satellites and atomic bombs, make war and peace, conquer, ally, protect or be protected; conquered
regions can rise and become free again. The rules are in the master concept, sections 8, 20 to 29, 31 to 35, 45, 48 and 49.

Checked by `npm test`: 864 tests, all passing on 31 December 2026. No game rule or setting was changed in this step. The known games are the same as after step 12.

## Acceptance check: no starting military; every action has a measurable cost

`tests/phase12.test.ts` and `tests/phase12-game.test.ts`:

| Check | Result |
| --- | --- |
| Start under each of the six systems | nobody has forces, soldiers, satellites, bombs, wars or vassals |
| 20 turns without a military order, with and without the test plan | still nobody has an army |
| War before turn 11 | refused for every country, every year |
| 26 actions, each in the same year played twice, with and without it | the difference is the cost of the rules, worked out again in the test |
| Every kind of military entry in the log | belongs to an action with a tested cost, or is in a list that says why it needs none (for example: a refusal, or something that ends) |
| 16 kinds of impossible orders | refused with a reason; nothing changes |
| 24 turns with all tools at once, separate books for every country | every unit, satellite, bomb and dead soldier is explained; 21 countries absorbed, 3 conquered, 5 freed |

What the actions cost:

| Action | Cost |
| --- | --- |
| Forces, satellites, bombs | money, materials, soldiers or science, and upkeep every year |
| Missiles | money of the defence department, so fewer new forces |
| Declaring war | relation target −50, security from +20 to −50, all trade with the enemy, agreements, alliances with the enemy's allies |
| Attacking | food and oil, dead soldiers, lost units, a year of weariness |
| Peace | tribute, or 10 points less morale for an attacker that gets nothing |
| Conquest | an unhappy region, relations −5 with everybody, the army of the loser is gone |
| First atomic strike | −60 happiness, −100 relations, all alliances, all trade for 10 years |
| Alliance, attack with an ally | the partner is at war too and sends at least half of its army; the question costs a year |
| Vassal / protector | 25% of its income and half price / a war for its vassal |

**No action without a cost was found.** 28 rules were broken on purpose; 26 were caught at once, the other two after the tests were made stricter.

## Trial 4: everything together (nothing changed)

`node scripts/measure.ts … --only=all`: six systems, taxes from 15 to 25%, armies, military science, spies that steal, both kinds of satellites, loans,
all alliances, vassals, uprisings, bombs only as a last stand or an answer. Average of 6 games of 40 turns; the last column 2 games of 100 turns.
The full table with the lowest and highest game is in `docs/measured.md`.

**Limit:** the countries are simple robots that attack whenever they are clearly stronger. This is close to the worst case, not a normal game.

| | Everything | Without war | War without alliances, vassals, uprisings | Everything, 100 turns |
| --- | --- | --- | --- | --- |
| Countries left (of 140) | 81 | 140 | 60 | 54 |
| Small countries left (smaller half, 70) | 25 | 70 | 14 | 14 |
| Their share of world GDP, turn 10 → end | 7.6 → 4.2% | 7.6 → 7.4% | 7.5 → 2.4% | 7.5 → 2.4% |
| Share of the 10 largest, turn 10 → end | 53.6 → 56.5% | 53.6 → 54.7% | 53.6 → 60.6% | 54 → 64% |
| Largest country, share of GDP | 18.7% | 18.6% | 20.3% | 20.9% |
| Conquests by war | 81 | 0 | 80 | 120 |
| of them by twice the GDP / five times the GDP | 70 / 42 | – | 70 / 42 | 100 / 61 |
| Conquered in 100 years: larger / smaller half | 1.1 / 5.4 | – | 1.4 / 6.1 | 0.9 / 3.9 |
| Small countries conquered by one of the 10 largest | 6 | – | 7 | 8 |
| Revolts | 35 | 0 | 33 | 81 |
| Uprisings / won | 41 / 21 | – | – | 125 / 34 |
| World GDP, billion | 10,341 | 10,555 | 9,901 | 13,880 |

### Measurement correction before Phase 12b step 2

The six aggressive games averaged 350 declaration orders and 247 actual declarations over 40 turns. The two 100-turn runs had 517 and 518 accepted declarations from 676 and 648 orders. The longest observed war lasted 11 turn intervals in both runs. All score comparisons below use 50 for strong relations, even when alliance eligibility changes.

**First loss matters to a human player.** By turn 49, 72 and 73 different countries had fallen, including 55 of 70 small countries in each game. The counts were unchanged on turn 50. By turn 100 the counts were 89 and 95, including 59 and 61 small countries. A freed country can reappear in the ranking, but its original player has already lost. These are stress tests with scripted opponents.

### Boredom, excitement and fairness

| | Usual games (`docs/measured.md`) | Usual, 25 wars | Everything | Without war | War without the three | Everything, 100 turns |
| --- | --- | --- | --- | --- | --- | --- |
| Empty years (boredom) | 5.9% | 6.6% | 4.0% | 6.8% | 3.9% | 4.9% |
| Lead changes / leaders (excitement) | 16 / 7 | 13 / 8 | 12 / 8 | 9 / 5 | 22 / 13 | 32 / 11 |
| Small countries in the top 10 (fairness) | 6 | 6.5 | 5 | 5 | 4 | 1.5 |
| Link between population and place (0 = fair) | −0.10 | −0.22 | −0.18 | −0.02 | −0.19 | −0.03 |

- **Empty years are uncommon** under this rank-based measure. Human boredom and the availability of meaningful choices have yet to be tested.
- **Excitement:** 12 lead changes in 40 turns are above the target (at least 10 in 100). Alliances, vassals and uprisings make the first place calmer
  (22 → 12; the games of the two versions do not overlap).
- **Fairness:** until turn 40 small countries that survive do well. After 100 turns of constant war only 1 or 2 are in the top 10.

### What else it shows

- **Alliances, vassals and uprisings save countries:** 81 instead of 60 are left, and 25 instead of 14 small ones. The number of conquests is the same;
  the difference is mostly the 21 countries that became free again.
- **Few small countries have a friend:** 7% of their years with a military ally, 0.6% with a protector. With an ally they are attacked five times
  less often. Cases with a protector are too few (one or two a game) to judge here; the trials of steps 10 and 11 did that.
- **Uprisings fail more often in long games:** 27% won here, 62 to 67% in the trials of step 12. There nobody researched military science. A conqueror's
  Land science and morale count against the fighters, who get nothing for the science of their people, so their strength stays the same while armies get better.
- **Atomic bombs:** the first on turn 63 or 64; 4 and 7 countries ever had one; none was used in 200 years. With "only as a last stand" bombs do not decide games.
- **Systems of government:** on turn 40 between 48% (social democracy, single-party state) and 74% (market democracy) of their countries are left. Without
  war the average place is best for social democracy (33% from the top) and market democracy (38%), worst for the single-party state (66%) and military rule (65%). War brings
  them closer together (43% to 58%). Each system had the same countries in every game, so part of this is the countries, not the system.
- **Loans:** nobody missed an instalment, so there were no absorptions in this trial.

## Do big countries still crush small ones?

**Yes, in a world where everybody attacks whenever it can.** 87% of the conquests are by a country with at least twice the GDP, half by one with at least five
times, and small countries fall about five times as often as larger ones. But it is not the giants: the 10 largest take only about 6 of the 45 small countries lost;
medium-sized neighbours take the rest. The largest country gains nothing from war within 40 turns (18.7 and 18.6%).

**The European Union:** of its 24 countries 14 are left on turn 40. Only 3 of the 10 lost ones belong to a country outside the Union; the others were taken by
other members. Its share of world GDP goes from 6.5 to 5.7%, without war to 5.9%.

**Recommendation: no trial with a united European Union now.** It would stop the wars between its members, but not help the small countries elsewhere, and
it would be one more large country (about 6% of world GDP) beside its small neighbours. The cause is how often the robots attack, and that is decided in Phase 13.
Look at it again in the fun check (13b), only if small countries still fall too often with the AI. The owner agreed (31 December 2026).

## What later phases must decide

**Phase 13 (AI)**
- **When it attacks.** The most important point: with "whenever it is 1.5 times stronger" half of the world is gone by turn 100, and section 6m allows at most 10% of
  the played countries before turn 50. It must count relations, the unhappy region, the defeat and the supplies, not only strength.
- How it builds its army (mostly ground forces), keeps the oil for an attack, and when it offers and accepts peace.
- How small countries look for a protector or an ally early: they must care for their relations, because both need 50. Keep 50; measure the pair India and China.
- Whether a vassal is worth it: count the 25% and the half price for the surplus (exporters lose most).
- How many troops it sends against an uprising; whether fighters should count part of the Land science, if uprisings still fail so often (a rule change, only with the owner's approval and a trial).
- Bombs: first only as a last stand (agreed). Nobody used one here, so check that they are not a waste of money.
- Satellite requests between countries (the owner's idea) and their limits.
- Not measured until the AI exists: +50% science for a Military ally that is behind, the penalty of a conquest on relations.

**Phase 13b (fun check)**
- The systems of government, with the countries changed from game to game; the single-party state and military rule look weak in peace.
- Small countries in games of 100 turns and more; if they still fall too often: the united Union, or other help.

**Phase 14 (rankings and victory)**
- Who wins on turn 500.
- Domination: vassals and conquered regions count (section 54), but nobody came close here (at most 14 regions, 2 or 3 vassals), so test whether it can be reached at all.
- The Diplomacy victory needs 94 countries; after 100 turns of constant war only 50 to 58 are left, so it needs a share of the countries that are left, or another rule.
- A first atomic strike loses the Diplomacy and the Culture victory (agreed).
- What a country keeps in the history of the rankings after it was conquered and freed again.
