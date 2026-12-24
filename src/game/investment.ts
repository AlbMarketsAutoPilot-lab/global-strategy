// Investment (Phase 5 step 7, sections 6 and 7; owner, 22 December 2026). 1 money unit invested = 1 capital.
// - Stage 4, after production: capital wears, then the public investment orders are paid by the economy department; the
//   sector gets the amount × budget efficiency and the rest is lost (Phase 6 step 3, departments.ts).
// - Stage 9, after GDP: private investment = a share of the people's money (last turn's GDP without resource sales, less
//   tax). Imported food is paid first; if less than the share is left, only that is invested. It is split by the value each
//   sector added this turn, and a sector gets no more than it can use; the rest goes to the others. What nobody can use
//   stays with the people and is not saved.
// - New capital works from the next turn, before it wears.
// Mining has no capital of its own: its capital is the extraction capacity (extraction.ts), which has its own orders and
// wear. Private money for mines buys capacity of resources already mined, up to their yearly limit.
import { boostsOf, sectorBoosts, wearRate } from './effects.ts';
import type { GameState } from './state.ts';
import { capitalKeys, resourceKeys, type CapitalKey, type CountryState, type ResourceKey } from './world-turn1.ts';
import type { Settings } from './settings.ts';
import { calculate, type CalcEntry } from './calclog.ts';
import { capacityInBuild, capacityOrderCost, capacityUnitCost } from './extraction.ts';
import { demandLimits, isLimited, type DemandLimits } from './demand.ts';
import { farmOutputLimits } from './farming.ts';
import { capitalNeeded, totalBoost } from './formula.ts';
import { roundDown, splitAmount, unitOf } from './ledger.ts';
import { isFuelMine } from './mining.ts';
import { basePrices, type Prices } from './prices.ts';
import { yearlyLimit } from './resources.ts';
import { economyMoney } from './satellites.ts';

/** One public order: pay `amount` money units of the economy department for one sector. */
export interface InvestmentOrder {
  sector: CapitalKey;
  amount: number;
}

/** What happened to one order. */
export interface InvestmentResult {
  order: InvestmentOrder;
  done: boolean;
  /** Why it was refused; empty when done. */
  reason: string;
  /** The calculation-log entry that records it. */
  calcId: number;
}

function share(name: string, x: number): number {
  if (!(Number.isFinite(x) && x >= 0 && x <= 1)) throw new Error(`${name} must be a number from 0 to 1: ${x}`);
  return x;
}

/** Every sector's capital loses settings.capitalWear, less with Materials science, to the nearest whole unit (rule "capitalWear"). */
function wearCapital(state: GameState, c: CountryState): void {
  const rate = wearRate(c, share('capitalWear', state.settings.capitalWear), state.settings);
  const inputs: Record<string, number> = { wearRate: rate };
  const result: Record<string, number> = {};
  const sets: { address: string; value: number }[] = [];
  for (const k of capitalKeys) {
    const lost = Math.round(c.capital[k] * rate);
    if (lost === 0) continue;
    inputs[k] = c.capital[k];
    result[k] = lost;
    sets.push({ address: `${c.data.id}.capital.${k}`, value: c.capital[k] - lost });
  }
  if (sets.length > 0) calculate(state, { rule: 'capitalWear', section: '6', subject: c.data.id, inputs, result, sets });
}

/** What arrives of a public payment: amount × budget efficiency, rounded down. */
function investmentEffect(state: GameState, c: CountryState, amount: number): number {
  return roundDown(amount * c.budgetEfficiency, unitOf(state, 'money'));
}

/** Why an order must be refused, or '' if it may be carried out. */
export function investmentRefusal(state: GameState, c: CountryState, o: InvestmentOrder): string {
  if ((o.sector as string) === 'mining') return 'mines are built with capacity orders';
  if (!(capitalKeys as readonly string[]).includes(o.sector)) return `unknown sector: ${String(o.sector)}`;
  const unit = unitOf(state, 'money');
  if (!Number.isSafeInteger(o.amount) || o.amount <= 0 || o.amount % unit !== 0) return `amount must be more than 0 and a whole multiple of ${unit}: ${o.amount}`;
  if (o.amount > economyMoney(state, c)) return `not enough money: the order costs ${o.amount}, the economy department has ${economyMoney(state, c)}`;
  if (investmentEffect(state, c, o.amount) === 0) return `too small: at ${c.budgetEfficiency} budget efficiency nothing of ${o.amount} arrives`;
  return '';
}

/** Carries out one country's public investment orders in the order given, each in full or refused in full. One logged
 *  "publicInvestment" calculation per order. */
