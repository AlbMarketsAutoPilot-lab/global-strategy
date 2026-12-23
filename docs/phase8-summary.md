# Phase 8 — Diplomacy and trade: summary (step 6)

> **Changed on 23 December 2026:** the old alliances were removed (concept, Part VII). Every country now sanctions by itself, and no trade
> goes to allies first. What this page says about alliances is history. `tests/phase8.test.ts` now uses sanctions between single countries.

Phase 8 gives every pair of countries one relation from −100 to +100, which only their actions change:
- a diplomacy department (3% at the start), split over countries by default or by order;
- relations from diplomacy money, trade and sanctions, moving 20% of the way each turn;
- deals at an own price, once or every turn; trade agreements that halve transport; sanctions by an alliance (rule only until Phase 9).

Orders come only from tests until players and the AI exist. Checked by `npm test`: 468 tests, all passing on 22 December 2026.
`npm run typecheck` is clean.

## Acceptance test (Part XIII)

The Part XIII test is "Relationships come only from in-game actions". It is checked in `tests/phase8.test.ts`: 20 turns with seed 12345 and the
development plan of `tests/dev-plan.ts`, in two games. **Plain**: no diplomacy, deal, agreement or sanction orders. **Mixed**: two test
alliances of five countries; the West sanctions Brazil on turns 5 to 11, so the whole East is hit; Egypt, Indonesia and Switzerland are
sanctioned later; Egypt joins the West for three turns; own diplomacy orders, about 600 offers of deals, about 100 proposals of agreements.

| Check, for every country, pair and turn | Result |
| --- | --- |
| Mixed game played twice with one seed | identical |
| Pairs without money, trade or sanction | exactly 0, never stored or logged (plain: 6,779 of 9,730 pairs) |
| Diplomacy payments, relations, deals, agreements, transport | equal to a second calculation in the test |
| Trade between sanctioned pairs | none, food and science metals included |
| A sanction against a member | hits its whole alliance; Egypt brings its own to the West and takes it away again |
| Deal between France and India across the sanction | pauses on turns 5 to 11, goes on from turn 12 |
| Market shares | equal shares; nobody who is short could get more. Where a buyer ran out of money: nobody gets less than the first equal share |
| Goods and money | start − sold + bought = end, to the unit |
| Impossible orders | 140 refused for 34 reasons, each logged and without any change |

The checks can fail: 27 rules broken on purpose in temporary copies were all caught. No game code was changed.

## Values reached on turn 20 (billions)

| Game, with the plan | GDP | Reserve | Population | Happiness | Relations (20 or more) |
| --- | --- | --- | --- | --- | --- |
| Plain | 8,916 | 313 | 8,897 million | 8.6 to 17.5 | 1,018 (354) |
| Mixed | 8,825 | 383 | 8,889 million | 5.5 to 17.9 | 1,098 (342) |

## Trials

**Two alliances without sanctions** (mean of 6 runs: one normal, and one each with Brazil, Italy, Japan, Mexico or Spain without orders):

| Version | World GDP turn 20 | Lowest to highest |
| --- | --- | --- |
| No alliances | 8,922 | 8,627 to 9,212 |
| Both alliances | −5.4% | 8,286 to 8,809 |
| Only "members buy first" | −5.3% | 8,233 to 8,805 |
| Only "no transport cost" | −0.7% | 8,827 to 8,907 |
| Both alliances without India (4 runs, against the same 4) | −0.4% | 8,646 to 9,006 |

The drop is real, but it is India under the test plan: buying first, it builds 96 instead of 27 billion of industry capital, runs out of money for
materials on turn 15, and loses 374 of the 423 billion. **Keep the rule** (owner, 22 December 2026); the AI's economy minister must check that
it can pay for the materials of new factories.

**Two countries that sell to each other at 200%** (five pairs, up to 90% of their best surplus every turn): at most 1.1 billion of GDP on paper
each (Australia +3.5%, Brazil +0.4%; the other pairs 0.1% or less), 0.2 happiness points, no extra tax or budget income. **Keep the rule**
(owner, 22 December 2026). If GDP ever decides rankings or victory, count deals at the world price at most: one line in `gdp.ts`, tested.

## Open settings of Phase 8 (`src/game/settings.ts`, start values approved by the owner, to test)

| Setting | Now | Section |
| --- | --- | --- |
| `departmentShares.diplomacy` | 3%, from health | 9, 11 |
| `diplomacy` | 4,000 × money ÷ national budget, at most 40; partners from 1% of the smaller GDP | 49 |
| `relations` | 20% a turn; 300 × trade ÷ smaller GDP, at most 30; below 0.1 = 0 | 49 |
| `deals` | 50% to 200% of the world price; offers stay open one more turn; without orders: from 100% and relation −20 | 17, 50 |
| `tradeAgreements` | from relation 20, ends below 10, half of the transport cost | 16, 17 |
| `sanctions` | −50 in the relation target | 17 |

## Known problems

- When a buyer runs out of money, the goods it gives back are shared out once more. An exporter that buys the same good, or a sanctioned
  country, can miss a little of this: usually under 3 points of its share, at most 9 in the cases seen.
- After a sanction is lifted a deal may deliver little, because the seller's allies buy first (section 17).
- On turn 20 the market fills only part of the lithium, iron and bauxite orders, so a deal at the world price jumps the queue (Phase 13).
- Effects that wait: culture, spying (Phase 11), war, capture and non-aggression treaties (Phase 12), trade in manufactured goods.

## What the test page (Phase 8b) must decide

- **Which game it shows.** Without orders no country builds mines or factories. The test plan gives a lively game, but it is test code: may the page use it?
- **How it runs in a browser.** The game is TypeScript run by Node without a build step; browsers need JavaScript, so a small free build is needed.
- **Speed and memory.** A turn takes about a second in Node, and the log grows every turn: does the page keep the whole log or only the last
  turns, and does the game run beside the page (a web worker) so that it does not freeze?
- **Data.** How the country data and the map shapes reach the page, and how large the download may be.
- **Which numbers** each country shows, and whether relations are shown on the map.
- **Publishing.** GitHub Pages from which branch or workflow, and how the page says that it is only a test.

## What Phase 9 must decide

- **Relations and invitations.** The chance is (R − 20) ÷ 80, but R reaches at most 90, or 70 without culture: is a chance of at most 63% right?
- **Order in stage 6.** Changes of membership must come before `sanctionStage`.
- **Who pays diplomacy.** Members stop funding their own (section 50): what happens to their department share, and how the alliance splits its money.
- **Relations of an alliance.** Whether members keep a relation each or share one, and whether members have one with each other.
- **Buying first.** It is worth a lot to a member with large factories: check it again with alliances that change.
- **Sanctions.** What they cost, a shortest length, and when an AI leader uses or lifts one.
- **Shared research.** Pooled points should use the largest member's population, or pooling gives no gain (Phase 7).
