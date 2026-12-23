// Taxes and the national budget (Phase 5 step 6, sections 7, 11 and 12; owner, 22 December 2026). Stage 2:
// - tax = tax rate × (last turn's GDP − last turn's resource sales), rounded down. The budget already received those sales
//   in full, so they are not taxed again; food sales are taxed, because the farmers got that money.
// - Turn 1 has no last turn, so it taxes the labour-only GDP: A × all effective workers (section 7) × the
//   productivity of the system of government.
// - Every country has its own tax rate (systems.ts, Phase 6 step 6): it stands until an order changes it.
// - The tax goes into the country's money. What was not spent before is still there: that is the reserve.
// - What is left after tax is the people's money for this turn; they buy missing food with it (foodmarket.ts).
// - Before the taxes, inflation reduces the reserve (Phase 6 step 5b): it loses reserve ÷ last turn's GDP, at most half. Only
//   money that could have been spent last turn counts; what arrived after the split (resource sales, tourist fees) does not.
// - The national budget that diplomacy is measured against (section 49, Phase 8 step 1) is this turn's tax + last turn's
//   resource sales, tourist fees and interest on loans it gave (withheld interest too), before inflation and without the reserve (nationalIncome).
// - Contributions that an alliance gave back last turn (Phase 9 step 2) are no income: they count as late money for inflation, but
//   not in the national income, so they are not contributed or taxed again. A share of an alliance's income does count.
// - What an alliance withholds from a member in default (Phase 10 step 3) is no income of that member: it never had it, so it pays no
//   contribution on it. For a country that gets it as the lender it is late money, and only the interest is income.
// - The reserve of an alliance has inflation too, measured against the GDP of its members.
// Members pay their alliance right after (alliance-budget.ts), then loans are paid (loans.ts, Phase 10 steps 1 and 2) and alliances split their budgets, then the departments share out the money (departments.ts, Phase 6
// step 3). Later phases add tribute and fixed payments.
import type { GameState } from './state.ts';
import type { CountryState } from './world-turn1.ts';
import type { Settings } from './settings.ts';
import { calculate, incomeWithheldReason, inflationReason, inflationRule, returnReason, returnWithheldReason } from './calclog.ts';
import { effective } from './formula.ts';
import { roundDown, unitOf } from './ledger.ts';
import { interestReason, loanReason, repaidReason, withheldInterestReason, withheldRepaidReason } from './loan-terms.ts';
import { productivity, rateRefusal } from './systems.ts';

/** What the workforce makes from labour alone, whatever sector it works in (section 7), money units. */
export function labourOnlyGdp(c: CountryState, s: Settings): number {
  return s.productionConstantA * effective(c.workers, s) * productivity(c, s);
}

/** What each money account got last turn beside its taxes. all: everything that came after its money was split, for inflation. income:
 *  the same without the contributions an alliance gave back (returned) and what it withheld for a loan; resource sales, tourist fees and shares of an alliance's income are left.
 *  Loans (Phase 10 step 1) come before the split, so they are in neither, except withheld payments, which come after it; interest is
 *  apart, because it is income all the same.
 *  A loan and what is repaid of it are no income (section 11). */
function lateMoney(state: GameState): Record<'all' | 'income' | 'returned' | 'interest', Map<string, number>> {
  const [all, income, returned, interest] = [new Map<string, number>(), new Map<string, number>(), new Map<string, number>(), new Map<string, number>()];
  const special: Record<string, Map<string, number>[]> = { [loanReason]: [], [repaidReason]: [], [interestReason]: [interest], [returnReason]: [all, returned],
    [incomeWithheldReason]: [], [returnWithheldReason]: [], [withheldInterestReason]: [all, interest], [withheldRepaidReason]: [all] };
  for (let i = state.ledger.moves.length - 1; i >= 0 && state.ledger.moves[i].turn >= state.turn - 1; i--) {
    const m = state.ledger.moves[i];
    if (m.turn !== state.turn - 1 || m.kind !== 'money' || m.reason === 'taxes') continue;
    for (const late of special[m.reason] ?? [all, income]) late.set(m.to, (late.get(m.to) ?? 0) + m.amount);
  }
  return { all, income, returned, interest };
}

