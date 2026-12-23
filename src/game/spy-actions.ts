// What spies do after a success (Phase 11 step 4, sections 13, 47 and 49; owner, 23 December 2026): steal technology and raise
// unhappiness. Stage 6, right after the attempts (spying.ts). Paid from the part of the spying money kept for actions, only against a
// country on which the spies succeeded this turn. No sabotage, and military science waits for the military phase.
// - Theft: the next level of a sub-branch in which the target is ahead; points already collected for it are lost. Price =
//   settings.spying.theftPriceShare × points of the level × (own population ÷ peoplePerScale) × own GDP per worker. At most
//   theftsPerTurn a turn, and once per target every turnsBetweenThefts turns.
// - Unhappiness: the target loses unrestPerBudget × money ÷ its national income points in this turn's happiness (happiness.ts), at
//   most highestUnrest from all spies together.
// Not in the concept:
// - an order is for one turn: a list of thefts, tried in order, and the points wanted per target; without an order nothing happens and
//   the money stays in the reserve;
// - thefts are paid first; when the rest is too little for all points wanted, all are cut alike. When all spies together pass
//   highestUnrest on one target, all are cut alike, and the money that saves stays in the reserve;
// - the country pays the price ÷ budget efficiency; the difference is logged as lost. Research speed does not lower the price;
// - "ahead" = the level in this turn's report, so the order of the countries changes nothing. A stolen level counts at once;
// - a success stays secret: a victim of theft learns nothing, a victim of unrest sees its points without a name (report.ts).
// One logged "spyTheft" per theft ordered and one "spyUnrest" per spy with all its targets, or per refused target. The turn of the last
// theft is kept in country.thefts, because the log may be shortened to two turns.
import type { GameState } from './state.ts';
import { subBranchKeys, type CountryState, type SubBranchKey } from './world-turn1.ts';
import { calculate } from './calclog.ts';
import { discoveryName } from './discoveries.ts';
import { gdpPerWorker } from './education.ts';
import { levelOf } from './effects.ts';
import { attemptIn, type SpyReport } from './knowledge.ts';
import { roundDown, unitOf } from './ledger.ts';
import { closedSubBranches, levelCost } from './science.ts';
import type { Settings } from './settings.ts';
import { roundUp } from './use.ts';

/** What the spies of a country should do this turn, where they succeed. */
export interface SpyActionOrder {
  /** Tried in this order. */
  steal?: { from: string; subBranch: SubBranchKey }[];
  /** Happiness points to take from each country, above 0 to settings.spying.highestUnrest. */
  unrest?: Record<string, number>;
}

/** What happened to one action of an order. */
export interface SpyActionResult {
  countryId: string;
  what: 'steal' | 'unrest';
  target: string;
  done: boolean;
  /** Why it was refused; empty when done. */
  reason: string;
  /** The calculation-log entry that records it. */
  calcId: number;
}

/** An order per country, or null; none until players and the AI exist. */
export type SpyActionOrdersOf = (countryId: string) => SpyActionOrder | null;

function checkActionSettings(s: Settings): void {
  const { unrestPerBudget, highestUnrest, theftPriceShare, turnsBetweenThefts, theftsPerTurn } = s.spying;
  if (!(Number.isFinite(unrestPerBudget) && unrestPerBudget > 0)) throw new Error(`spying.unrestPerBudget must be above 0: ${unrestPerBudget}`);
  if (!(highestUnrest >= 0 && highestUnrest <= 100)) throw new Error(`spying.highestUnrest must be from 0 to 100: ${highestUnrest}`);
  if (!(Number.isFinite(theftPriceShare) && theftPriceShare >= 0)) throw new Error(`spying.theftPriceShare must be 0 or more: ${theftPriceShare}`);
  if (!(Number.isSafeInteger(turnsBetweenThefts) && turnsBetweenThefts >= 1)) throw new Error(`spying.turnsBetweenThefts must be a whole number, 1 or more: ${turnsBetweenThefts}`);
  if (!(Number.isSafeInteger(theftsPerTurn) && theftsPerTurn >= 0)) throw new Error(`spying.theftsPerTurn must be a whole number, 0 or more: ${theftsPerTurn}`);
}

/** Effective money that stealing this level takes, before efficiency losses, whole units rounded up. */
export function theftCost(state: GameState, c: CountryState, level: number): number {
  const s = state.settings;
  const people = c.people.children + c.people.workingAge + c.people.elderly;
  return roundUp((s.spying.theftPriceShare * levelCost(level, s) * people * gdpPerWorker(state, c)) / s.research.peoplePerScale, unitOf(state, 'money'));
}

/** What the country pays for that, efficiency loss included, whole units rounded up. */
const priceOf = (state: GameState, c: CountryState, effective: number): number =>
  roundUp(effective / c.budgetEfficiency, unitOf(state, 'money'));

