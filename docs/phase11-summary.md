# Phase 11 — Intelligence: summary (step 5)

Every country has a spying department (1% of the budget). It splits the money between counter-spying, target countries and money kept for
actions. The rules are in the master concept, section 49:
- spying power above the target's counter-spying is a success: a secret, exact report for two turns, and actions that turn;
- equal or lower is caught: the relation drops by 10 at once;
- actions: steal the next level of a technology, or take up to 10 happiness points for one turn;
- a No spying alliance forbids spying on the ally and gives both 10% more counter-spying.

Orders come only from tests until players and the AI exist. Checked by `npm test`: 575 tests, all passing on 23 December 2026. No game rule or
setting was changed, and the known games are the same (seed 12345, turn 20: 8,916 / 313; without orders 5,975 / 899; with loans 8,888 / 306; with
disasters 8,728 / 317).

## Acceptance check: effectiveness depends only on developed capability

`tests/phase11.test.ts` repeats the same turn with 700 spying attempts and changes one thing at a time:

| Changed | Result |
| --- | --- |
| Money, budget efficiency, Space and satellites, Computing, tourism, No spying alliance | the powers change exactly by the formula |
| Seed, population, workers, GDP, income, reserve, debt, system, taxes, happiness, revolts, services, other science, past thefts, relations, sanctions, other alliances, order of the countries | no power and no result changes |
| Every country with the same money and levels | the smallest is as strong as the largest |

A bigger country can still spend more money. There is no luck and no bonus beyond that.

It also plays 20 turns with six systems, sanctions, alliances and random orders. A model written separately takes its numbers from the
countries, not from the log, and says before each stage what must happen:

| Check, every turn | Result |
| --- | --- |
| The game played twice | identical, both logs too |
| 7,229 attempts (3,466 successes, 3,763 caught) | equal to the model, with every power, payment and relation drop |
| 41 thefts and 1,675 cases of unrest | equal to the model: price, order, limits, level, money and happiness |
| Reports | exact, valid for two turns; without one only public data is known; a victim never learns who succeeded |
| 35,031 impossible orders, of 17 kinds | refused with the reason the model expects, logged, without any change |
| Totals | balance, and every change is logged |

30 rules were broken on purpose (luck, a bonus for size, a longer report and so on). All are caught; the test was made sharper for one of them.

## Trial: is theft too strong or too weak? (nothing changed)

6 runs per variant with start taxes from 18.75% to 21.25%, turn 20, against the same runs without theft (± = margin of error). The thieves
know everything about their victims and nobody spies back, so this is the most that theft can give.

| Who steals | Share of the budget | Price | Thefts | GDP of 14 thieves | World GDP |
| --- | --- | --- | --- | --- | --- |
| 14 countries | 1% | ¼ | 28 | +3.5% ± 0.2 | +0.3% |
| 14 countries | 1% | **½ (now)** | 28 | +3.5% ± 0.2 | +0.3% |
| 14 countries | 1% | 1 | 21 | +2.9% ± 0.1 | +0.2% |
| 14 countries | 5% | ½ or 1 | 51 | +4.4% ± 0.1 | +0.3% |
| All | 1% | ½ | 332 | the same 14: +2.7% ± 0.2 | +5.0% ± 0.6 |
| All | 5% | ½ or 1 | 329 | the same 14: +2.8% ± 0.2 | +5.1% ± 0.5 |

- Theft is strong for its cost, but **the price is not what limits it**: ¼ and ½ give the same thefts, and the full price only a quarter fewer.
  In most turns the thief finds no country that is ahead, cheap to spy on and not robbed in the last 5 turns.
- Theft gives more than the same money for science (+0.1% in the trial of step 4). Section 49 says that spying must never be worth more than
  diplomacy; in GDP it is worth more today, because diplomacy brings alliances and agreements only when somebody proposes them.

**Recommendation: keep half price and 1 level a turn**, and test again in Phase 13, when victims defend themselves. If theft is then
still too strong, try a longer wait rather than a higher price (the wait was not tested).

Unrest was not tried again: in step 4, 10 points every turn changed nothing in normal play, and 30 points gave revolts and −6.6% GDP.

## What later phases must decide

**Phase 12 (Military, vassals, conquest)**
- What a report shows of the military: recommended units per domain and the four military sciences, exact like the rest.
- Theft of military science: recommended the same rules and price, from the turn those sub-branches open.
- Spying in war: whether a caught spy still costs 10 when war already takes 50, and whether a No spying alliance can outlive a war between
  its members' other allies.
- One-way reports of vassals (agreed, sections 26 and 49): recommended to read them in `knowledge.ts`, so that nothing is stored twice.
- Conquest: reports, missions, past thefts and No spying alliances of a conquered country. Recommended: all end; its science is decided with
  conquest itself.

**Phase 13 (AI)**
- When the AI spies, on whom, and how it splits the money. Without orders everything goes to counter-spying.
- What it assumes about a country without a report; it may read others only through `knownAbout` in `src/game/knowledge.ts`.
- How it defends itself: small countries are easy victims, because counter-spying counts in money and not per person.
- Whether it raises unhappiness at all: 10 points matter only close to a revolt.
- Check theft again, and that diplomacy stays worth more than spying.
