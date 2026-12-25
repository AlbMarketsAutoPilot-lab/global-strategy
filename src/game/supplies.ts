// What an attack costs beside the upkeep (Phase 12 step 5d, sections 8, 48 and 53; owner, 24 December 2026). Every soldier on the attack
// (attackers in war-terms.ts) needs settings.war.supplies a year, more across the sea; those at home need nothing.
// - Food: it is added to what the country eats (eatAtHome in food.ts), so the people pay for imports. The army misses the share that was
//   missing in the whole country last year, as births and deaths do.
// - Oil: taken in stage 4 right after the materials of new forces, which are few beside it (takeSupplies); power plants do not burn it
//   (forcesClaim). It is bought a year ahead in stage 8, right after the materials of the forces (supplyOrders). The money is set aside
//   before anything is built (suppliesMoney).
// - The supply of the attack = the lower of the two shares; what is missing costs morale (moraleParts). It is kept in the "warSupplies" entry
//   of the turn, where the battle reads it.
// Not in the concept:
// - whoever orders an attack from the border or the coast uses supplies, also if the enemy comes first or a peace stops the battle;
// - bought is what this year's attackers would need next year, less what the own mines dig; for a war declared this year, what the whole army
//   of the attacker needs. Who defends itself buys nothing;
// - the defence department pays; if its money is not enough, the economy department pays when it has more left. So the first year of a
//   war, for which nothing could be set aside, can be supplied too.
import type { GameState } from './state.ts';
import type { CountryState } from './world-turn1.ts';
import { calculate } from './calclog.ts';
import { wearRate } from './effects.ts';
import { capacityThisTurn } from './extraction.ts';
import { soldiersFor, totalPower, type Forces } from './force-terms.ts';
import { unitOf } from './ledger.ts';
import { dearestTransport, dugIn } from './metals.ts';
import type { TradeOrder } from './trade.ts';
import { roundUp, useResources } from './use.ts';
import { armySplit, attackers, attackShares, frontsOf, landHolder, planAt, ready, seaWar, sentUnits, unitsAt, type Front } from './war-terms.ts';

export function checkSupplySettings(state: GameState): void {
  const { foodPerSoldier, oilPerSoldier, acrossSea, moraleCost, margin } = state.settings.war.supplies;
  if (!(margin >= 1)) throw new Error(`war.supplies.margin must be 1 or more: ${margin}`);
  for (const [k, v] of Object.entries({ foodPerSoldier, oilPerSoldier, acrossSea, moraleCost })) if (!(Number.isFinite(v) && v >= 0)) throw new Error(`war.supplies.${k} must be 0 or more: ${v}`);
}

/** Units on the attack in one war. */
export interface Attack { units: Forces; sea: boolean }

/** Food and oil for these attacks for a year, not rounded. */
export function needOf(state: GameState, attacks: readonly Attack[]): { soldiers: number; food: number; oil: number } {
  const { foodPerSoldier, oilPerSoldier, acrossSea } = state.settings.war.supplies;
  const out = { soldiers: 0, food: 0, oil: 0 };
  for (const { units, sea } of attacks) {
    const far: number = sea ? acrossSea : 1;
    const soldiers = soldiersFor(units, state.settings);
    out.soldiers += soldiers;
    out.food += soldiers * foodPerSoldier * far;
    out.oil += soldiers * oilPerSoldier * far;
  }
  return out;
}

/** Stage 4: what this year's attacks at all fronts need, those as a helper too. Nothing in the year in which the war was declared, because there is no
 *  battle yet. */
function thisYear(state: GameState, c: CountryState): { soldiers: number; food: number; oil: number } {
  if (c.warPlan === 0) return needOf(state, []);
  const id = c.data.id;
  const all = ready(state, c);
  return needOf(state, frontsOf(state, id).flatMap((f): Attack[] => {
    const units = attackers(state, id, unitsAt(state, id, all, f), f);
    return units === null ? [] : [{ units, sea: seaWar(state, f.war) }];
  }));
}

export const attackersFood = (state: GameState, c: CountryState): number => thisYear(state, c).food;

/** Whole units of oil that this year's attack needs. */
export const supplyOil = (state: GameState, c: CountryState): number => roundUp(thisYear(state, c).oil, unitOf(state, 'oilKbd'));