/** What one country can work with this turn. */
interface Spy {
  c: CountryState;
  /** Kept for actions this turn, and what is left of it. */
  kept: number;
  left: number;
  /** The reports of this turn's successes. */
  reports: Map<string, SpyReport>;
  stolen: number;
}

function targetRefusal(state: GameState, spy: Spy, target: string): string {
  if (target === spy.c.data.id) return 'a country cannot act against itself';
  return state.countries.some((x) => x.data.id === target) ? '' : `unknown country: ${target}`;
}

const noSuccess = (target: string): string => `no successful spying on ${target} this turn`;

/** Why a theft must be refused, or '' if it may be carried out. */
function theftRefusal(state: GameState, spy: Spy, from: string, k: SubBranchKey): string {
  const { c } = spy;
  const s = state.settings;
  const wrong = targetRefusal(state, spy, from);
  if (wrong !== '') return wrong;
  if (!(subBranchKeys as readonly string[]).includes(k)) return `unknown sub-branch: ${k}`;
  if (closedSubBranches[k] !== undefined) return `${k} is not open until ${closedSubBranches[k]}`;
  const report = spy.reports.get(from);
  if (report === undefined) return noSuccess(from);
  if (spy.stolen >= s.spying.theftsPerTurn) return `at most ${s.spying.theftsPerTurn} stolen level(s) a turn`;
  const last = c.thefts[from];
  if (last !== undefined && state.turn - last < s.spying.turnsBetweenThefts) return `already stolen from ${from} on turn ${last}, possible again on turn ${last + s.spying.turnsBetweenThefts}`;
  const own = levelOf(c, k);
  if (own >= s.research.highestLevel) return `${k} is already at the highest level`;
  if (report.levels[k] <= own) return `${from} is not ahead in ${k}`;
  if (gdpPerWorker(state, c) === 0) return 'without its own GDP there is no price';
  const price = priceOf(state, c, theftCost(state, c, own + 1));
  return price > spy.left ? `it costs ${price}, but only ${spy.left} is left for actions` : '';
}

function steal(state: GameState, spy: Spy, from: string, k: SubBranchKey): SpyActionResult {
  const { c } = spy;
  const id = c.data.id;
  const reason = theftRefusal(state, spy, from, k);
  if (reason !== '') {
    const e = calculate(state, { rule: 'spyTheft', section: '49', subject: id, inputs: {}, result: { refused: 1 }, note: `refused: ${k} from ${from}: ${reason}` });
    return { countryId: id, what: 'steal', target: from, done: false, reason, calcId: e.id };
  }
  const level = levelOf(c, k) + 1;
  const effective = theftCost(state, c, level);
  const paid = priceOf(state, c, effective);
  const pointsLost = c.research.points[k] ?? 0;
  const e = calculate(state, { rule: 'spyTheft', section: '49', subject: id,
    inputs: { kept: spy.kept, left: spy.left, efficiency: c.budgetEfficiency, targetLevel: (spy.reports.get(from) as SpyReport).levels[k],
      population: c.people.children + c.people.workingAge + c.people.elderly, gdpPerWorker: gdpPerWorker(state, c), points: levelCost(level, state.settings) },
    result: { refused: 0, level, effective, lost: paid - effective, pointsLost }, moves: payments(id, effective, paid - effective, 'stolen technology'),
    note: `done: ${k} level ${level} from ${from}: ${discoveryName(state.discoveries, k, level)}`,
    sets: [{ address: `${id}.thefts.${from}`, value: state.turn }, { address: `${id}.research.level.${k}`, value: level },
      ...(pointsLost > 0 ? [{ address: `${id}.research.points.${k}`, value: 0 }] : []), { address: `${id}.science`, value: c.science + 1 }] });
  spy.left -= paid;
  spy.stolen++;
  return { countryId: id, what: 'steal', target: from, done: true, reason: '', calcId: e.id };
}

function payments(id: string, effective: number, lost: number, reason: string): { from: string; to: string; amount: number; reason: string; department: 'spying' }[] {
  const from = { from: `${id}.money`, to: 'outside.economy.money', department: 'spying' as const };
  return [{ ...from, amount: effective, reason }, { ...from, amount: lost, reason: 'lost to budget efficiency' }].filter((m) => m.amount > 0);
}

/** Why unrest must be refused, or '' if it may be carried out. */
function unrestRefusal(state: GameState, spy: Spy, target: string, points: number): string {
  const wrong = targetRefusal(state, spy, target);
  if (wrong !== '') return wrong;
  const { highestUnrest } = state.settings.spying;
  if (!(points > 0 && points <= highestUnrest)) return `the points must be above 0 and at most ${highestUnrest}: ${points}`;
  const report = spy.reports.get(target);
  if (report === undefined) return noSuccess(target);
  if (report.nationalIncome === 0) return `${target} has no national income`;
  return spy.left === 0 ? 'no money is left for actions' : '';
}

