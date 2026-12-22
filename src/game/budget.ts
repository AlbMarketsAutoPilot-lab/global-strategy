// Taxes and the national budget (Phase 5 step 6, sections 7, 11 and 12; owner, 22 December 2026). Stage 2:
// - tax = tax rate × (last turn's GDP − last turn's resource sales), rounded down. The budget already received those sales
//   in full, so they are not taxed again; food sales are taxed, because the farmers got that money.
// - Turn 1 has no last turn, so it taxes the labour-only GDP: A × all effective workers (section 7).
// - The tax goes into the country's money. What was not spent before is still there: that is the reserve.
// - What is left after tax is the people's money for this turn; they buy missing food with it (foodmarket.ts).
// The departments share out the money right after (departments.ts, Phase 6 step 3). Later phases add the alliance share,
// tribute, contributions and fixed payments.
import type { GameState } from './state.ts';
import type { CountryState } from './world-turn1.ts';
import type { Settings } from './settings.ts';
import { calculate } from './calclog.ts';
import { effective } from './formula.ts';
import { roundDown, unitOf } from './ledger.ts';

/** What the workforce makes from labour alone, whatever sector it works in (section 7), money units. */
export function labourOnlyGdp(c: CountryState, s: Settings): number {
  return s.productionConstantA * effective(c.workers, s);
}

/** Stage 2: every country's taxes. One logged "taxes" calculation per country, only when there is or was income. */
export function taxStage(state: GameState): void {
  const s = state.settings;
  const rate: number = s.taxRate;
  if (!(Number.isFinite(rate) && rate >= 0 && rate <= 1)) throw new Error(`taxRate must be a number from 0 to 1: ${rate}`);
  const unit = unitOf(state, 'money');
  for (const c of state.countries) {
    const id = c.data.id;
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
    if (taxed === 0 && c.peopleMoney === 0) continue;
    const tax = roundDown(taxed * rate, unit);
    const peopleMoney = taxed - tax;
    calculate(state, { rule: 'taxes', section: '11', subject: id, inputs, result: { tax, available: c.money + tax, peopleMoney },
      moves: tax > 0 ? [{ from: 'outside.economy.money', to: `${id}.money`, amount: tax, reason: 'taxes' }] : [],
      sets: peopleMoney !== c.peopleMoney ? [{ address: `${id}.peopleMoney`, value: peopleMoney }] : [] });
  }
}
