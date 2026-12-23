# Phase 10 — Loans and debt: summary (step 3)

One country can lend money to a neighbour. The rules are in the master concept, sections 11 and 30 to 35.4:
- at most 30% of the borrower's GDP, 7% a year, 10 equal instalments (142% in total), early repayment without a penalty;
- one open loan per country; a lender promises at most its national income;
- instalments come first, right after the taxes. Who cannot pay pays all it has; the rest stays owed with interest and it gets a warning;
- after 3 missed in a row the lender may absorb the country. Until Phase 12 the log only says so and the loan goes on.

Orders come only from tests until players and the AI exist. Checked by `npm test`: 490 tests, all passing on 23 December 2026.

## Acceptance test (Part XIII)

"Every loan, payment and missed instalment resolves consistently": three games of 20 turns with seed 12345 and the test plan. The third,
in `tests/phase10.test.ts`, has countries without loan orders, sanctions between lenders and borrowers, borrowers without taxes for 2 to 5
turns, and impossible orders every turn.

| Check, every turn | Result |
| --- | --- |
| Each game played twice | identical; in the third game both logs too |
| Payouts, instalments, missed ones, warnings, early repayments, lapsed loans | equal to formulas written separately |
| Debt of each country, and all debts together | exactly what is still owed |
| Taxes, inflation, national income, GDP | equal to formulas without loans; only interest is income |
| Same turn with and without a payout | same taxes, national incomes and GDP in all 140 countries |
| Sanctions | change nothing: loans are agreed, paid out, repaid and missed across them |
| Impossible orders | refused with the reason a separate model expects, logged, without any change |
| World money and debt | balance; every change is logged |

| Game, turn 20, billions | GDP | Reserve |
| --- | --- | --- |
| No loans | 8,916 | 313 |
| Random loans | 8,888 | 306 |
| Random loans, borrowers lose their money | 8,728 | 317 |
| Third game (a third of the countries often take no taxes) | 8,420 | 237 |

20 rules broken on purpose: 19 were caught at once. The other (a lender with two agreed loans and money for one) now has its own test and is
caught too. No game rule was changed.

## Trials (nothing changed)

About a third of the countries borrow nearly the maximum on turn 5 and pay from turn 7; two different groups of borrowers (39 and 48 loans).

| Taxes of the borrowers from turn 7 on | Missed at least once | 3 in a row by turn 20 |
| --- | --- | --- |
| 5%, 10% or 20% | none | none |
| 4% | 5% and 10% | 5% and 8% |
| 2% | 90% and 81% | 85% and 81% |
| 0% | 97% and 96% | 95% and 94% |

- **Recovery:** taxes come in before the instalment, so a country that goes back to 20% pays in full the same turn and the row ends. The
  loan takes longer: 11, 12, 14 or 18 turns instead of 10 after 1, 2, 3 or 5 turns without taxes.
- **Why:** an instalment on the largest loan is 4.3% of the GDP at the time of the loan. Only taxes below that, or a collapse of GDP, lead
  to missed instalments. A country is not absorbed by accident.
- **Interest of 5%, 7% or 10%:** no missed instalments at 5% or 20% tax, and the same world GDP within 1%.
- **Largest loan of 20%, 30% or 40% of GDP:** with 40%, 8% and 15% of the borrowers with 5% tax reach 3 in a row; with 20% and 30% none.
- **Recommendation: keep 7% and 30%.** Look again when armies, tribute and vassal fees exist, because they make budgets tighter.

## Two points for the owner

1. **Interest and inflation.** Section 11 lists interest received among the money that inflation spares, because it could not be spent yet.
   In the game interest arrives before the departments, so it can be spent the same turn, and what is left loses value like any other
   reserve. Recommendation: keep the game and take interest out of that list in the concept.
2. **Old offers.** An offer is measured against the lender's income when it is made. If the income falls before the other side accepts, the
   loan is still agreed (in one test game a lender whose income had fallen to 0.4 billion had promised 1.3). No money can be missing: the loan is only
   paid out if the lender has it. Recommendation: keep it.

## What later phases must decide

**Phase 12 (absorption and conquest)**
- When: recommended in stage 2, right after the third missed instalment and before the departments. The lender cannot decline (section 31).
- A winner can have several debts, even two to the same lender. Today there is one loan per borrower and one per pair (`openLoanOf`,
  `loanKey`, `checkLoans`), so this must change.
- Debts taken over can join countries that are not neighbours, or form a circle, which is impossible today. Recommended: allow both, and
  handle absorptions one by one in a fixed order.
- The loans the absorbed country gave, and its open offers (section 35.3, points 4 and 5, are proposals).
- Payment order after the loan: tribute, vassal fee, upkeep. The dark age after a missed instalment (section 52).

**Phase 13 (AI)**
- When to lend: a loan earns 7%, an unused reserve loses value. When to borrow: with the test plan a loan does not clearly raise GDP.
- Its limit of 10% of the budget means loans of about 14% of GDP, far from any danger.
- Keep taxes above the instalment, and raise them at once after warning 1. When to repay early.