/** Stage 2, before the taxes: inflation on every country's reserve, then on every alliance's. It is a loss, not a payment, so no department pays it.
 *  One logged "reserveInflation" calculation per country or alliance that loses something. */
export function inflationStage(state: GameState): void {
  const { highest } = state.settings.reserveInflation;
  if (!(highest >= 0 && highest <= 1)) throw new Error(`reserveInflation.highest must be a number from 0 to 1: ${highest}`);
  const late = lateMoney(state).all;
  for (const c of state.countries) {
    const id = c.data.id;
    const lateIncome = late.get(`${id}.money`) ?? 0;
    const reserve = Math.max(0, c.money - lateIncome);
    if (state.turn === 1 || reserve === 0) continue;
    const rate = c.gdp > 0 ? Math.min(highest, reserve / c.gdp) : highest;
    const lost = roundDown(reserve * rate, unitOf(state, 'money'));
    if (lost === 0) continue;
    calculate(state, { rule: inflationRule, section: '11', subject: id, inputs: { reserve, lateIncome, lastGdp: c.gdp, highest }, result: { rate, lost },
      moves: [{ from: `${id}.money`, to: 'outside.economy.money', amount: lost, reason: inflationReason }] });
  }
  for (const a of state.alliances) {
    if (a.budget === 0) continue; // its income is shared out in the turn it arrives, so all it has now is reserve
    let lastGdp = 0;
    for (const c of state.countries) if (c.allianceId === a.id) lastGdp += c.gdp;
    const rate = lastGdp > 0 ? Math.min(highest, a.budget / lastGdp) : highest;
    const lost = roundDown(a.budget * rate, unitOf(state, 'money'));
    if (lost === 0) continue;
    calculate(state, { rule: inflationRule, section: '11', subject: `alliance.${a.id}`, inputs: { reserve: a.budget, lastGdp, highest }, result: { rate, lost },
      moves: [{ from: `alliance.${a.id}.budget`, to: 'outside.economy.money', amount: lost, reason: inflationReason }] });
  }
}

/** Stage 2: every country's taxes. One logged "taxes" calculation per country, only when there is or was income. */
export function taxStage(state: GameState): void {
  const s = state.settings;
  const unit = unitOf(state, 'money');
  const { returned: back, income: late, interest } = lateMoney(state);
  for (const c of state.countries) {
    const id = c.data.id;
    const rate = c.taxRate;
    const wrong = rateRefusal(c, rate, s);
    if (wrong !== '') throw new Error(`${id}.taxRate: ${wrong}`);
    const inputs: Record<string, number> = { taxRate: rate, reserve: c.money };
    let taxed: number;
    if (state.turn === 1) {
      taxed = roundDown(labourOnlyGdp(c, s), unit);
      inputs.labourOnlyGdp = taxed;
    } else {
      taxed = c.gdp - c.resourceSales;
      inputs.lastGdp = c.gdp;
      inputs.lastResourceSales = c.resourceSales;
    }
    const lateIncome = late.get(`${id}.money`) ?? 0;
    inputs.lateIncome = lateIncome;
    const returned = back.get(`${id}.money`) ?? 0;
    if (returned > 0) inputs.returnedContribution = returned;
    const loanInterest = interest.get(`${id}.money`) ?? 0;
    if (loanInterest > 0) inputs.loanInterest = loanInterest;
    if (taxed === 0 && c.peopleMoney === 0 && lateIncome === 0 && loanInterest === 0 && c.nationalIncome === 0) continue;
    const tax = roundDown(taxed * rate, unit);
    const peopleMoney = taxed - tax;
    const nationalIncome = tax + lateIncome + loanInterest;
    const sets = [];
    if (peopleMoney !== c.peopleMoney) sets.push({ address: `${id}.peopleMoney`, value: peopleMoney });
    if (nationalIncome !== c.nationalIncome) sets.push({ address: `${id}.nationalIncome`, value: nationalIncome });
    calculate(state, { rule: 'taxes', section: '11', subject: id, inputs, result: { tax, available: c.money + tax, peopleMoney, nationalIncome },
      moves: tax > 0 ? [{ from: 'outside.economy.money', to: `${id}.money`, amount: tax, reason: 'taxes' }] : [],
      sets });
  }
}