/** One country's unrest: the points wanted and the effective money for each target. */
interface Unrest {
  spy: Spy;
  wanted: Map<string, number>;
  money: Map<string, number>;
}

/** The effective money a country can give to the points it wants, all targets cut alike when it has too little. */
function planUnrest(state: GameState, spy: Spy, order: Record<string, number>, out: SpyActionResult[]): Unrest {
  const unit = unitOf(state, 'money');
  const id = spy.c.data.id;
  const { unrestPerBudget } = state.settings.spying;
  const wanted = new Map<string, number>();
  const money = new Map<string, number>();
  let total = 0;
  for (const [target, points] of Object.entries(order)) {
    const reason = unrestRefusal(state, spy, target, points);
    if (reason !== '') {
      const e = calculate(state, { rule: 'spyUnrest', section: '49', subject: id, inputs: {}, result: { refused: 1 }, note: `refused: ${target}: ${reason}` });
      out.push({ countryId: id, what: 'unrest', target, done: false, reason, calcId: e.id });
      continue;
    }
    const n = roundDown((points * incomeOf(spy, target)) / unrestPerBudget, unit);
    wanted.set(target, points);
    money.set(target, n);
    total += n;
  }
  const has = roundDown(spy.left * spy.c.budgetEfficiency, unit);
  if (total > has) for (const [target, n] of money) money.set(target, roundDown((n * has) / total, unit));
  return { spy, wanted, money };
}

const incomeOf = (spy: Spy, target: string): number => (spy.reports.get(target) as SpyReport).nationalIncome;

/** Stage 6, after spyingStage: every country's thefts, then all unrest together. */
export function spyActionStage(state: GameState, ordersOf: SpyActionOrdersOf = () => null): SpyActionResult[] {
  const s = state.settings;
  checkActionSettings(s);
  const orders = new Map<string, SpyActionOrder>();
  for (const c of state.countries) {
    const order = ordersOf(c.data.id);
    if (order !== null) orders.set(c.data.id, order);
  }
  if (orders.size === 0) return [];
  const spies = new Map<string, Spy>();
  for (const c of state.countries) if (orders.has(c.data.id)) spies.set(c.data.id, { c, kept: 0, left: 0, reports: new Map(), stolen: 0 });
  const { entries } = state.calcLog;
  for (let i = entries.length - 1; i >= 0 && entries[i].turn === state.turn; i--) {
    const spy = spies.get(entries[i].subject);
    if (spy === undefined) continue;
    if (entries[i].rule === 'spyingPayment') spy.kept = spy.left = entries[i].result.kept;
    const report = attemptIn(entries[i])?.report;
    if (report) spy.reports.set(report.target, report);
  }

  const out: SpyActionResult[] = [];
  const unrest: Unrest[] = [];
  for (const [id, spy] of spies) {
    const order = orders.get(id) as SpyActionOrder;
    for (const { from, subBranch } of order.steal ?? []) out.push(steal(state, spy, from, subBranch));
    unrest.push(planUnrest(state, spy, order.unrest ?? {}, out));
  }

  const pointsOf = (u: Unrest, target: string): number => (s.spying.unrestPerBudget * (u.money.get(target) as number)) / incomeOf(u.spy, target);
  const onTarget = new Map<string, number>();
  for (const u of unrest) for (const target of u.money.keys()) onTarget.set(target, (onTarget.get(target) ?? 0) + pointsOf(u, target));
  const unit = unitOf(state, 'money');
  for (const u of unrest) {
    if (u.money.size === 0) continue;
    const { spy } = u;
    const id = spy.c.data.id;
    const inputs: Record<string, number> = { kept: spy.kept, left: spy.left, efficiency: spy.c.budgetEfficiency };
    const results: Record<string, number> = {};
    let effective = 0;
    for (const [target, planned] of u.money) {
      const all = onTarget.get(target) as number;
      const n = all > s.spying.highestUnrest ? roundDown((planned * s.spying.highestUnrest) / all, unit) : planned;
      u.money.set(target, n);
      effective += n;
      inputs[`wanted.${target}`] = u.wanted.get(target) as number;
      inputs[`budget.${target}`] = incomeOf(spy, target);
      results[`money.${target}`] = n;
      results[`points.${target}`] = pointsOf(u, target);
    }
    const paid = Math.min(spy.left, priceOf(state, spy.c, effective));
    const e = calculate(state, { rule: 'spyUnrest', section: '49', subject: id, inputs, result: { refused: 0, effective, lost: paid - effective, ...results },
      moves: payments(id, effective, paid - effective, 'unrest abroad'), note: `done: ${[...u.money.keys()].join(', ')}` });
    spy.left -= paid;
    for (const target of u.money.keys()) out.push({ countryId: id, what: 'unrest', target, done: true, reason: '', calcId: e.id });
  }
  return out;
}
