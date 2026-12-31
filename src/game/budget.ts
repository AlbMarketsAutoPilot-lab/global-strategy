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
//   resource sales, tourist fees, satellite images it sold (sharing.ts), interest on loans it gave tribute and vassal fees it received, before inflation and without the reserve (nationalIncome).
// Loans are paid right after (loans.ts, Phase 10 step 1), then the departments share out the money (departments.ts, Phase 6
// step 3). Tribute comes between the loans and the upkeep (peace.ts, Phase 12 step 4). The fee of a vassal follows the tribute (vassals.ts, step 10).
import { conquestReason, heirOf } from './conquest-terms.ts';
import type { GameState } from './state.ts';
import type { CountryState } from './world-turn1.ts';
import type { Settings } from './settings.ts';
import { calculate, inflationReason, inflationRule } from './calclog.ts';
import { effective } from './formula.ts';
import { roundDown, unitOf } from './ledger.ts';
import { interestReason, loanReason, repaidReason } from './loan-terms.ts';
import { tributeReason } from './peace-terms.ts';
import { feeReason } from './vassal-terms.ts';
import { productivity, rateRefusal } from './systems.ts';

/** What the workforce makes from labour alone, whatever sector it works in (section 7), money units. */
export function labourOnlyGdp(c: CountryState, s: Settings): number {
  return s.productionConstantA * effective(c.workers, s) * productivity(c, s);
}

/** What each money account got last turn after its money was split: resource sales and tourist fees. Loans (Phase 10 step 1) come
 *  before the split; interest, tribute and vassal fees are apart, because they are income all the same. A loan and what is repaid of it are no income (section 11). */
function lateMoney(state: GameState): { income: Map<string, number>; interest: Map<string, number>; tribute: Map<string, number>; fees: Map<string, number> } {
  const [income, interest, tribute, fees] = [new Map<string, number>(), new Map<string, number>(), new Map<string, number>(), new Map<string, number>()];
  for (let i = state.ledger.moves.length - 1; i >= 0 && state.ledger.moves[i].turn >= state.turn - 1; i--) {
    const m = state.ledger.moves[i];
    if (m.turn !== state.turn - 1 || m.kind !== 'money' || m.reason === 'taxes') continue;
    if (m.reason === loanReason || m.reason === repaidReason) continue;
    if (m.reason === conquestReason) continue; // captured money is no income
    const late = m.reason === interestReason ? interest : m.reason === tributeReason ? tribute : m.reason === feeReason ? fees : income;
    const [id, account] = m.to.split('.');
    const to = `${heirOf(state, id)}.${account}`; // what a country earned in its last year goes to its conqueror
    late.set(to, (late.get(to) ?? 0) + m.amount);
  }
  return { income, interest, tribute, fees };
}

/** Stage 2, before the taxes: inflation on every country's reserve. It is a loss, not a payment, so no department pays it.
 *  One logged "reserveInflation" calculation per country that loses something. */
export function inflationStage(state: GameState): void {
  const { highest } = state.settings.reserveInflation;
  if (!(highest >= 0 && highest <= 1)) throw new Error(`reserveInflation.highest must be a number from 0 to 1: ${highest}`);
  const late = lateMoney(state).income;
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
}

/** Stage 2: every country's taxes. One logged "taxes" calculation per country, only when there is or was income. */
export function taxStage(state: GameState): void {
  const s = state.settings;
  const unit = unitOf(state, 'money');
  const { income: late, interest, tribute, fees } = lateMoney(state);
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
    const loanInterest = interest.get(`${id}.money`) ?? 0;
    if (loanInterest > 0) inputs.loanInterest = loanInterest;
    const tributeReceived = tribute.get(`${id}.money`) ?? 0;
    if (tributeReceived > 0) inputs.tributeReceived = tributeReceived;
    const feesReceived = fees.get(`${id}.money`) ?? 0;
    if (feesReceived > 0) inputs.feesReceived = feesReceived;
    if (taxed === 0 && c.peopleMoney === 0 && lateIncome === 0 && loanInterest === 0 && tributeReceived === 0 && feesReceived === 0 && c.nationalIncome === 0) continue;
    const tax = roundDown(taxed * rate, unit);
    const peopleMoney = taxed - tax;
    const nationalIncome = tax + lateIncome + loanInterest + tributeReceived + feesReceived;
    const sets = [];
    if (peopleMoney !== c.peopleMoney) sets.push({ address: `${id}.peopleMoney`, value: peopleMoney });
    if (nationalIncome !== c.nationalIncome) sets.push({ address: `${id}.nationalIncome`, value: nationalIncome });
    calculate(state, { rule: 'taxes', section: '11', subject: id, inputs, result: { tax, available: c.money + tax, peopleMoney, nationalIncome },
      moves: tax > 0 ? [{ from: 'outside.economy.money', to: `${id}.money`, amount: tax, reason: 'taxes' }] : [],
      sets });
  }
}