/** Stage 4, after the mines, research and new forces: the oil. One logged "resourceUse" and one "warSupplies" calculation for a
 *  country on the attack. */
export function takeSupplies(state: GameState, c: CountryState): void {
  const need = thisYear(state, c);
  if (need.soldiers === 0) return;
  checkSupplySettings(state);
  const id = c.data.id;
  const oilShare = need.oil > 0 ? useResources(state, id, { oilKbd: need.oil }, 'supplies of the attack').share : 1;
  const foodShare = need.food > 0 ? 1 - c.food.shortage : 1;
  calculate(state, { rule: 'warSupplies', section: '48', subject: id, inputs: { soldiers: need.soldiers, food: need.food, oil: need.oil }, result: { oilShare, foodShare, supply: Math.min(oilShare, foodShare) } });
}

/** Whether a country will probably attack at this front next year: this year's order again; in a new war only the one that declared it and the ally beside it, whose attacks follow it. */
function goesOn(state: GameState, id: string, f: Front): boolean {
  const { war, side } = f;
  if (war.sinceTurn === state.turn) return side === 0 || side === 3;
  if (side === 3) return goesOn(state, war.attacker, { key: war.defender, war, side: 0 });
  const holder = landHolder(war);
  if (side === 2) return (holder === war.defender || (holder === null && attacksAtBorder(state, { key: war.attacker, war, side: 1 }))) && totalPower(attackShares(state, id, f)) > 0;
  return holder === id || (holder === null && attacksAtBorder(state, f));
}
const attacksAtBorder = (state: GameState, f: Front): boolean => { const plan = planAt(state, f); return plan !== null && plan !== 'strongDefence'; };

/** The oil that next year's attack needs: this year's attackers with the army of now, split as this year, or by the armies of now when a war is new. */
export function oilNextYear(state: GameState, c: CountryState): number {
  const id = c.data.id;
  const fronts = frontsOf(state, id);
  if (fronts.length === 0) return 0;
  const split = fronts.some((f) => f.war.sinceTurn === state.turn) ? armySplit(state, id) : undefined;
  // All forces: the soldiers that are missing after the battle are placed before the next one.
  const attacks = fronts.filter((f) => goesOn(state, id, f)).map((f): Attack => {
    const sea = seaWar(state, f.war);
    return { units: sentUnits(unitsAt(state, id, c.forces, f, split), attackShares(state, id, f), sea), sea };
  });
  return attacks.every((x) => totalPower(x.units) === 0) ? 0 : roundUp(needOf(state, attacks).oil, unitOf(state, 'oilKbd'));
}

/** Of that, what must be bought: the own mines dig the rest, after a year of wear. `dug` = what they dug this year, if it is known. */
function toBuy(state: GameState, c: CountryState, dug = Infinity): number {
  const oil = oilNextYear(state, c);
  return oil === 0 ? 0 : roundUp(state.settings.war.supplies.margin * Math.max(0, oil - Math.min(dug, capacityThisTurn(state, c, 'oilKbd')) * (1 - wearRate(c, state.settings.capacityWear, state.settings))), unitOf(state, 'oilKbd'));
}

/** Money to set aside for it, bought at today's price from as far as can be. */
export function suppliesMoney(state: GameState, c: CountryState): number {
  const oil = toBuy(state, c);
  return oil === 0 ? 0 : roundUp(oil * (state.prices.oilKbd as number) * dearestTransport(state, c), unitOf(state, 'money'));
}

export interface SupplyOrder extends TradeOrder {
  /** The highest price with transport ÷ the world price. */
  dearest: number;
}

/** Stage 8: what every country at war buys for next year's attack. */
export function supplyOrders(state: GameState): SupplyOrder[] {
  const out: SupplyOrder[] = [];
  if (state.prices.oilKbd === undefined) return out;
  if (Object.keys(state.wars).length === 0) return out;
  const dug = dugIn(state, state.turn);
  for (const c of state.countries) {
    const amount = toBuy(state, c, dug.get(c.data.id)?.oilKbd ?? 0);
    if (amount > 0) out.push({ countryId: c.data.id, resource: 'oilKbd', amount, dearest: dearestTransport(state, c) });
  }
  return out;
}
