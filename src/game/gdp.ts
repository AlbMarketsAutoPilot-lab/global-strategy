// GDP (Phase 5 step 5, sections 6 and 53; owner, 22 December 2026): the sum of the value added of the 9 economic sectors,
// calculated in stage 9 after trade, right after unsold goods went back to nature (carryover.ts) and before new prices.
// - Seven sectors count their output of the turn in full: the production formula gives value added, so nothing is
//   subtracted for energy, materials or industry products, and the sectors that use those do not add them again.
// - Mining and agriculture count only what was used or sold: units mined or grown − units that went back to nature. Units
//   sold count at the price paid, without transport; the rest is home use, at base price. The fuel that mines burn
//   themselves is home use. Fish counts in mining only.
// - Goods bought from others were counted by the first seller. They are used and sold before the country's own, so what
//   is lost is its own surplus (section 17: "mines simply produce less"); reselling them adds nothing to GDP.
import type { GameState } from './state.ts';
import { goodKeys, type CountryState, type GoodKey } from './world-turn1.ts';
import { calculate } from './calclog.ts';
import { economicSectorKeys, roundDown, unitOf, type EconomicSectorKey } from './ledger.ts';
import { basePrices, type Prices } from './prices.ts';

/** What happened to one good in one country this turn. */
interface Flow {
  /** Units mined or grown. */
  made: number;
  /** Units that went back to nature. */
  returned: number;
  sold: number;
  /** Money buyers paid for the units sold, without transport. */
  paid: number;
}
type Flows = Partial<Record<GoodKey, Flow>>;

/** Goods mined, grown, returned and sold this turn, from the move record and the logged price paid, by country id. */
function flowsThisTurn(state: GameState): Map<string, Flows> {
  const paidBy = new Map<number, number>();
  const entries = state.calcLog.entries;
  for (let i = entries.length - 1; i >= 0 && entries[i].turn === state.turn; i--) {
    if (entries[i].rule === 'trade' || entries[i].rule === 'dealTrade' || entries[i].rule === 'foodTrade') paidBy.set(entries[i].id, entries[i].result.paid);
  }
  const out = new Map<string, Flows>();
  const flow = (address: string): Flow => {
    const [id, , good] = address.split('.');
    let f = out.get(id);
    if (f === undefined) out.set(id, f = {});
    return f[good as GoodKey] ??= { made: 0, returned: 0, sold: 0, paid: 0 };
  };
  const moves = state.ledger.moves;
  for (let i = moves.length - 1; i >= 0 && moves[i].turn === state.turn; i--) {
    const m = moves[i];
    const fromStock = m.from.split('.')[1] === 'stocks';
    const toStock = m.to.split('.')[1] === 'stocks';
    if (toStock && m.from.startsWith('outside.nature.')) flow(m.to).made += m.amount;
    else if (fromStock && m.to.startsWith('outside.nature.')) flow(m.from).returned += m.amount;
    else if (fromStock && toStock) {
      const paid = m.calcId === undefined ? undefined : paidBy.get(m.calcId);
      if (paid === undefined) throw new Error(`Move ${m.id} sells goods without a logged price`);
      const f = flow(m.from);
      f.sold += m.amount;
      f.paid += paid;
    }
  }
  return out;
}

/** One country's GDP: one logged "gdp" calculation with the value added of each sector, only when there is or was GDP. */
function countGdp(state: GameState, c: CountryState, flows: Flows, base: Prices): void {
  const id = c.data.id;
  const unit = unitOf(state, 'money');
  const inputs: Record<string, number> = {};
  let mining = 0;
  let sales = 0;
  let agriculture = 0;
  for (const r of goodKeys) {
    const f = flows[r];
    const price = base[r];
    if (f === undefined || price === undefined) continue; // farmland and water have no price: they are inputs of farming
    const counted = Math.max(0, f.made - f.returned);
    const ownSold = Math.min(f.sold, counted); // the rest of what was sold had been bought from others
    if (f.made > 0) inputs[`${r}Made`] = f.made;
    if (f.returned > 0) inputs[`${r}Returned`] = f.returned;
    if (f.sold > 0) inputs[`${r}Sold`] = f.sold;
    if (f.sold > ownSold) inputs[`${r}Resold`] = f.sold - ownSold;
    if (counted > ownSold) inputs[`${r}Base`] = price;
    const income = ownSold > 0 ? (f.paid * ownSold) / f.sold : 0;
    const value = (counted - ownSold) * price + income;
    if (r === 'food') agriculture += value;
    else {
      mining += value;
      sales += income;
    }
  }
  const result: Record<string, number> = {};
  let gdp = 0;
  for (const k of economicSectorKeys) {
    const value = k === 'mining' ? roundDown(mining, unit) : k === 'agriculture' ? roundDown(agriculture, unit) : c.output[k as EconomicSectorKey];
    if (value > 0) result[k] = value;
    gdp += value;
  }
  if (gdp === 0 && c.gdp === 0 && c.resourceSales === 0) return;
  const resourceSales = roundDown(sales, unit);
  result.gdp = gdp;
  result.resourceSales = resourceSales;
  const sets: { address: string; value: number }[] = [];
  if (gdp !== c.gdp) sets.push({ address: `${id}.gdp`, value: gdp });
  if (resourceSales !== c.resourceSales) sets.push({ address: `${id}.resourceSales`, value: resourceSales });
  calculate(state, { rule: 'gdp', section: '6', subject: id, inputs, result, sets });
}

/** Stage 9, after carryOverStage and before priceStage: every country's GDP of this turn. */
export function gdpStage(state: GameState): void {
  const flows = flowsThisTurn(state);
  const base = basePrices(state);
  for (const c of state.countries) countGdp(state, c, flows.get(c.data.id) ?? {}, base);
}