export function investPublic(state: GameState, c: CountryState, orders: readonly InvestmentOrder[]): InvestmentResult[] {
  const id = c.data.id;
  const out: InvestmentResult[] = [];
  for (const o of orders) {
    const reason = investmentRefusal(state, c, o);
    const what = `${String(o.sector)}, ${o.amount}`;
    const inputs = { amount: Number.isFinite(o.amount) ? o.amount : 0, economyBudget: c.budget.economy, efficiency: c.budgetEfficiency };
    const invested = reason === '' ? investmentEffect(state, c, o.amount) : 0;
    const lost = reason === '' ? o.amount - invested : 0;
    const pay = { from: `${id}.money`, to: 'outside.economy.money', department: 'economy' as const };
    const e = reason !== ''
      ? calculate(state, { rule: 'publicInvestment', section: '6', subject: id, inputs, result: { invested, lost, refused: 1 }, note: `refused: ${what}: ${reason}` })
      : calculate(state, { rule: 'publicInvestment', section: '6', subject: id, inputs, result: { invested, lost, refused: 0 }, note: `done: ${what}`,
        moves: [{ ...pay, amount: invested, reason: 'public investment' }, ...(lost > 0 ? [{ ...pay, amount: lost, reason: 'lost to budget efficiency' }] : [])],
        sets: [{ address: `${id}.capital.${o.sector}`, value: c.capital[o.sector] + invested }] });
    out.push({ order: o, done: reason === '', reason, calcId: e.id });
  }
  return out;
}

/** Public investment orders for each country; none until players and the AI exist. */
export type InvestmentOrdersOf = (countryId: string) => readonly InvestmentOrder[];

/** Stage 4, after production and the capacity orders: wear, then public investment, country by country. */
export function publicInvestmentStage(state: GameState, ordersOf: InvestmentOrdersOf = () => []): InvestmentResult[] {
  const all: InvestmentResult[] = [];
  for (const c of state.countries) {
    wearCapital(state, c);
    for (const r of investPublic(state, c, ordersOf(c.data.id))) all.push(r);
  }
  return all;
}

/** What this turn's log says about one country. */
interface Year {
  production?: CalcEntry;
  gdp?: CalcEntry;
  /** Money the people spent on imported food, transport included. */
  food: number;
}

function yearOf(state: GameState): Map<string, Year> {
  const out = new Map<string, Year>();
  const entries = state.calcLog.entries;
  for (let i = entries.length - 1; i >= 0 && entries[i].turn === state.turn; i--) {
    const e = entries[i];
    if (e.rule !== 'production' && e.rule !== 'gdp' && e.rule !== 'foodTrade') continue;
    let y = out.get(e.subject);
    if (y === undefined) out.set(e.subject, y = { food: 0 });
    if (e.rule === 'foodTrade') y.food += e.result.paid + e.result.transport;
    else y[e.rule] = e;
  }
  return out;
}

/** The most money a sector can use next turn, on top of the capital it has: 0 if it is at a limit or short of supplies, Infinity if
 *  nothing holds it back. */
function sectorRoom(state: GameState, c: CountryState, k: CapitalKey, production: CalcEntry, unsold: (good: string) => boolean, limits: DemandLimits): number {
  const s = state.settings;
  const p = production.inputs;
  const near = 1 - s.privateInvestment.margin;
  const energyShort = (p.energyShare ?? 1) < near;
  /** Capital still missing for the sector's workers to make this much. */
  const upTo = (target: number): number => {
    const needed = capitalNeeded(target, p[`${k}EffectiveWorkers`] ?? 0, sectorBoosts(state, c, k), s);
    return Math.max(0, Math.ceil(needed) - c.capital[k]);
  };
  if (k === 'agriculture') {
    const l = farmOutputLimits(c, s);
    const most = Math.min(l.land, l.water);
    return unsold('food') ? 0 : upTo(most);
  }
  if (k === 'services') return upTo(s.productionConstantA * (p.servicesEffectiveWorkers ?? 0) * totalBoost(boostsOf(c, s, k), s) + limits.servicesCapital);
  /** Capital = output gives every worker needed a job, so more is never useful. */
  const jobsFor = (target: number): number => Math.min(upTo(target), Math.max(0, Math.ceil(target) - c.capital[k]));
  if (k === 'energy') {
    const work = 1 - c.strike; // investors look at a year without a strike or lost land
    const needed = ((p.energyNeeded ?? 0) * 1000) / work; // energy units → output of the energy sector
    const possible = (p.energyPossible ?? 0) / work;
    const target = needed * (1 + s.privateInvestment.energyReserve);
    if (possible >= target || c.output.energy / work < near * Math.min(possible, needed)) return 0; // enough plants, or no fuel
    return jobsFor(target);
  }
  if (energyShort) return 0;
  if (k === 'industry' || k === 'manufacturing') return (p[`${k}Supply`] ?? 1) < near ? 0 : Infinity;
  return isLimited(k) ? jobsFor(limits[k]) : Infinity;
}

