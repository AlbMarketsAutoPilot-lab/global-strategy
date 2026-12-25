// Spying (Phase 11 steps 1 to 3, sections 6, 11 and 49; owner, 23 December 2026). Every country splits the money of its
// spying department between counter-spying, the countries it spies on and money kept for actions.
// - Spying power on a target = effective money spent on it × (1 + perSatellitesLevel × Space and satellites level).
// - Counter-spying = effective money × (1 + perComputingLevel × Computing level) × (1 − tourism share of GDP × tourismLoss).
//   It protects against every spy in full. No luck and no staff.
// - Attempts: power above the target's counter-spying is a success, which stays secret and gives a full report (knowledge.ts); equal
//   or lower is caught: the relation of the two drops by caughtPenalty in stage 9 (relations.ts).
// - A No spying alliance (step 3, alliances.ts): no order may name the ally, running missions stop when it starts, and the
//   counter-spying of both is × (1 + settings.alliances.counterSpyingBonus). Other allies may be spied on.
// Not in the concept:
// - without an order everything goes to counter-spying and nobody is spied on; an order gives weights, which stand until
//   changed (stage 2, after the diplomacy split);
// - the tourism share is last turn's, from the "gdp" calculation, because this turn's GDP is only known in stage 9; 0 on turn 1;
// - any country can be a target, sanctioned ones too; a target whose money rounds down to 0 is not spied on;
// - attempts come after all payments of the turn; without counter-spying any power succeeds;
// - no upper limit: there is no money that counter-spying cannot use;
// - the budget pays the effective money ÷ budget efficiency and the difference is logged as lost. Not in GDP. Money kept for
//   actions is not spent here and is no power (spy-actions.ts spends it, step 4); what stays unspent at the end of the turn is reserve.
// Paid in stage 6, after the alliances. One logged "spyingPayment" per country holds its counter-spying ("counterSpying") and,
// for every target, the effective money ("to.<country>") and the power ("power.<country>"). Then one logged "spyingAttempt" per
// spy and target: both powers, "success.<target>" 1 or 0 and, after a success, the report. The powers are for the log only: neither
// side learns the other's.
import type { GameState } from './state.ts';
import type { CountryState } from './world-turn1.ts';
import { allianceBetween, allianceCounterSpyingBonus } from './alliance-terms.ts';
import { calculate } from './calclog.ts';
import { levelOf } from './effects.ts';
import { bombsStarted, secretNumbers } from './knowledge.ts';
import { roundDown, unitOf } from './ledger.ts';
import type { Settings } from './settings.ts';

/** What the money can go to besides target countries. */
export const spyingUses = ['counterSpying', 'actions'] as const;

/** The new split as weights, for example { counterSpying: 2, france: 1, actions: 1 }; what is not named gets nothing. */
export type SpyingOrder = Record<string, number>;

/** What happened to one country's order. */
export interface SpyingResult {
  countryId: string;
  order: SpyingOrder;
  done: boolean;
  /** Why it was refused; empty when done. */
  reason: string;
  /** The calculation-log entry that records it. */
  calcId: number;
}

const isUse = (k: string): boolean => (spyingUses as readonly string[]).includes(k);

/** Why an order must be refused, or '' if it may be carried out. */
export function spyingRefusal(state: GameState, c: CountryState, order: SpyingOrder): string {
  let total = 0;
  for (const [k, v] of Object.entries(order)) {
    if (k === c.data.id) return 'a country cannot spy on itself';
    if (!isUse(k) && !state.countries.some((x) => x.data.id === k)) return `unknown country: ${k}`;
    if (!isUse(k) && allianceBetween(state, c.data.id, k)?.type === 'noSpying') return `they have a No spying alliance: ${k}`;
    if (!(Number.isFinite(v) && v >= 0)) return `the weight of ${k} must be 0 or more: ${v}`;
    total += v;
  }
  if (!Number.isFinite(total)) return 'the weights are too large';
  return total > 0 ? '' : 'the order gives nothing any weight';
}

