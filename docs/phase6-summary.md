# Phase 6 — Government, taxes, happiness: summary (step 9)

Phase 6 gives every country a government that spends its money and people who react to it:
- government staff and budget efficiency; departments with standing shares; inflation on the reserve;
- student places and default enrolment; services per person; an infrastructure budget;
- six systems of government and a tax rate per country;
- happiness from nine inputs, which changes births and migration and can start a revolt.

Orders come only from tests until players and the AI exist. Checked by `npm test`: 354 tests, all passing on 22 December 2026.
`npm run typecheck` is clean.

## Acceptance test (Part XIII)

The Part XIII test is "Every unit of spending is accounted for and explained". It is checked in `tests/phase6.test.ts`: 20 turns with
seed 12345 and the development plan of `tests/dev-plan.ts`, in two games. **Plain**: autocracy and 20% tax everywhere. **Mixed**: the
six systems by turns, half the countries at their highest tax and half at 5%, and Egypt driven into a revolt by valid orders.

| Check, for every country and turn | Result |
| --- | --- |
| Mixed game played twice with one seed | identical |
| Start + taxes + resource sales + tourist fees = payments + inflation + end | exact, to the unit |
| Payments | each has a department, a known purpose and a log entry of its turn; none above its department's share |
| Lost to budget efficiency | exactly the missing efficiency; nothing on purchases |
| Services, infrastructure, happiness, efficiency, taxes, inflation | equal to formulas written separately in the test |
| Migration | nets to 0; each country's change in people = births − deaths ± migrants |
| Forced revolt | starts after 2 turns below 0, strikes 22% and then 16%, ends one turn after happiness is back; then one change of system |
| Impossible orders | 213 refused, each with a logged reason and no change (shares, closed departments, tax rate, system, enrolment) |

The checks can fail: 13 rules broken on purpose in a temporary copy were all caught.

## Values reached (billions)

| Game | GDP turn 1 | GDP turn 15 | GDP turn 20 | Reserve turn 20 | Happiness turn 20 | Migrants | Revolts |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Plain, with the plan | 3,802 | 7,894 | 8,129 | 153 | 5.5 to 16.9 | 0 | 0 |
| Mixed, with the plan | 3,860 | 7,173 | 7,293 | 170 | −6.8 to 25.6 | 34.5 million | 2 |
| Plain, without orders | 3,802 | — | 5,975 | 726 | 5.2 to 20.4 | 0 | 0 |

The plain game's money over 20 turns: income 26,772 taxes + 817 resource sales + 277 tourist fees; spending 9,701 health + 7,761
infrastructure + 5,820 education + 4,387 economy, of which 148 lost to efficiency; 45 lost to inflation; 153 left.

## Trials (nothing changed)

Runs move by several percent when one country acts differently, so each metals value is the mean of 6 runs with the plan: none
changed, or one of Brazil, Japan, Spain, Kenya and Oman without orders.

| Iron, rare earth and lithium limits | World GDP turn 20, mean | Lowest to highest |
| --- | --- | --- |
| Now | 7,991 | 7,564 to 8,134 |
| ×1.5 | 8,206 (+2.7%) | 8,019 to 8,332 |
| ×2 | 8,202 (+2.6%) | 7,985 to 8,358 |

**Recommended: keep the limits.** The gain is small and close to the noise, doubling gives no more than ×1.5, and the limits are real data.
Scarce metals give trade and the Mining science of Phase 7 a purpose.

| Happiness on turn 20 | Now | Income, services, infrastructure scores ×2 | Stronger tax score (0 at 20%, −80 at 40%) |
| --- | --- | --- | --- |
| Without orders | 5.2 to 20.4 | −2.5 to 27.7 | same as now |
| With the plan | 5.5 to 16.9 | −1.7 to 21.0 | same as now |
| Mixed systems and taxes: migrants, revolts | 7.7 million, 0 | 92 million, 6 | 3.1 million, 0 |
| Mixed systems, all at the highest tax: revolts | 9 | 14 | 15 |

**Recommended: keep the values** until the AI chooses taxes and systems (Phase 13). ×2 widens the range but gives 12 times the migrants;
the stronger tax score only adds revolts at the highest taxes.

## Open settings of Phase 6 (`src/game/settings.ts`, start values approved by the owner, to test)

| Setting | Now | Section |
| --- | --- | --- |
| `governmentStaff`, `budgetEfficiency` | 1 per 100 and 1 per 200 people, half teaching; 80% + 20% × staff ÷ needed | 8, 11 |
| `departmentShares` | economy 40%, health 25%, infrastructure 20%, education 15% | 11 |
| `reserveInflation` | reserve ÷ GDP, at most 50% | 11 |
| `courses.<course>.costShare`, `defaultEnrolment` | 30% and 60% of GDP per worker; 2% of the workforce, 10% of them expert | 8 |
| `geographyCost` | 0.75 + 0.25 × land per person ÷ world, at most 2 | 2 |
| `systems`, `startSystem`, `taxRate` | the section 46 table; autocracy; 20% at the start | 12, 46 |
| `happiness` | the section 13 weights; scores of food, jobs and taxes; security +20; food cap from a 1% shortage | 13 |
| `revolt` | 2 turns; half of \|H\|; 3 turns to change the system | 13, 46 |

## Known problems

- **Narrow happiness.** In normal play nobody is unhappy enough to leave or revolt; only high taxes or neglect do that.
- **A strike does not hurt every sector.** Factories short of metals use them up with fewer workers: Egypt's manufacturing lost nothing
  in a 22% strike, and its energy lost 16%. All other sectors lost exactly the strike's share.
- **Health and teaching staff** are 96% of the need for the world on turn 20, but 63% in the worst country, because gaps are filled only from
  skilled workers without a job, never from services.
- **The seed changes nothing yet**: no rule uses random numbers.
- Without orders the economy share is never spent and no new sector starts (until Phase 13).

## What Phase 7 must decide

- **The scale of research.** One expert gives 1 point and a level costs 500 to 73,000 points, but countries have up to millions of
  experts. As written, most can run all 23 sub-branches at top speed, so there is no choice to make.
- How the science department opens: its start share, and which department gives it up.
- Who becomes a scientist without orders, and how the budget is split between the sub-branches by default.
- How much rare earths, lithium and copper research needs; these metals are already short.
- How effects add up: sector science, robotics, semiconductors and computing on one output; section 47 gives robotics more output per worker,
  the settings give it fewer jobs.
- What to do with effects whose phase does not exist yet (military, spying, wonders, alliances, theft), and what "requirements" means
  in the acceptance test "No technology without its requirements", as section 14 has no technology tree.