/** The most money the mine of one resource can use: up to the yearly limit, 0 if it lacks buyers, miners or energy. */
function mineRoom(state: GameState, c: CountryState, r: ResourceKey, production: CalcEntry, unsold: (good: string) => boolean, base: Prices): number {
  const near = 1 - state.settings.privateInvestment.margin;
  const p = production.inputs;
  if (unsold(r) || (p.miningStaffShare ?? 0) < near || (!isFuelMine(r, c) && (p.energyShare ?? 1) < near)) return 0;
  const units = Math.max(0, yearlyLimit(c, r, state.settings) - c.extractionCapacity[r] - capacityInBuild(c, r));
  return Math.ceil(units * capacityUnitCost(state.settings, r, base));
}

/** Splits money by weight; nobody gets more than its room, and what is over goes to those with room left. */
export function splitWithRoom(money: number, items: readonly { weight: number; room: number }[], unit: number): number[] {
  const got = items.map(() => 0);
  let left = money;
  let open = items.map((x, i) => ({ i, weight: x.weight, room: x.room })).filter((x) => x.weight > 0 && x.room >= unit);
  while (left > 0 && open.length > 0) {
    let total = 0;
    for (const x of open) total += x.weight;
    const parts = splitAmount(left, open.map((x) => x.weight / total), unit);
    const before = open.length;
    for (let j = 0; j < open.length; j++) {
      const x = open[j];
      const n = Math.min(parts[j], x.room === Infinity ? parts[j] : roundDown(x.room, unit));
      got[x.i] += n;
      x.room -= n;
      left -= n;
    }
    open = open.filter((x) => x.room >= unit);
    if (open.length === before) break; // nobody was cut, so everything was shared out
  }
  return got;
}

/** Stage 9, after gdpStage: one logged "privateInvestment" calculation per country whose people have money. The inputs show
 *  the value each sector added and the money it could use (at most the money there is); the result, what it got. */
export function privateInvestmentStage(state: GameState): void {
  const s = state.settings;
  const rate = share('privateInvestment.share', s.privateInvestment.share);
  const margin = share('privateInvestment.margin', s.privateInvestment.margin);
  if (!(s.privateInvestment.energyReserve >= 0)) throw new Error('privateInvestment.energyReserve must be 0 or more');
  const unit = unitOf(state, 'money');
  const base = basePrices(state);
  const years = yearOf(state);
  for (const c of state.countries) {
    const id = c.data.id;
    const y = years.get(id);
    if (y?.production === undefined || y.gdp === undefined || c.peopleMoney === 0) continue;
    const g = y.gdp;
    const planned = roundDown(c.peopleMoney * rate, unit);
    const money = roundDown(Math.min(planned, Math.max(0, c.peopleMoney - y.food)), unit);
    const unsold = (good: string): boolean => (g.inputs[`${good}Returned`] ?? 0) > margin * (g.inputs[`${good}Made`] ?? 0);

    const limits = demandLimits(state, c); // of the next turn, from this turn's output
    const items: { key: CapitalKey | ResourceKey; weight: number; room: number }[] = [];
    for (const k of capitalKeys) {
      const weight = g.result[k] ?? 0;
      if (weight > 0) items.push({ key: k, weight, room: sectorRoom(state, c, k, y.production, unsold, limits) });
    }
    for (const r of resourceKeys) {
      const used = (g.inputs[`${r}Made`] ?? 0) - (g.inputs[`${r}Returned`] ?? 0);
      if (used > 0 && base[r] !== undefined) items.push({ key: r, weight: used * (base[r] as number), room: mineRoom(state, c, r, y.production, unsold, base) });
    }
    const parts = splitWithRoom(money, items, unit);

    const inputs: Record<string, number> = { share: rate, peopleMoney: c.peopleMoney, importedFood: y.food };
    const result: Record<string, number> = { planned, invested: 0, unused: 0 };
    const sets: { address: string; value: number }[] = [];
    for (let i = 0; i < items.length; i++) {
      const { key, weight, room } = items[i];
      inputs[`${key}Value`] = weight;
      inputs[`${key}CanUse`] = Math.min(room, money);
      let paid = parts[i];
      if (paid === 0) continue;
      if ((capitalKeys as readonly string[]).includes(key)) {
        const k = key as CapitalKey;
        sets.push({ address: `${id}.capital.${k}`, value: c.capital[k] + paid });
      } else {
        const r = key as ResourceKey;
        const most = yearlyLimit(c, r, s) - c.extractionCapacity[r] - capacityInBuild(c, r);
        const units = Math.min(most, roundDown(paid / capacityUnitCost(s, r, base), unitOf(state, r)));
        if (units === 0) continue;
        paid = Math.min(paid, capacityOrderCost(state, r, units, base));
        const ready = String(state.turn + s.capacityBuildTurns);
        result[`${r}Capacity`] = units;
        sets.push({ address: `${id}.capacityBuilds.${r}.${ready}`, value: (c.capacityBuilds[r][ready] ?? 0) + units });
      }
      result[key] = paid;
      result.invested += paid;
    }
    result.unused = planned - result.invested;
    calculate(state, { rule: 'privateInvestment', section: '6', subject: id, inputs, result, sets });
  }
}