/** Changes what a country's spying money goes to, in full or not at all. One logged "spyingShares" calculation. */
export function setSpyingShares(state: GameState, c: CountryState, order: SpyingOrder): SpyingResult {
  const id = c.data.id;
  const reason = spyingRefusal(state, c, order);
  const inputs: Record<string, number> = {};
  let total = 0;
  for (const [k, v] of Object.entries(order)) if (Number.isFinite(v)) { inputs[k] = v; total += v; }
  const what = Object.entries(order).map(([k, v]) => `${k} ${v}`).join(', ');
  const sets = [];
  if (reason === '') {
    for (const k of [...spyingUses, ...state.countries.map((x) => x.data.id)]) {
      const share = (order[k] ?? 0) / total;
      if (share !== (c.spyingShares[k] ?? 0)) sets.push({ address: `${id}.spyingShares.${k}`, value: share });
    }
  }
  const e = calculate(state, { rule: 'spyingShares', section: '49', subject: id, inputs, result: { refused: reason === '' ? 0 : 1 },
    note: reason === '' ? `done: ${what}` : `refused: ${what}: ${reason}`, sets });
  return { countryId: id, order, done: reason === '', reason, calcId: e.id };
}

/** A new order per country, or null; none until players and the AI exist. */
export type SpyingOrdersOf = (countryId: string) => SpyingOrder | null;

/** Stage 2, after the diplomacy split: each country's order. */
export function spyingShareStage(state: GameState, ordersOf: SpyingOrdersOf = () => null): SpyingResult[] {
  const out: SpyingResult[] = [];
  for (const c of state.countries) {
    const order = ordersOf(c.data.id);
    if (order !== null) out.push(setSpyingShares(state, c, order));
  }
  return out;
}

/** Spying power of this much effective money spent on one target. */
export const spyingPower = (c: CountryState, money: number, s: Settings): number =>
  money * (1 + s.spying.perSatellitesLevel * levelOf(c, 'satellites'));

/** Counter-spying of this much effective money; `tourismShare` = tourism ÷ GDP. */
export const counterSpyingPower = (c: CountryState, money: number, tourismShare: number, s: Settings): number =>
  money * (1 + s.spying.perComputingLevel * levelOf(c, 'computing')) * (1 - tourismShare * s.spying.tourismLoss);

/** Last turn's tourism as a share of GDP, by country; countries without GDP are missing. */
export function tourismShares(state: GameState): Map<string, number> {
  const out = new Map<string, number>();
  const { entries } = state.calcLog;
  for (let i = entries.length - 1; i >= 0 && entries[i].turn >= state.turn - 1; i--) {
    const e = entries[i];
    if (e.turn === state.turn - 1 && e.rule === 'gdp' && e.result.gdp > 0) out.set(e.subject, (e.result.tourism ?? 0) / e.result.gdp);
  }
  return out;
}

function checkSpyingSettings(s: Settings): void {
  const { perSatellitesLevel, perComputingLevel, tourismLoss, caughtPenalty } = s.spying;
  const reportTurns: number = s.spying.reportTurns;
  for (const [k, v] of Object.entries({ perSatellitesLevel, perComputingLevel })) {
    if (!(Number.isFinite(v) && v >= 0)) throw new Error(`spying.${k} must be 0 or more: ${v}`);
  }
  if (!(tourismLoss >= 0 && tourismLoss <= 1)) throw new Error(`spying.tourismLoss must be from 0 to 1: ${tourismLoss}`);
  if (!(caughtPenalty >= 0 && caughtPenalty <= 100)) throw new Error(`spying.caughtPenalty must be from 0 to 100: ${caughtPenalty}`);
  if (reportTurns !== 0 && reportTurns !== 1) throw new Error(`spying.reportTurns must be 0 or 1, because the log keeps two turns: ${reportTurns}`);
}

