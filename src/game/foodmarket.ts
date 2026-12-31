// The world food market (Phase 5 step 4, sections 6 and 53; owner, 22 December 2026). In every country whose people still
// miss food after the meal at home, the people buy it themselves at the world price plus transport, as the resource
// market does it (trade.ts): the surplus of the own vassals first, at half price, then the trade ally's, then equal shares, then the lowest transport cost.
// They pay from their own money, not from the national budget, and the money goes to the farmers of the selling country,
// not to its budget. So no account changes, only food moves; the money is in the log for GDP (gdp.ts). They can spend what
// tax left them of last turn's GDP (peopleMoney, budget.ts), so this turn's GDP need not be known yet.
import type { GameState } from './state.ts';
import { calculate } from './calclog.ts';
import { foodMissing } from './food.ts';
import { checkTradeSettings, costOf, partnerNote, planGroup, shareLog, type Line } from './trade.ts';

/** Buys the missing food: one logged "foodTrade" calculation per buyer and seller. Returns the food units each country
 *  bought; they are in its stocks until countShortage (food.ts) records that they are eaten. */
export function tradeFood(state: GameState): Map<string, number> {
  const s = state.settings;
  checkTradeSettings(s);
  const bought = new Map<string, number>();
  const lines: Line[] = [];
  for (let i = 0; i < state.countries.length; i++) {
    const missing = foodMissing(state.countries[i]);
    if (missing > 0) lines.push({ buyer: i, resource: 'food', asked: missing, open: missing, bought: 0, cutForMoney: 0 });
  }
  if (lines.length === 0) return bought;
  const price = state.prices.food as number;
  for (const t of planGroup(state, lines, state.countries.map((c) => c.peopleMoney), [], true)) {
    const buyer = state.countries[t.pair.buyer];
    const seller = state.countries[t.pair.seller].data.id;
    const id = buyer.data.id;
    const { paid, transport, share } = costOf(state, 'food', t.amount, t.pair);
    const more = shareLog(state, 'food', t.amount, share);
    calculate(state, { rule: 'foodTrade', section: '53', subject: id,
      inputs: { price, ...more.inputs, km: t.pair.km, transportRate: t.pair.rate, peopleMoney: buyer.peopleMoney }, result: { food: t.amount, paid, transport, ...more.result },
      note: `bought from ${seller}${partnerNote(state, id, seller)} by the people`,
      moves: [{ from: `${seller}.stocks.food`, to: `${id}.stocks.food`, amount: t.amount, reason: `food sold by ${seller} to ${id}` }] });
    bought.set(id, (bought.get(id) ?? 0) + t.amount);
  }
  return bought;
}