/** Stage 6, after the alliances: every country pays its counter-spying and its spies (one logged "spyingPayment" calculation
 *  per country that spends something), then every spy succeeds or is caught. */
export function spyingStage(state: GameState): void {
  const s = state.settings;
  checkSpyingSettings(s);
  const unit = unitOf(state, 'money');
  const tourism = tourismShares(state);
  const counterOf = new Map<string, number>();
  const attempts: { spy: string; target: string; power: number }[] = [];
  for (const c of state.countries) {
    const id = c.data.id;
    const budget = c.budget.spying;
    if (budget === 0) continue;
    const ownOrder = Object.keys(c.spyingShares).length > 0;
    const part = (k: string): number => (ownOrder ? c.spyingShares[k] ?? 0 : k === 'counterSpying' ? 1 : 0);
    const effectiveOf = (k: string): number => roundDown(budget * part(k) * c.budgetEfficiency, unit);
    const kept = roundDown(budget * part('actions'), unit);
    const tourismShare = tourism.get(id) ?? 0;
    const counter = effectiveOf('counterSpying');
    const onTargets: Record<string, number> = {};
    let spies = 0;
    for (const k of Object.keys(c.spyingShares)) {
      if (isUse(k)) continue;
      const money = effectiveOf(k);
      if (money === 0) continue;
      onTargets[`to.${k}`] = money;
      const power = spyingPower(c, money, s);
      onTargets[`power.${k}`] = power;
      attempts.push({ spy: id, target: k, power });
      spies += money;
    }
    const effective = counter + spies;
    if (effective === 0) continue;
    const paid = Math.min(budget - kept, Math.ceil(effective / c.budgetEfficiency / unit) * unit);
    const lost = paid - effective;
    const from = { from: `${id}.money`, to: 'outside.economy.money', department: 'spying' as const };
    const moves = [{ ...from, amount: counter, reason: 'counter-spying' }, { ...from, amount: spies, reason: 'spying' },
      { ...from, amount: lost, reason: 'lost to budget efficiency' }].filter((m) => m.amount > 0);
    const allianceBonus = allianceCounterSpyingBonus(state, id);
    const counterSpying = counterSpyingPower(c, counter, tourismShare, s) * (1 + allianceBonus);
    counterOf.set(id, counterSpying);
    calculate(state, { rule: 'spyingPayment', section: '49', subject: id,
      inputs: { spyingBudget: budget, efficiency: c.budgetEfficiency, ownOrder: ownOrder ? 1 : 0, tourismShare,
        computing: levelOf(c, 'computing'), satellites: levelOf(c, 'satellites'), ...(allianceBonus > 0 ? { allianceBonus } : {}) },
      result: { effective, lost, kept, counterMoney: counter, counterSpying, ...onTargets }, moves });
  }
  for (const { spy, target, power } of attempts) {
    const counterSpying = counterOf.get(target) ?? 0;
    const success = power > counterSpying;
    calculate(state, { rule: 'spyingAttempt', section: '49', subject: spy,
      inputs: { [`power.${target}`]: power, [`counterSpying.${target}`]: counterSpying },
      result: { [`success.${target}`]: success ? 1 : 0, ...(success ? secretNumbers(state, state.countries.find((x) => x.data.id === target) as CountryState, spy) : {}) },
      note: `${success ? 'success' : 'caught'}: ${target}` });
    // Spies found the first atomic bomb being prepared: no foreign uranium for ever (sanctions.ts).
    const t = state.countries.find((x) => x.data.id === target) as CountryState;
    if (success && t.atomicBombs === 0 && bombsStarted(state, target) > 0 && t.uraniumBanSince === 0) {
      calculate(state, { rule: 'uraniumBan', section: '48', subject: target, inputs: { bombsStarted: bombsStarted(state, target) }, result: { banned: 1 }, note: 'spies found the first atomic bomb being prepared',
        sets: [{ address: `${target}.uraniumBanSince`, value: state.turn }] });
    }
  }
}
